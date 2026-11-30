package collector

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"

	"hardware-weather/internal/storage"
)

type cpuTimes struct {
	total  uint64
	idle   uint64
	iowait uint64
}

// CPUCollector collects total/per-core CPU usage, iowait, load average, and frequency.
type CPUCollector struct {
	paths HostPaths
	mu    sync.Mutex
	prev  map[string]cpuTimes
}

// NewCPUCollector creates a CPUCollector reading from paths.Proc.
func NewCPUCollector(paths HostPaths) *CPUCollector {
	return &CPUCollector{paths: paths, prev: make(map[string]cpuTimes)}
}

func (c *CPUCollector) Name() string { return "cpu" }

func (c *CPUCollector) Collect(_ context.Context, now int64) ([]storage.Sample, error) {
	var samples []storage.Sample

	if statBytes, err := os.ReadFile(filepath.Join(c.paths.Proc, "stat")); err == nil {
		samples = append(samples, c.parseStat(string(statBytes), now)...)
	} else {
		return nil, err
	}

	if loadBytes, err := os.ReadFile(filepath.Join(c.paths.Proc, "loadavg")); err == nil {
		fields := strings.Fields(string(loadBytes))
		if len(fields) >= 3 {
			names := []string{"cpu.load1", "cpu.load5", "cpu.load15"}
			for i, name := range names {
				if v, err := strconv.ParseFloat(fields[i], 64); err == nil {
					samples = append(samples, storage.Sample{Timestamp: now, Metric: name, Value: v})
				}
			}
		}
	}

	if freq, ok := readAvgFreqMHz(filepath.Join(c.paths.Proc, "cpuinfo")); ok {
		samples = append(samples, storage.Sample{Timestamp: now, Metric: "cpu.freq_mhz", Value: freq})
	}

	return samples, nil
}

func (c *CPUCollector) parseStat(raw string, now int64) []storage.Sample {
	c.mu.Lock()
	defer c.mu.Unlock()

	var out []storage.Sample
	for _, line := range strings.Split(raw, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 5 || !strings.HasPrefix(fields[0], "cpu") {
			continue
		}
		key := fields[0]
		cur, ok := parseCPUTimes(fields[1:])
		if !ok {
			continue
		}
		prev, hasPrev := c.prev[key]
		c.prev[key] = cur
		if !hasPrev {
			continue
		}
		dTotal := cur.total - prev.total
		if dTotal == 0 {
			continue
		}
		dIdle := cur.idle - prev.idle
		usage := float64(dTotal-dIdle) / float64(dTotal) * 100.0
		if key == "cpu" {
			iowait := float64(cur.iowait-prev.iowait) / float64(dTotal) * 100.0
			out = append(out,
				storage.Sample{Timestamp: now, Metric: "cpu.total", Value: clampPct(usage)},
				storage.Sample{Timestamp: now, Metric: "cpu.iowait", Value: clampPct(iowait)},
			)
		} else {
			coreID := strings.TrimPrefix(key, "cpu")
			out = append(out, storage.Sample{Timestamp: now, Metric: "cpu.core", Label: coreID, Value: clampPct(usage)})
		}
	}
	return out
}

func parseCPUTimes(fields []string) (cpuTimes, bool) {
	var vals [10]uint64
	n := len(fields)
	if n > len(vals) {
		n = len(vals)
	}
	var total uint64
	for i := 0; i < n; i++ {
		v, err := strconv.ParseUint(fields[i], 10, 64)
		if err != nil {
			return cpuTimes{}, false
		}
		vals[i] = v
		total += v
	}
	idle := vals[3] + vals[4] // idle + iowait
	return cpuTimes{total: total, idle: idle, iowait: vals[4]}, true
}

func readAvgFreqMHz(cpuinfoPath string) (float64, bool) {
	b, err := os.ReadFile(cpuinfoPath)
	if err != nil {
		return 0, false
	}
	var sum float64
	var count int
	for _, line := range strings.Split(string(b), "\n") {
		if strings.HasPrefix(line, "cpu MHz") {
			parts := strings.SplitN(line, ":", 2)
			if len(parts) == 2 {
				if v, err := strconv.ParseFloat(strings.TrimSpace(parts[1]), 64); err == nil {
					sum += v
					count++
				}
			}
		}
	}
	if count == 0 {
		return 0, false
	}
	return sum / float64(count), true
}

func clampPct(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 100 {
		return 100
	}
	return v
}
