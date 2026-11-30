package collector

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func writeFixture(t *testing.T, root, rel, content string) {
	t.Helper()
	full := filepath.Join(root, rel)
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", full, err)
	}
	if err := os.WriteFile(full, []byte(content), 0o644); err != nil {
		t.Fatalf("write %s: %v", full, err)
	}
}

func TestCPUAndRAMCollectors(t *testing.T) {
	dir := t.TempDir()
	proc := filepath.Join(dir, "proc")
	sys := filepath.Join(dir, "sys")
	paths := HostPaths{Proc: proc, Sys: sys}

	writeFixture(t, proc, "stat", "cpu  100 0 50 800 50 0 0 0 0 0\ncpu0 50 0 25 400 25 0 0 0 0 0\n")
	writeFixture(t, proc, "loadavg", "0.25 0.50 0.75 1/120 456\n")
	writeFixture(t, proc, "cpuinfo", "processor\t: 0\ncpu MHz\t\t: 1100.000\nprocessor\t: 1\ncpu MHz\t\t: 1300.000\n")
	writeFixture(t, proc, "meminfo", "MemTotal:       4000000 kB\nMemAvailable:   3000000 kB\n")

	cpuCol := NewCPUCollector(paths)
	// First collect establishes baseline; second computes delta.
	_, err := cpuCol.Collect(context.Background(), 100)
	if err != nil {
		t.Fatalf("cpu collect 1: %v", err)
	}
	writeFixture(t, proc, "stat", "cpu  150 0 100 850 100 0 0 0 0 0\ncpu0 75 0 50 425 50 0 0 0 0 0\n")
	samples, err := cpuCol.Collect(context.Background(), 160)
	if err != nil {
		t.Fatalf("cpu collect 2: %v", err)
	}

	got := make(map[string]float64)
	for _, s := range samples {
		got[s.Metric+":"+s.Label] = s.Value
	}
	// Delta total = 200, idle+iowait = 100 -> 50% CPU, 25% iowait.
	if got["cpu.total:"] != 50.0 {
		t.Fatalf("expected cpu.total=50, got %v", got["cpu.total:"])
	}
	if got["cpu.iowait:"] != 25.0 {
		t.Fatalf("expected cpu.iowait=25, got %v", got["cpu.iowait:"])
	}
	if got["cpu.freq_mhz:"] != 1200.0 {
		t.Fatalf("expected avg freq=1200, got %v", got["cpu.freq_mhz:"])
	}
	if got["cpu.load1:"] != 0.25 {
		t.Fatalf("expected load1=0.25, got %v", got["cpu.load1:"])
	}

	ramCol := NewRAMCollector(paths)
	ramSamples, err := ramCol.Collect(context.Background(), 160)
	if err != nil {
		t.Fatalf("ram collect: %v", err)
	}
	if len(ramSamples) != 2 || ramSamples[0].Value != 1000000*1024 {
		t.Fatalf("unexpected ram samples: %+v", ramSamples)
	}
}

func TestPowerAndTempAndSmart(t *testing.T) {
	dir := t.TempDir()
	sys := filepath.Join(dir, "sys")
	paths := HostPaths{Proc: filepath.Join(dir, "proc"), Sys: sys}

	// Missing powercap -> graceful nil.
	powerCol := NewPowerCollector(paths)
	if s, err := powerCol.Collect(context.Background(), 100); err != nil || len(s) != 0 {
		t.Fatalf("expected graceful empty power on missing sysfs, got %+v err=%v", s, err)
	}

	// Valid RAPL delta: 60s, +300_000_000 uJ (300 J) -> 5.0 W.
	writeFixture(t, sys, "class/powercap/intel-rapl0/energy_uj", "100000000\n")
	_, _ = powerCol.Collect(context.Background(), 100)
	writeFixture(t, sys, "class/powercap/intel-rapl0/energy_uj", "400000000\n")
	pSamples, err := powerCol.Collect(context.Background(), 160)
	if err != nil || len(pSamples) != 1 || pSamples[0].Value != 5.0 {
		t.Fatalf("expected 5.0W, got %+v err=%v", pSamples, err)
	}

	writeFixture(t, sys, "class/thermal/thermal_zone0/type", "x86_pkg_temp\n")
	writeFixture(t, sys, "class/thermal/thermal_zone0/temp", "45500\n")
	tSamples, err := NewTempCollector(paths).Collect(context.Background(), 160)
	if err != nil || len(tSamples) != 1 || tSamples[0].Value != 45.5 || tSamples[0].Label != "x86_pkg_temp" {
		t.Fatalf("unexpected temp samples: %+v err=%v", tSamples, err)
	}

	smartCol := &SmartCollector{
		run: func(_ context.Context, _ string, args ...string) ([]byte, error) {
			if len(args) > 0 && args[0] == "--scan" {
				return []byte(`{"devices":[{"name":"/dev/sda"}]}`), nil
			}
			return []byte(`{"model_name":"ZimaSSD","smart_status":{"passed":true},"temperature":{"current":39}}`), nil
		},
	}
	smartRes, err := smartCol.Collect(context.Background(), 160)
	if err != nil || len(smartRes) != 1 || smartRes[0].Status != "PASSED" || *smartRes[0].TempC != 39 {
		t.Fatalf("unexpected smart result: %+v err=%v", smartRes, err)
	}
}

func TestParseNethogsAndTopN(t *testing.T) {
	trace := `
Refreshing:
/usr/bin/curl/101/0	1.0	2.0
Refreshing:
/usr/bin/dockerd/202/0	10.0	20.0
/usr/bin/python3/303/1000	5.0	5.0
/usr/bin/caddy/404/0	30.0	10.0
/usr/bin/idle/505/0	0.0	0.0
`
	top := parseNethogsTrace(trace)
	if len(top) != 3 {
		t.Fatalf("expected 3 top processes, got %d: %+v", len(top), top)
	}
	if top[0].Name != "caddy" || top[0].PID != 404 {
		t.Fatalf("expected caddy (404) first, got %+v", top[0])
	}
	if top[1].Name != "dockerd" || top[2].Name != "python3" {
		t.Fatalf("unexpected order: %+v", top)
	}
}
