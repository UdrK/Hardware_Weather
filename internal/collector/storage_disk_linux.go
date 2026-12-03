//go:build linux

package collector

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"hardware-weather/internal/storage"
)

var allowedFSTypes = map[string]bool{
	"ext2": true, "ext3": true, "ext4": true,
	"btrfs": true, "xfs": true, "zfs": true,
	"vfat": true, "exfat": true, "ntfs": true, "fuseblk": true,
}

// DiskCollector collects used and free disk bytes for real mounted filesystems.
type DiskCollector struct {
	paths HostPaths
}

// NewDiskCollector creates a DiskCollector reading mount points from paths.Proc.
func NewDiskCollector(paths HostPaths) *DiskCollector {
	return &DiskCollector{paths: paths}
}

func (d *DiskCollector) Name() string { return "disk" }

func resolveStatfsPath(mountPoint string) string {
	if mountPoint == "/" {
		if _, err := os.Stat("/host/root"); err == nil {
			return "/host/root"
		}
		return "/"
	}
	hostPath := filepath.Join("/host", mountPoint)
	if _, err := os.Stat(hostPath); err == nil {
		return hostPath
	}
	return mountPoint
}

func (d *DiskCollector) Collect(_ context.Context, now int64) ([]storage.Sample, error) {
	// Prefer PID 1 mounts (host mount namespace when pid: host is set).
	b, err := os.ReadFile(filepath.Join(d.paths.Proc, "1", "mounts"))
	if err != nil {
		b, err = os.ReadFile(filepath.Join(d.paths.Proc, "mounts"))
		if err != nil {
			return nil, err
		}
	}
	seenMount := make(map[string]bool)
	seenDev := make(map[string]bool)
	var out []storage.Sample
	for _, line := range strings.Split(string(b), "\n") {
		fields := strings.Fields(line)
		if len(fields) < 3 {
			continue
		}
		device := fields[0]
		mountPoint := fields[1]
		fsType := fields[2]
		if !allowedFSTypes[fsType] || seenMount[mountPoint] {
			continue
		}
		if strings.HasPrefix(device, "/dev/") && seenDev[device] {
			continue
		}
		if strings.HasPrefix(mountPoint, "/var/lib/docker") || strings.HasPrefix(mountPoint, "/snap") {
			continue
		}
		seenMount[mountPoint] = true
		if strings.HasPrefix(device, "/dev/") {
			seenDev[device] = true
		}

		var st syscall.Statfs_t
		if err := syscall.Statfs(resolveStatfsPath(mountPoint), &st); err != nil || st.Blocks == 0 {
			continue
		}
		total := float64(st.Blocks) * float64(st.Bsize)
		free := float64(st.Bavail) * float64(st.Bsize)
		used := total - float64(st.Bfree)*float64(st.Bsize)
		if used < 0 {
			used = 0
		}
		out = append(out,
			storage.Sample{Timestamp: now, Metric: "disk.used_bytes", Label: mountPoint, Value: used},
			storage.Sample{Timestamp: now, Metric: "disk.free_bytes", Label: mountPoint, Value: free},
		)
	}
	return out, nil
}
