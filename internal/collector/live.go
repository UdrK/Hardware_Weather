package collector

import (
	"context"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// ProcessStat represents resource usage for a single host process.
type ProcessStat struct {
	PID   int     `json:"pid"`
	Name  string  `json:"name"`
	Value float64 `json:"value"` // % for CPU, bytes for RAM, bytes/s for Net
}

// TempReading represents a single thermal zone temperature reading.
type TempReading struct {
	Label  string  `json:"label"`
	ValueC float64 `json:"value_c"`
}

// LiveSnapshot represents an instantaneous, non-persisted host telemetry snapshot.
type LiveSnapshot struct {
	Timestamp  int64         `json:"ts"`
	CPUPercent float64       `json:"cpu_percent"`
	CPUIowait  float64       `json:"cpu_iowait"`
	CPUFreqMHz *float64      `json:"cpu_freq_mhz,omitempty"`
	Load1      float64       `json:"load1"`
	Load5      float64       `json:"load5"`
	Load15     float64       `json:"load15"`
	CPUCores   []float64     `json:"cpu_cores,omitempty"`
	RAMUsed    float64       `json:"ram_used_bytes"`
	RAMTotal   float64       `json:"ram_total_bytes"`
	NetRxBps   float64       `json:"net_rx_bps"`
	NetTxBps   float64       `json:"net_tx_bps"`
	NetErrors  float64       `json:"net_errors"`
	NetDrops   float64       `json:"net_drops"`
	TempC      *float64      `json:"temp_c,omitempty"`
	Temps      []TempReading `json:"temps,omitempty"`
	PowerW     *float64      `json:"power_watts,omitempty"`
	UptimeS    float64       `json:"uptime_s"`
	Procs      int           `json:"procs"`
	TopCPU     []ProcessStat `json:"top_cpu"`
	TopRAM     []ProcessStat `json:"top_ram"`
	TopNet     []ProcessStat `json:"top_net"`
}

// LiveSampler collects on-demand instantaneous metrics and top-3 processes.
type LiveSampler struct {
	paths     HostPaths
	cpu       *CPUCollector
	ram       *RAMCollector
	temp      *TempCollector
	power     *PowerCollector
	net       *NetCollector
	sys       *SystemCollector
	run       CmdRunner
	mu        sync.Mutex
	prevProc  map[int]uint64
	prevTotal uint64
}

// NewLiveSampler creates a LiveSampler for the given HostPaths.
func NewLiveSampler(paths HostPaths) *LiveSampler {
	return &LiveSampler{
		paths:    paths,
		cpu:      NewCPUCollector(paths),
		ram:      NewRAMCollector(paths),
		temp:     NewTempCollector(paths),
		power:    NewPowerCollector(paths),
		net:      NewNetCollector(paths),
		sys:      NewSystemCollector(paths),
		run:      execCmdRunner,
		prevProc: make(map[int]uint64),
	}
}

// Sample captures a single LiveSnapshot.
func (l *LiveSampler) Sample(ctx context.Context, now int64) LiveSnapshot {
	snap := LiveSnapshot{Timestamp: now}

	if samples, err := l.cpu.Collect(ctx, now); err == nil {
		type coreSample struct {
			id  int
			val float64
		}
		var cores []coreSample
		for _, s := range samples {
			switch s.Metric {
			case "cpu.total":
				snap.CPUPercent = s.Value
			case "cpu.iowait":
				snap.CPUIowait = s.Value
			case "cpu.freq_mhz":
				v := s.Value
				snap.CPUFreqMHz = &v
			case "cpu.load1":
				snap.Load1 = s.Value
			case "cpu.load5":
				snap.Load5 = s.Value
			case "cpu.load15":
				snap.Load15 = s.Value
			case "cpu.core":
				if id, convErr := strconv.Atoi(s.Label); convErr == nil {
					cores = append(cores, coreSample{id: id, val: s.Value})
				}
			}
		}
		if len(cores) > 0 {
			sort.Slice(cores, func(i, j int) bool { return cores[i].id < cores[j].id })
			snap.CPUCores = make([]float64, len(cores))
			for i, c := range cores {
				snap.CPUCores[i] = c.val
			}
		}
	}
	if samples, err := l.ram.Collect(ctx, now); err == nil {
		var used, free float64
		for _, s := range samples {
			if s.Metric == "ram.used_bytes" {
				used = s.Value
			} else if s.Metric == "ram.free_bytes" {
				free = s.Value
			}
		}
		snap.RAMUsed = used
		snap.RAMTotal = used + free
	}
	if samples, err := l.net.Collect(ctx, now); err == nil {
		for _, s := range samples {
			switch s.Metric {
			case "net.rx_bps":
				snap.NetRxBps += s.Value
			case "net.tx_bps":
				snap.NetTxBps += s.Value
			case "net.rx_errors", "net.tx_errors":
				snap.NetErrors += s.Value
			case "net.rx_drops", "net.tx_drops":
				snap.NetDrops += s.Value
			}
		}
	}
	if samples, err := l.temp.Collect(ctx, now); err == nil && len(samples) > 0 {
		v := samples[0].Value
		snap.TempC = &v
		snap.Temps = make([]TempReading, 0, len(samples))
		for _, s := range samples {
			snap.Temps = append(snap.Temps, TempReading{Label: s.Label, ValueC: s.Value})
		}
	}
	if samples, err := l.power.Collect(ctx, now); err == nil && len(samples) > 0 {
		v := samples[0].Value
		snap.PowerW = &v
	}
	if samples, err := l.sys.Collect(ctx, now); err == nil {
		for _, s := range samples {
			if s.Metric == "system.uptime_s" {
				snap.UptimeS = s.Value
			} else if s.Metric == "system.procs" {
				snap.Procs = int(s.Value)
			}
		}
	}

	snap.TopCPU, snap.TopRAM = l.sampleTopProcCPURAM()
	snap.TopNet = l.sampleTopProcNet(ctx)
	return snap
}

// SampleProcesses captures top CPU, RAM, and network processes without full telemetry.
func (l *LiveSampler) SampleProcesses(ctx context.Context) (topCPU, topRAM, topNet []ProcessStat) {
	topCPU, topRAM = l.sampleTopProcCPURAM()
	topNet = l.sampleTopProcNet(ctx)
	return topCPU, topRAM, topNet
}

func (l *LiveSampler) sampleTopProcCPURAM() (topCPU []ProcessStat, topRAM []ProcessStat) {
	statBytes, err := os.ReadFile(filepath.Join(l.paths.Proc, "stat"))
	if err != nil {
		return nil, nil
	}
	var totalCPU uint64
	for _, line := range strings.Split(string(statBytes), "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 5 && fields[0] == "cpu" {
			if t, ok := parseCPUTimes(fields[1:]); ok {
				totalCPU = t.total
			}
			break
		}
	}

	entries, err := os.ReadDir(l.paths.Proc)
	if err != nil {
		return nil, nil
	}

	l.mu.Lock()
	defer l.mu.Unlock()

	dTotal := totalCPU - l.prevTotal
	newProc := make(map[int]uint64)
	var cpuList, ramList []ProcessStat

	for _, e := range entries {
		if !e.IsDir() || !isNumeric(e.Name()) {
			continue
		}
		pid, _ := strconv.Atoi(e.Name())
		name, procTicks, rssBytes, ok := readProcStatAndRSS(filepath.Join(l.paths.Proc, e.Name()))
		if !ok {
			continue
		}
		newProc[pid] = procTicks
		if prevTicks, hasPrev := l.prevProc[pid]; hasPrev && dTotal > 0 && procTicks >= prevTicks {
			pct := float64(procTicks-prevTicks) / float64(dTotal) * 100.0
			cpuList = append(cpuList, ProcessStat{PID: pid, Name: name, Value: clampPct(pct)})
		}
		if rssBytes > 0 {
			ramList = append(ramList, ProcessStat{PID: pid, Name: name, Value: float64(rssBytes)})
		}
	}
	l.prevProc = newProc
	l.prevTotal = totalCPU

	return topN(cpuList, 3), topN(ramList, 3)
}

func readProcStatAndRSS(procDir string) (name string, cpuTicks uint64, rssBytes uint64, ok bool) {
	b, err := os.ReadFile(filepath.Join(procDir, "stat"))
	if err != nil {
		return "", 0, 0, false
	}
	raw := string(b)
	lParen := strings.IndexByte(raw, '(')
	rParen := strings.LastIndexByte(raw, ')')
	if lParen < 0 || rParen <= lParen {
		return "", 0, 0, false
	}
	name = raw[lParen+1 : rParen]
	fields := strings.Fields(raw[rParen+2:])
	// fields[0] is state (field 3 in /proc/[pid]/stat), so utime is index 11, stime is 12, rss is 21.
	if len(fields) <= 21 {
		return "", 0, 0, false
	}
	utime, err1 := strconv.ParseUint(fields[11], 10, 64)
	stime, err2 := strconv.ParseUint(fields[12], 10, 64)
	rssPages, err3 := strconv.ParseUint(fields[21], 10, 64)
	if err1 != nil || err2 != nil || err3 != nil {
		return "", 0, 0, false
	}
	pageSize := uint64(os.Getpagesize())
	if pageSize == 0 {
		pageSize = 4096
	}
	return name, utime + stime, rssPages * pageSize, true
}

func (l *LiveSampler) sampleTopProcNet(ctx context.Context) []ProcessStat {
	nCtx, cancel := context.WithTimeout(ctx, 1800*time.Millisecond)
	defer cancel()
	out, err := l.run(nCtx, "nethogs", "-t", "-c", "2", "-d", "1")
	if err != nil || len(out) == 0 {
		return nil
	}
	return parseNethogsTrace(string(out))
}

// parseNethogsTrace parses the last "Refreshing:" block from `nethogs -t` output.
func parseNethogsTrace(raw string) []ProcessStat {
	blocks := strings.Split(raw, "Refreshing:")
	last := blocks[len(blocks)-1]
	var list []ProcessStat
	for _, line := range strings.Split(last, "\n") {
		parts := strings.Split(strings.TrimSpace(line), "\t")
		if len(parts) < 3 {
			continue
		}
		procField := parts[0]
		sentKB, err1 := strconv.ParseFloat(strings.TrimSpace(parts[1]), 64)
		recvKB, err2 := strconv.ParseFloat(strings.TrimSpace(parts[2]), 64)
		if err1 != nil || err2 != nil {
			continue
		}
		bps := (sentKB + recvKB) * 1024.0
		if bps <= 0 {
			continue
		}
		name, pid := parseNethogsProc(procField)
		list = append(list, ProcessStat{PID: pid, Name: name, Value: bps})
	}
	return topN(list, 3)
}

func parseNethogsProc(field string) (string, int) {
	// Format is typically "<cmd>/<pid>/<uid>".
	segs := strings.Split(field, "/")
	if len(segs) >= 3 {
		pid, err := strconv.Atoi(segs[len(segs)-2])
		if err == nil {
			name := filepath.Base(strings.Join(segs[:len(segs)-2], "/"))
			return name, pid
		}
	}
	return filepath.Base(field), 0
}

func topN(items []ProcessStat, n int) []ProcessStat {
	sort.Slice(items, func(i, j int) bool {
		if items[i].Value == items[j].Value {
			return items[i].PID < items[j].PID
		}
		return items[i].Value > items[j].Value
	})
	if len(items) > n {
		return items[:n]
	}
	return items
}
