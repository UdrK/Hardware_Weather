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

type netCounters struct {
	rxBytes uint64
	rxErrs  uint64
	rxDrops uint64
	txBytes uint64
	txErrs  uint64
	txDrops uint64
}

// NetCollector collects network throughput (bytes/s) and error/drop counters per interface.
type NetCollector struct {
	paths  HostPaths
	mu     sync.Mutex
	prev   map[string]netCounters
	prevTS int64
}

// NewNetCollector creates a NetCollector reading from paths.Proc.
func NewNetCollector(paths HostPaths) *NetCollector {
	return &NetCollector{paths: paths, prev: make(map[string]netCounters)}
}

func (n *NetCollector) Name() string { return "net" }

func (n *NetCollector) Collect(_ context.Context, now int64) ([]storage.Sample, error) {
	b, err := os.ReadFile(filepath.Join(n.paths.Proc, "net", "dev"))
	if err != nil {
		return nil, err
	}

	n.mu.Lock()
	defer n.mu.Unlock()

	var out []storage.Sample
	dt := float64(now - n.prevTS)
	for _, line := range strings.Split(string(b), "\n") {
		if !strings.Contains(line, ":") {
			continue
		}
		parts := strings.SplitN(line, ":", 2)
		iface := strings.TrimSpace(parts[0])
		if iface == "" || iface == "lo" {
			continue
		}
		fields := strings.Fields(parts[1])
		if len(fields) < 12 {
			continue
		}
		cur, ok := parseNetCounters(fields)
		if !ok {
			continue
		}
		prev, hasPrev := n.prev[iface]
		n.prev[iface] = cur
		if !hasPrev || dt <= 0 || cur.rxBytes < prev.rxBytes || cur.txBytes < prev.txBytes {
			continue
		}
		out = append(out,
			storage.Sample{Timestamp: now, Metric: "net.rx_bps", Label: iface, Value: float64(cur.rxBytes-prev.rxBytes) / dt},
			storage.Sample{Timestamp: now, Metric: "net.tx_bps", Label: iface, Value: float64(cur.txBytes-prev.txBytes) / dt},
			storage.Sample{Timestamp: now, Metric: "net.rx_errors", Label: iface, Value: float64(cur.rxErrs - prev.rxErrs)},
			storage.Sample{Timestamp: now, Metric: "net.tx_errors", Label: iface, Value: float64(cur.txErrs - prev.txErrs)},
			storage.Sample{Timestamp: now, Metric: "net.rx_drops", Label: iface, Value: float64(cur.rxDrops - prev.rxDrops)},
			storage.Sample{Timestamp: now, Metric: "net.tx_drops", Label: iface, Value: float64(cur.txDrops - prev.txDrops)},
		)
	}
	n.prevTS = now
	return out, nil
}

func parseNetCounters(f []string) (netCounters, bool) {
	parse := func(idx int) (uint64, bool) {
		v, err := strconv.ParseUint(f[idx], 10, 64)
		return v, err == nil
	}
	rxb, ok1 := parse(0)
	rxe, ok2 := parse(2)
	rxd, ok3 := parse(3)
	txb, ok4 := parse(8)
	txe, ok5 := parse(10)
	txd, ok6 := parse(11)
	if !(ok1 && ok2 && ok3 && ok4 && ok5 && ok6) {
		return netCounters{}, false
	}
	return netCounters{rxBytes: rxb, rxErrs: rxe, rxDrops: rxd, txBytes: txb, txErrs: txe, txDrops: txd}, true
}
