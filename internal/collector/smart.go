package collector

import (
	"context"
	"encoding/json"
	"os/exec"

	"hardware-weather/internal/storage"
)

// CmdRunner executes a command and returns stdout.
type CmdRunner func(ctx context.Context, name string, args ...string) ([]byte, error)

func execCmdRunner(ctx context.Context, name string, args ...string) ([]byte, error) {
	return exec.CommandContext(ctx, name, args...).Output()
}

// SmartCollector queries block device S.M.A.R.T. health via smartctl.
type SmartCollector struct {
	run CmdRunner
}

// NewSmartCollector creates a SmartCollector using the system smartctl binary.
func NewSmartCollector() *SmartCollector {
	return &SmartCollector{run: execCmdRunner}
}

type smartScanOut struct {
	Devices []struct {
		Name string `json:"name"`
	} `json:"devices"`
}

type smartInfoOut struct {
	ModelName   string `json:"model_name"`
	SmartStatus struct {
		Passed *bool `json:"passed"`
	} `json:"smart_status"`
	Temperature struct {
		Current *float64 `json:"current"`
	} `json:"temperature"`
}

// Collect scans block devices and returns their S.M.A.R.T. health statuses.
func (s *SmartCollector) Collect(ctx context.Context, now int64) ([]storage.SmartStatus, error) {
	scanRaw, err := s.run(ctx, "smartctl", "--scan", "--json")
	if err != nil {
		// smartctl may not be installed or no devices accessible; return empty gracefully.
		return nil, nil
	}
	var scan smartScanOut
	if err := json.Unmarshal(scanRaw, &scan); err != nil {
		return nil, err
	}

	var out []storage.SmartStatus
	for _, dev := range scan.Devices {
		infoRaw, err := s.run(ctx, "smartctl", "-H", "-A", "-j", dev.Name)
		if err != nil && len(infoRaw) == 0 {
			out = append(out, storage.SmartStatus{
				Timestamp: now,
				Device:    dev.Name,
				Status:    "UNKNOWN",
			})
			continue
		}
		var info smartInfoOut
		if err := json.Unmarshal(infoRaw, &info); err != nil {
			continue
		}
		status := "UNKNOWN"
		if info.SmartStatus.Passed != nil {
			if *info.SmartStatus.Passed {
				status = "PASSED"
			} else {
				status = "FAILED"
			}
		}
		out = append(out, storage.SmartStatus{
			Timestamp: now,
			Device:    dev.Name,
			Model:     info.ModelName,
			Status:    status,
			TempC:     info.Temperature.Current,
		})
	}
	return out, nil
}
