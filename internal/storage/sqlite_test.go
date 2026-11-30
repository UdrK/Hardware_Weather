package storage

import (
	"context"
	"path/filepath"
	"testing"
)

func newTestStore(t *testing.T) *SQLiteStore {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), "test.db")
	store, err := NewSQLiteStore(dbPath)
	if err != nil {
		t.Fatalf("NewSQLiteStore: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	return store
}

func TestInsertQueryAndPrune(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()

	samples := []Sample{
		{Timestamp: 100, Metric: "cpu.total", Label: "", Value: 12.5},
		{Timestamp: 200, Metric: "cpu.total", Label: "", Value: 25.0},
		{Timestamp: 300, Metric: "ram.used_bytes", Label: "", Value: 1024},
	}
	if err := store.InsertSamples(ctx, samples); err != nil {
		t.Fatalf("InsertSamples: %v", err)
	}

	got, err := store.QuerySamples(ctx, []string{"cpu.total"}, 100, 200)
	if err != nil {
		t.Fatalf("QuerySamples: %v", err)
	}
	if len(got) != 2 || got[0].Value != 12.5 || got[1].Value != 25.0 {
		t.Fatalf("unexpected query result: %+v", got)
	}

	// Prune strictly older than 200 (timestamp 100 removed, 200 & 300 kept).
	deleted, err := store.PruneOlderThan(ctx, 200)
	if err != nil {
		t.Fatalf("PruneOlderThan: %v", err)
	}
	if deleted != 1 {
		t.Fatalf("expected 1 deleted row, got %d", deleted)
	}

	after, err := store.QuerySamples(ctx, []string{"cpu.total"}, 0, 500)
	if err != nil {
		t.Fatalf("QuerySamples after prune: %v", err)
	}
	if len(after) != 1 || after[0].Timestamp != 200 {
		t.Fatalf("expected only ts=200 remaining, got %+v", after)
	}
}

func TestSettingsAndSmart(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()

	defaults := Settings{RetentionDays: 30, Theme: "crt", Language: "en", ShowSmart: true}
	got, err := store.GetSettings(ctx, defaults)
	if err != nil {
		t.Fatalf("GetSettings defaults: %v", err)
	}
	if got != defaults {
		t.Fatalf("expected defaults %+v, got %+v", defaults, got)
	}

	updated := Settings{RetentionDays: 14, Theme: "win98", Language: "it", ShowSmart: false}
	if err := store.SaveSettings(ctx, updated); err != nil {
		t.Fatalf("SaveSettings: %v", err)
	}
	got, err = store.GetSettings(ctx, defaults)
	if err != nil {
		t.Fatalf("GetSettings updated: %v", err)
	}
	if got != updated {
		t.Fatalf("expected %+v, got %+v", updated, got)
	}

	temp := 38.0
	if err := store.UpsertSmart(ctx, []SmartStatus{
		{Timestamp: 500, Device: "/dev/sda", Model: "Crucial SSD", Status: "PASSED", TempC: &temp},
	}); err != nil {
		t.Fatalf("UpsertSmart: %v", err)
	}
	list, err := store.ListSmart(ctx)
	if err != nil {
		t.Fatalf("ListSmart: %v", err)
	}
	if len(list) != 1 || list[0].Status != "PASSED" || *list[0].TempC != 38.0 {
		t.Fatalf("unexpected smart list: %+v", list)
	}
}
