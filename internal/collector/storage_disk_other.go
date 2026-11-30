//go:build !linux

package collector

import (
	"context"

	"hardware-weather/internal/storage"
)

// DiskCollector is a no-op stub on non-Linux hosts.
type DiskCollector struct {
	paths HostPaths
}

// NewDiskCollector creates a DiskCollector stub.
func NewDiskCollector(paths HostPaths) *DiskCollector {
	return &DiskCollector{paths: paths}
}

func (d *DiskCollector) Name() string { return "disk" }

func (d *DiskCollector) Collect(_ context.Context, _ int64) ([]storage.Sample, error) {
	return nil, nil
}
