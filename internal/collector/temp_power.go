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

// TempCollector collects CPU/package temperatures from /sys/class/thermal.
type TempCollector struct {
	paths HostPaths
}

// NewTempCollector creates a TempCollector reading from paths.Sys.
func NewTempCollector(paths HostPaths) *TempCollector {
	return &TempCollector{paths: paths}
}

func (t *TempCollector) Name() string { return "temp" }

func (t *TempCollector) Collect(_ context.Context, now int64) ([]storage.Sample, error) {
	zones, err := filepath.Glob(filepath.Join(t.paths.Sys, "class", "thermal", "thermal_zone*"))
	if err != nil || len(zones) == 0 {
		return nil, nil
	}
	var out []storage.Sample
	for _, z := range zones {
		rawTemp, err := os.ReadFile(filepath.Join(z, "temp"))
		if err != nil {
			continue
		}
		milli, err := strconv.ParseFloat(strings.TrimSpace(string(rawTemp)), 64)
		if err != nil {
			continue
		}
		label := filepath.Base(z)
		if rawType, err := os.ReadFile(filepath.Join(z, "type")); err == nil {
			if tName := strings.TrimSpace(string(rawType)); tName != "" {
				label = tName
			}
		}
		out = append(out, storage.Sample{
			Timestamp: now,
			Metric:    "temp.cpu_c",
			Label:     label,
			Value:     milli / 1000.0,
		})
	}
	return out, nil
}

// PowerCollector estimates package power in Watts from Intel RAPL energy_uj.
type PowerCollector struct {
	paths    HostPaths
	mu       sync.Mutex
	prevUJ   uint64
	prevTS   int64
	hasPrev  bool
}

// NewPowerCollector creates a PowerCollector reading from paths.Sys.
func NewPowerCollector(paths HostPaths) *PowerCollector {
	return &PowerCollector{paths: paths}
}

func (p *PowerCollector) Name() string { return "power" }

func (p *PowerCollector) Collect(_ context.Context, now int64) ([]storage.Sample, error) {
	matches, _ := filepath.Glob(filepath.Join(p.paths.Sys, "class", "powercap", "intel-rapl*", "energy_uj"))
	if len(matches) == 0 {
		// Graceful fallback when RAPL is not exposed by the hardware/kernel.
		return nil, nil
	}
	raw, err := os.ReadFile(matches[0])
	if err != nil {
		return nil, nil
	}
	curUJ, err := strconv.ParseUint(strings.TrimSpace(string(raw)), 10, 64)
	if err != nil {
		return nil, nil
	}

	p.mu.Lock()
	defer p.mu.Unlock()

	if !p.hasPrev || now <= p.prevTS || curUJ < p.prevUJ {
		p.prevUJ = curUJ
		p.prevTS = now
		p.hasPrev = true
		return nil, nil
	}

	dt := float64(now - p.prevTS)
	watts := float64(curUJ-p.prevUJ) / 1_000_000.0 / dt
	p.prevUJ = curUJ
	p.prevTS = now
	return []storage.Sample{{
		Timestamp: now,
		Metric:    "power.watts",
		Label:     "package",
		Value:     watts,
	}}, nil
}
