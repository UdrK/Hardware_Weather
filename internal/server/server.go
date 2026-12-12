package server

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"strconv"
	"strings"
	"time"

	"node-pulse/internal/storage"
)

// Server serves the NodePulse REST API, SSE stream, and embedded SPA.
type Server struct {
	store       storage.Store
	broadcaster *Broadcaster
	defaults    storage.Settings
	staticFS    fs.FS
	mux         *http.ServeMux
}

// New creates a configured HTTP Server.
func New(store storage.Store, broadcaster *Broadcaster, defaults storage.Settings, staticFS fs.FS) *Server {
	s := &Server{
		store:       store,
		broadcaster: broadcaster,
		defaults:    defaults,
		staticFS:    staticFS,
		mux:         http.NewServeMux(),
	}
	s.routes()
	return s
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.mux.ServeHTTP(w, r)
}

func (s *Server) routes() {
	s.mux.HandleFunc("GET /api/health", s.handleHealth)
	s.mux.HandleFunc("GET /api/history", s.handleHistory)
	s.mux.HandleFunc("GET /api/history/processes", s.handleHistoryProcesses)
	s.mux.HandleFunc("GET /api/storage", s.handleStorage)
	s.mux.HandleFunc("GET /api/settings", s.handleGetSettings)
	s.mux.HandleFunc("PUT /api/settings", s.handlePutSettings)
	s.mux.HandleFunc("GET /api/live", s.handleLiveSSE)
	if s.staticFS != nil {
		s.mux.Handle("/", s.handleSPA())
	}
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) handleHistory(w http.ResponseWriter, r *http.Request) {
	metricsParam := strings.TrimSpace(r.URL.Query().Get("metrics"))
	if metricsParam == "" {
		writeError(w, http.StatusBadRequest, "metrics parameter is required")
		return
	}
	var metrics []string
	for _, m := range strings.Split(metricsParam, ",") {
		if trimmed := strings.TrimSpace(m); trimmed != "" {
			metrics = append(metrics, trimmed)
		}
	}

	now := time.Now().Unix()
	dur := parseRange(r.URL.Query().Get("range"))
	samples, err := s.store.QuerySamples(r.Context(), metrics, now-int64(dur.Seconds()), now)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to query history")
		return
	}
	if samples == nil {
		samples = []storage.Sample{}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"from":    now - int64(dur.Seconds()),
		"to":      now,
		"samples": samples,
	})
}

func (s *Server) handleHistoryProcesses(w http.ResponseWriter, r *http.Request) {
	tsParam := strings.TrimSpace(r.URL.Query().Get("ts"))
	if tsParam == "" {
		writeError(w, http.StatusBadRequest, "ts parameter is required")
		return
	}
	ts, err := strconv.ParseInt(tsParam, 10, 64)
	if err != nil || ts <= 0 {
		writeError(w, http.StatusBadRequest, "invalid ts parameter")
		return
	}
	snap, err := s.store.QueryNearestProcessSnapshot(r.Context(), ts, 300)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to query process snapshot")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"snapshot": snap,
	})
}

func (s *Server) handleStorage(w http.ResponseWriter, r *http.Request) {
	disks, err := s.store.LatestByPrefix(r.Context(), "disk.")
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to query disk space")
		return
	}
	smart, err := s.store.ListSmart(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to query smart status")
		return
	}
	if disks == nil {
		disks = []storage.Sample{}
	}
	if smart == nil {
		smart = []storage.SmartStatus{}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"disks": disks,
		"smart": smart,
	})
}

func (s *Server) handleGetSettings(w http.ResponseWriter, r *http.Request) {
	cfg, err := s.store.GetSettings(r.Context(), s.defaults)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load settings")
		return
	}
	writeJSON(w, http.StatusOK, cfg)
}

func (s *Server) handlePutSettings(w http.ResponseWriter, r *http.Request) {
	var req storage.Settings
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON payload")
		return
	}
	if req.RetentionDays < 1 || req.RetentionDays > 3650 {
		writeError(w, http.StatusBadRequest, "retention_days must be between 1 and 3650")
		return
	}
	if req.Theme != "crt" && req.Theme != "win98" {
		writeError(w, http.StatusBadRequest, "theme must be 'crt' or 'win98'")
		return
	}
	if req.Language != "en" && req.Language != "it" {
		writeError(w, http.StatusBadRequest, "language must be 'en' or 'it'")
		return
	}
	if req.CPUWarn <= 0 {
		req.CPUWarn = s.defaults.CPUWarn
	}
	if req.CPUDanger <= 0 {
		req.CPUDanger = s.defaults.CPUDanger
	}
	if req.RAMWarn <= 0 {
		req.RAMWarn = s.defaults.RAMWarn
	}
	if req.RAMDanger <= 0 {
		req.RAMDanger = s.defaults.RAMDanger
	}
	if req.TempWarn <= 0 {
		req.TempWarn = s.defaults.TempWarn
	}
	if req.TempDanger <= 0 {
		req.TempDanger = s.defaults.TempDanger
	}
	if req.CPUWarn >= req.CPUDanger || req.RAMWarn >= req.RAMDanger || req.TempWarn >= req.TempDanger {
		writeError(w, http.StatusBadRequest, "warn threshold must be lower than danger threshold")
		return
	}
	if err := s.store.SaveSettings(r.Context(), req); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save settings")
		return
	}
	writeJSON(w, http.StatusOK, req)
}

func (s *Server) handleLiveSSE(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "streaming unsupported")
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	ch, unsub := s.broadcaster.Subscribe()
	defer unsub()

	for {
		select {
		case <-r.Context().Done():
			return
		case snap, open := <-ch:
			if !open {
				return
			}
			payload, err := json.Marshal(snap)
			if err != nil {
				continue
			}
			_, _ = fmt.Fprintf(w, "data: %s\n\n", payload)
			flusher.Flush()
		}
	}
}

func (s *Server) handleSPA() http.Handler {
	fileServer := http.FileServer(http.FS(s.staticFS))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/")
		if path == "" {
			path = "index.html"
		}
		if _, err := fs.Stat(s.staticFS, path); err != nil {
			r2 := r.Clone(r.Context())
			r2.URL.Path = "/"
			fileServer.ServeHTTP(w, r2)
			return
		}
		fileServer.ServeHTTP(w, r)
	})
}

func parseRange(r string) time.Duration {
	switch r {
	case "6h":
		return 6 * time.Hour
	case "24h":
		return 24 * time.Hour
	case "7d":
		return 7 * 24 * time.Hour
	case "30d":
		return 30 * 24 * time.Hour
	default:
		return time.Hour
	}
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}
