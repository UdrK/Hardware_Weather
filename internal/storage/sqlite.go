package storage

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	_ "modernc.org/sqlite"
)

const schemaSQL = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS samples (
	ts     INTEGER NOT NULL,
	metric TEXT    NOT NULL,
	label  TEXT    NOT NULL DEFAULT '',
	value  REAL    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_samples_metric_ts ON samples(metric, ts);
CREATE INDEX IF NOT EXISTS idx_samples_ts ON samples(ts);

CREATE TABLE IF NOT EXISTS smart_status (
	device TEXT    PRIMARY KEY,
	ts     INTEGER NOT NULL,
	model  TEXT    NOT NULL DEFAULT '',
	status TEXT    NOT NULL,
	temp_c REAL
);

CREATE TABLE IF NOT EXISTS settings (
	key   TEXT PRIMARY KEY,
	value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS process_snapshots (
	ts      INTEGER PRIMARY KEY,
	payload TEXT    NOT NULL
);
`

// SQLiteStore implements Store backed by a local SQLite database.
type SQLiteStore struct {
	db *sql.DB
}

// NewSQLiteStore opens (or creates) the SQLite database at dsn and applies the schema.
func NewSQLiteStore(dsn string) (*SQLiteStore, error) {
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	// Single writer connection avoids SQLITE_BUSY under concurrent goroutines.
	db.SetMaxOpenConns(1)

	if _, err := db.Exec(schemaSQL); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("init schema: %w", err)
	}
	return &SQLiteStore{db: db}, nil
}

// Close closes the underlying database connection.
func (s *SQLiteStore) Close() error {
	return s.db.Close()
}

// InsertSamples writes a batch of samples in a single transaction.
func (s *SQLiteStore) InsertSamples(ctx context.Context, samples []Sample) error {
	if len(samples) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	stmt, err := tx.PrepareContext(ctx, `INSERT INTO samples (ts, metric, label, value) VALUES (?, ?, ?, ?)`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, smp := range samples {
		if _, err := stmt.ExecContext(ctx, smp.Timestamp, smp.Metric, smp.Label, smp.Value); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// QuerySamples returns samples matching the given metric names within [fromTS, toTS].
func (s *SQLiteStore) QuerySamples(ctx context.Context, metrics []string, fromTS, toTS int64) ([]Sample, error) {
	if len(metrics) == 0 {
		return nil, nil
	}
	placeholders := strings.Repeat("?,", len(metrics))
	placeholders = placeholders[:len(placeholders)-1]

	query := fmt.Sprintf(
		`SELECT ts, metric, label, value FROM samples WHERE metric IN (%s) AND ts >= ? AND ts <= ? ORDER BY ts ASC`,
		placeholders,
	)
	args := make([]any, 0, len(metrics)+2)
	for _, m := range metrics {
		args = append(args, m)
	}
	args = append(args, fromTS, toTS)

	rows, err := s.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Sample
	for rows.Next() {
		var smp Sample
		if err := rows.Scan(&smp.Timestamp, &smp.Metric, &smp.Label, &smp.Value); err != nil {
			return nil, err
		}
		out = append(out, smp)
	}
	return out, rows.Err()
}

// LatestByPrefix returns the most recent sample for each (metric, label) matching prefix.
func (s *SQLiteStore) LatestByPrefix(ctx context.Context, prefix string) ([]Sample, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT s.ts, s.metric, s.label, s.value
		FROM samples s
		INNER JOIN (
			SELECT metric, label, MAX(ts) AS max_ts
			FROM samples
			WHERE metric LIKE ?
			GROUP BY metric, label
		) latest ON s.metric = latest.metric AND s.label = latest.label AND s.ts = latest.max_ts
		ORDER BY s.label ASC, s.metric ASC
	`, prefix+"%")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Sample
	for rows.Next() {
		var smp Sample
		if err := rows.Scan(&smp.Timestamp, &smp.Metric, &smp.Label, &smp.Value); err != nil {
			return nil, err
		}
		out = append(out, smp)
	}
	return out, rows.Err()
}

// UpsertSmart stores or updates the latest S.M.A.R.T. status per device.
func (s *SQLiteStore) UpsertSmart(ctx context.Context, items []SmartStatus) error {
	if len(items) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO smart_status (device, ts, model, status, temp_c)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(device) DO UPDATE SET
			ts = excluded.ts,
			model = excluded.model,
			status = excluded.status,
			temp_c = excluded.temp_c
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for _, item := range items {
		var temp sql.NullFloat64
		if item.TempC != nil {
			temp = sql.NullFloat64{Float64: *item.TempC, Valid: true}
		}
		if _, err := stmt.ExecContext(ctx, item.Device, item.Timestamp, item.Model, item.Status, temp); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// ListSmart returns all stored S.M.A.R.T. device statuses.
func (s *SQLiteStore) ListSmart(ctx context.Context) ([]SmartStatus, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT device, ts, model, status, temp_c FROM smart_status ORDER BY device ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []SmartStatus
	for rows.Next() {
		var item SmartStatus
		var temp sql.NullFloat64
		if err := rows.Scan(&item.Device, &item.Timestamp, &item.Model, &item.Status, &temp); err != nil {
			return nil, err
		}
		if temp.Valid {
			v := temp.Float64
			item.TempC = &v
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// GetSettings loads settings from SQLite, falling back to defaults for missing keys.
func (s *SQLiteStore) GetSettings(ctx context.Context, defaults Settings) (Settings, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT key, value FROM settings`)
	if err != nil {
		return defaults, err
	}
	defer rows.Close()

	out := defaults
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return defaults, err
		}
		switch k {
		case "retention_days":
			if n, err := strconv.Atoi(v); err == nil && n > 0 {
				out.RetentionDays = n
			}
		case "theme":
			if v != "" {
				out.Theme = v
			}
		case "language":
			if v != "" {
				out.Language = v
			}
		case "show_smart":
			out.ShowSmart = v == "true"
		case "cpu_warn":
			if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 {
				out.CPUWarn = f
			}
		case "cpu_danger":
			if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 {
				out.CPUDanger = f
			}
		case "ram_warn":
			if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 {
				out.RAMWarn = f
			}
		case "ram_danger":
			if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 {
				out.RAMDanger = f
			}
		case "temp_warn":
			if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 {
				out.TempWarn = f
			}
		case "temp_danger":
			if f, err := strconv.ParseFloat(v, 64); err == nil && f > 0 {
				out.TempDanger = f
			}
		}
	}
	return out, rows.Err()
}

// SaveSettings persists user settings into SQLite.
func (s *SQLiteStore) SaveSettings(ctx context.Context, cfg Settings) error {
	pairs := map[string]string{
		"retention_days": strconv.Itoa(cfg.RetentionDays),
		"theme":          cfg.Theme,
		"language":       cfg.Language,
		"show_smart":     strconv.FormatBool(cfg.ShowSmart),
		"cpu_warn":       strconv.FormatFloat(cfg.CPUWarn, 'f', 1, 64),
		"cpu_danger":     strconv.FormatFloat(cfg.CPUDanger, 'f', 1, 64),
		"ram_warn":       strconv.FormatFloat(cfg.RAMWarn, 'f', 1, 64),
		"ram_danger":     strconv.FormatFloat(cfg.RAMDanger, 'f', 1, 64),
		"temp_warn":      strconv.FormatFloat(cfg.TempWarn, 'f', 1, 64),
		"temp_danger":    strconv.FormatFloat(cfg.TempDanger, 'f', 1, 64),
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	stmt, err := tx.PrepareContext(ctx, `
		INSERT INTO settings (key, value) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value
	`)
	if err != nil {
		return err
	}
	defer stmt.Close()

	for k, v := range pairs {
		if _, err := stmt.ExecContext(ctx, k, v); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// InsertProcessSnapshot stores top processes for a given timestamp.
func (s *SQLiteStore) InsertProcessSnapshot(ctx context.Context, snap ProcessSnapshot) error {
	payload, err := json.Marshal(snap)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(ctx, `
		INSERT OR REPLACE INTO process_snapshots (ts, payload) VALUES (?, ?)
	`, snap.Timestamp, string(payload))
	return err
}

// QueryNearestProcessSnapshot returns the closest process snapshot within maxDeltaS seconds of ts.
func (s *SQLiteStore) QueryNearestProcessSnapshot(ctx context.Context, ts int64, maxDeltaS int64) (*ProcessSnapshot, error) {
	var raw string
	err := s.db.QueryRowContext(ctx, `
		SELECT payload
		FROM process_snapshots
		WHERE ts >= ? AND ts <= ?
		ORDER BY ABS(ts - ?) ASC
		LIMIT 1
	`, ts-maxDeltaS, ts+maxDeltaS, ts).Scan(&raw)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var snap ProcessSnapshot
	if err := json.Unmarshal([]byte(raw), &snap); err != nil {
		return nil, err
	}
	return &snap, nil
}

// PruneOlderThan deletes samples and process snapshots strictly older than cutoffTS.
func (s *SQLiteStore) PruneOlderThan(ctx context.Context, cutoffTS int64) (int64, error) {
	res, err := s.db.ExecContext(ctx, `DELETE FROM samples WHERE ts < ?`, cutoffTS)
	if err != nil {
		return 0, err
	}
	_, _ = s.db.ExecContext(ctx, `DELETE FROM process_snapshots WHERE ts < ?`, cutoffTS)
	return res.RowsAffected()
}
