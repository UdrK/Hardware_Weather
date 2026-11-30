package collector

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"hardware-weather/internal/storage"
)

// RAMCollector collects used and free RAM bytes from /proc/meminfo.
type RAMCollector struct {
	paths HostPaths
}

// NewRAMCollector creates a RAMCollector reading from paths.Proc.
func NewRAMCollector(paths HostPaths) *RAMCollector {
	return &RAMCollector{paths: paths}
}

func (r *RAMCollector) Name() string { return "ram" }

func (r *RAMCollector) Collect(_ context.Context, now int64) ([]storage.Sample, error) {
	b, err := os.ReadFile(filepath.Join(r.paths.Proc, "meminfo"))
	if err != nil {
		return nil, err
	}
	kv := make(map[string]float64)
	for _, line := range strings.Split(string(b), "\n") {
		parts := strings.SplitN(line, ":", 2)
		if len(parts) != 2 {
			continue
		}
		fields := strings.Fields(parts[1])
		if len(fields) == 0 {
			continue
		}
		if v, err := strconv.ParseFloat(fields[0], 64); err == nil {
			kv[parts[0]] = v * 1024 // kB -> bytes
		}
	}
	total := kv["MemTotal"]
	avail, ok := kv["MemAvailable"]
	if !ok {
		avail = kv["MemFree"] + kv["Buffers"] + kv["Cached"]
	}
	used := total - avail
	if used < 0 {
		used = 0
	}
	return []storage.Sample{
		{Timestamp: now, Metric: "ram.used_bytes", Value: used},
		{Timestamp: now, Metric: "ram.free_bytes", Value: avail},
	}, nil
}

// SystemCollector collects host uptime and active process count.
type SystemCollector struct {
	paths HostPaths
}

// NewSystemCollector creates a SystemCollector reading from paths.Proc.
func NewSystemCollector(paths HostPaths) *SystemCollector {
	return &SystemCollector{paths: paths}
}

func (s *SystemCollector) Name() string { return "system" }

func (s *SystemCollector) Collect(_ context.Context, now int64) ([]storage.Sample, error) {
	var out []storage.Sample
	b, err := os.ReadFile(filepath.Join(s.paths.Proc, "uptime"))
	if err != nil {
		return nil, err
	}
	fields := strings.Fields(string(b))
	if len(fields) >= 1 {
		if up, err := strconv.ParseFloat(fields[0], 64); err == nil {
			out = append(out, storage.Sample{Timestamp: now, Metric: "system.uptime_s", Value: up})
		}
	}

	entries, err := os.ReadDir(s.paths.Proc)
	if err == nil {
		var procs int
		for _, e := range entries {
			if e.IsDir() && isNumeric(e.Name()) {
				procs++
			}
		}
		out = append(out, storage.Sample{Timestamp: now, Metric: "system.procs", Value: float64(procs)})
	}
	return out, nil
}

func isNumeric(s string) bool {
	if s == "" {
		return false
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}
