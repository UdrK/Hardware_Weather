package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"node-pulse/internal/collector"
	"node-pulse/internal/storage"
)

func newTestServer(t *testing.T) (*Server, *storage.SQLiteStore) {
	t.Helper()
	store, err := storage.NewSQLiteStore(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("NewSQLiteStore: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })

	bc := NewBroadcaster(func(_ context.Context, now int64) collector.LiveSnapshot {
		return collector.LiveSnapshot{Timestamp: now, CPUPercent: 10}
	}, 2*time.Second)

	defaults := storage.Settings{
		RetentionDays: 30,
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
	return New(store, bc, defaults, nil), store
}

func TestHealthAndHistoryAndSettings(t *testing.T) {
	srv, store := newTestServer(t)

	// Health
	req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("health status=%d", rec.Code)
	}

	// History missing metrics -> 400
	req = httptest.NewRequest(http.MethodGet, "/api/history", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for missing metrics, got %d", rec.Code)
	}

	// History with data -> 200
	now := time.Now().Unix()
	_ = store.InsertSamples(context.Background(), []storage.Sample{
		{Timestamp: now - 30, Metric: "cpu.total", Value: 42.0},
	})
	req = httptest.NewRequest(http.MethodGet, "/api/history?metrics=cpu.total&range=1h", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("history status=%d", rec.Code)
	}
	var histResp struct {
		Samples []storage.Sample `json:"samples"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &histResp); err != nil || len(histResp.Samples) != 1 {
		t.Fatalf("unexpected history response: %s", rec.Body.String())
	}

	// Settings PUT invalid -> 400
	req = httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewBufferString(`{"retention_days":0,"theme":"crt","language":"en"}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid retention, got %d", rec.Code)
	}

	// Settings PUT valid -> 200 & persisted
	req = httptest.NewRequest(http.MethodPut, "/api/settings", bytes.NewBufferString(`{"retention_days":7,"theme":"win98","language":"it","show_smart":false}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("settings put status=%d body=%s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "/api/settings", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	var cfg storage.Settings
	_ = json.Unmarshal(rec.Body.Bytes(), &cfg)
	if cfg.RetentionDays != 7 || cfg.Theme != "win98" || cfg.Language != "it" {
		t.Fatalf("unexpected persisted settings: %+v", cfg)
	}

	// Process snapshot query
	_ = store.InsertProcessSnapshot(context.Background(), storage.ProcessSnapshot{
		Timestamp: now - 25,
		TopCPU:    []storage.ProcessEntry{{PID: 10, Name: "node", Value: 55.2}},
	})
	req = httptest.NewRequest(http.MethodGet, "/api/history/processes?ts="+strconv.FormatInt(now-20, 10), nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("history processes status=%d", rec.Code)
	}
	var procResp struct {
		Snapshot *storage.ProcessSnapshot `json:"snapshot"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &procResp); err != nil || procResp.Snapshot == nil || len(procResp.Snapshot.TopCPU) != 1 {
		t.Fatalf("unexpected process snapshot response: %s", rec.Body.String())
	}
}
