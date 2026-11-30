package collector

// NewFastRegistry creates the default registry for 60-second historical metrics.
func NewFastRegistry(paths HostPaths) *Registry {
	return NewRegistry(
		NewCPUCollector(paths),
		NewRAMCollector(paths),
		NewTempCollector(paths),
		NewPowerCollector(paths),
		NewNetCollector(paths),
		NewSystemCollector(paths),
	)
}
