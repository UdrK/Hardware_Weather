package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"node-pulse/internal/collector"
	"node-pulse/internal/server"
	"node-pulse/internal/storage"
	"node-pulse/web"
)

func main() {
	port := envOr("PORT", "8100")
	dbPath := envOr("DB_PATH", "/data/node-pulse.db")
	retDays := envInt("RETENTION_DAYS", 30)

	if err := os.MkdirAll(filepath.Dir(dbPath), 0o755); err != nil {
		log.Fatalf("create db dir: %v", err)
	}
	store, err := storage.NewSQLiteStore(dbPath)
	if err != nil {
		log.Fatalf("open store: %v", err)
	}
	defer func() { _ = store.Close() }()

	paths := collector.DefaultHostPaths()
	fastReg := collector.NewFastRegistry(paths)
	diskCol := collector.NewDiskCollector(paths)
	smartCol := collector.NewSmartCollector()
	liveSampler := collector.NewLiveSampler(paths)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// Prime delta-based collectors (CPU, Net, Power) before the first 60s tick.
	_ = fastReg.CollectAll(ctx, time.Now().Unix())
	runSlowCollect(ctx, store, diskCol, smartCol)

	go runLoop(ctx, 60*time.Second, func() {
		now := time.Now().Unix()
		samples := fastReg.CollectAll(ctx, now)
		if err := store.InsertSamples(ctx, samples); err != nil {
			log.Printf("insert fast samples: %v", err)
		}
		topCPU, topRAM, topNet := liveSampler.SampleProcesses(ctx)
		procSnap := storage.ProcessSnapshot{
			Timestamp: now,
			TopCPU:    toStorageProcs(topCPU),
			TopRAM:    toStorageProcs(topRAM),
			TopNet:    toStorageProcs(topNet),
		}
		if err := store.InsertProcessSnapshot(ctx, procSnap); err != nil {
			log.Printf("insert process snapshot: %v", err)
		}
	})

	go runLoop(ctx, 15*time.Minute, func() {
		runSlowCollect(ctx, store, diskCol, smartCol)
	})

	defaults := storage.Settings{
		RetentionDays: retDays,
		Theme:         "crt",
		Language:      "en",
		ShowSmart:     true,
		CPUWarn:       65,
		CPUDanger:     85,
		RAMWarn:       75,
		RAMDanger:     90,
		TempWarn:      65,
		TempDanger:    80,
	}
	go runLoop(ctx, time.Hour, func() {
		cfg, err := store.GetSettings(ctx, defaults)
		if err != nil {
			log.Printf("load settings for prune: %v", err)
			return
		}
		cutoff := time.Now().Add(-time.Duration(cfg.RetentionDays) * 24 * time.Hour).Unix()
		if deleted, err := store.PruneOlderThan(ctx, cutoff); err != nil {
			log.Printf("prune samples: %v", err)
		} else if deleted > 0 {
			log.Printf("pruned %d expired samples (retention=%dd)", deleted, cfg.RetentionDays)
		}
	})

	staticFS, err := web.DistFS()
	if err != nil {
		log.Fatalf("load embedded web assets: %v", err)
	}
	broadcaster := server.NewBroadcaster(liveSampler.Sample, 2*time.Second)
	srv := server.New(store, broadcaster, defaults, staticFS)

	httpSrv := &http.Server{
		Addr:              ":" + port,
		Handler:           srv,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("NodePulse listening on :%s", port)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("http server: %v", err)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = httpSrv.Shutdown(shutdownCtx)
}

func toStorageProcs(items []collector.ProcessStat) []storage.ProcessEntry {
	out := make([]storage.ProcessEntry, len(items))
	for i, p := range items {
		out[i] = storage.ProcessEntry{PID: p.PID, Name: p.Name, Value: p.Value}
	}
	return out
}

func runSlowCollect(ctx context.Context, store storage.Store, disk *collector.DiskCollector, smart *collector.SmartCollector) {
	now := time.Now().Unix()
	if samples, err := disk.Collect(ctx, now); err == nil && len(samples) > 0 {
		if err := store.InsertSamples(ctx, samples); err != nil {
			log.Printf("insert disk samples: %v", err)
		}
	}
	if items, err := smart.Collect(ctx, now); err == nil && len(items) > 0 {
		if err := store.UpsertSmart(ctx, items); err != nil {
			log.Printf("upsert smart status: %v", err)
		}
	}
}

func runLoop(ctx context.Context, interval time.Duration, fn func()) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			fn()
		}
	}
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func envInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return n
		}
	}
	return fallback
}
