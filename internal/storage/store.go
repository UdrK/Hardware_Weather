package storage

import "context"

// Sample represents a single time-series data point.
type Sample struct {
	Timestamp int64   `json:"ts"`
	Metric    string  `json:"metric"`
	Label     string  `json:"label"`
	Value     float64 `json:"value"`
}

// ProcessEntry represents resource usage for a single process in a historical snapshot.
type ProcessEntry struct {
	PID   int     `json:"pid"`
	Name  string  `json:"name"`
	Value float64 `json:"value"`
}

// ProcessSnapshot stores top CPU, RAM, and network processes at a given timestamp.
type ProcessSnapshot struct {
	Timestamp int64          `json:"ts"`
	TopCPU    []ProcessEntry `json:"top_cpu"`
	TopRAM    []ProcessEntry `json:"top_ram"`
	TopNet    []ProcessEntry `json:"top_net"`
}

// SmartStatus represents the latest S.M.A.R.T. health reading for a block device.
type SmartStatus struct {
	Timestamp int64    `json:"ts"`
	Device    string   `json:"device"`
	Model     string   `json:"model"`
	Status    string   `json:"status"` // PASSED, FAILED, UNKNOWN
	TempC     *float64 `json:"temp_c,omitempty"`
}

// Settings holds user-configurable application settings persisted in the store.
type Settings struct {
	RetentionDays int     `json:"retention_days"`
	Theme         string  `json:"theme"`
	Language      string  `json:"language"`
	ShowSmart     bool    `json:"show_smart"`
	CPUWarn       float64 `json:"cpu_warn"`
	CPUDanger     float64 `json:"cpu_danger"`
	RAMWarn       float64 `json:"ram_warn"`
	RAMDanger     float64 `json:"ram_danger"`
	TempWarn      float64 `json:"temp_warn"`
	TempDanger    float64 `json:"temp_danger"`
}

// Store defines the persistence contract for NodePulse.
type Store interface {
	InsertSamples(ctx context.Context, samples []Sample) error
	QuerySamples(ctx context.Context, metrics []string, fromTS, toTS int64) ([]Sample, error)
	InsertProcessSnapshot(ctx context.Context, snap ProcessSnapshot) error
	QueryNearestProcessSnapshot(ctx context.Context, ts int64, maxDeltaS int64) (*ProcessSnapshot, error)
	LatestByPrefix(ctx context.Context, prefix string) ([]Sample, error)
	UpsertSmart(ctx context.Context, items []SmartStatus) error
	ListSmart(ctx context.Context) ([]SmartStatus, error)
	GetSettings(ctx context.Context, defaults Settings) (Settings, error)
	SaveSettings(ctx context.Context, s Settings) error
	PruneOlderThan(ctx context.Context, cutoffTS int64) (int64, error)
	Close() error
}
