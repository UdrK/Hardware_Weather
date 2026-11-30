package storage

import "context"

// Sample represents a single time-series data point.
type Sample struct {
	Timestamp int64   `json:"ts"`
	Metric    string  `json:"metric"`
	Label     string  `json:"label"`
	Value     float64 `json:"value"`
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
	RetentionDays int    `json:"retention_days"`
	Theme         string `json:"theme"`
	Language      string `json:"language"`
	ShowSmart     bool   `json:"show_smart"`
}

// Store defines the persistence contract for HardwareWeather.
type Store interface {
	InsertSamples(ctx context.Context, samples []Sample) error
	QuerySamples(ctx context.Context, metrics []string, fromTS, toTS int64) ([]Sample, error)
	LatestByPrefix(ctx context.Context, prefix string) ([]Sample, error)
	UpsertSmart(ctx context.Context, items []SmartStatus) error
	ListSmart(ctx context.Context) ([]SmartStatus, error)
	GetSettings(ctx context.Context, defaults Settings) (Settings, error)
	SaveSettings(ctx context.Context, s Settings) error
	PruneOlderThan(ctx context.Context, cutoffTS int64) (int64, error)
	Close() error
}
