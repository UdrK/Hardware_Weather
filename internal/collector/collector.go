package collector

import (
	"context"
	"log"
	"os"

	"hardware-weather/internal/storage"
)

// HostPaths defines the filesystem roots used to read Linux host metrics.
type HostPaths struct {
	Proc string
	Sys  string
}

// DefaultHostPaths returns HostPaths configured from HOST_PROC/HOST_SYS or /proc and /sys.
func DefaultHostPaths() HostPaths {
	proc := os.Getenv("HOST_PROC")
	if proc == "" {
		proc = "/proc"
	}
	sys := os.Getenv("HOST_SYS")
	if sys == "" {
		sys = "/sys"
	}
	return HostPaths{Proc: proc, Sys: sys}
}

// Collector produces time-series samples for a single hardware domain.
type Collector interface {
	Name() string
	Collect(ctx context.Context, now int64) ([]storage.Sample, error)
}

// Registry runs a set of Collectors and aggregates their samples.
type Registry struct {
	collectors []Collector
}

// NewRegistry creates a Registry with the given collectors.
func NewRegistry(collectors ...Collector) *Registry {
	return &Registry{collectors: collectors}
}

// CollectAll executes all registered collectors, logging individual errors without aborting the batch.
func (r *Registry) CollectAll(ctx context.Context, now int64) []storage.Sample {
	var all []storage.Sample
	for _, c := range r.collectors {
		samples, err := c.Collect(ctx, now)
		if err != nil {
			log.Printf("collector %s: %v", c.Name(), err)
			continue
		}
		all = append(all, samples...)
	}
	return all
}
