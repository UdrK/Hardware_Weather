# HardwareWeather

A single-container, self-hosted hardware monitor designed for low-power Linux servers (such as ZimaBlade). Replaces `Glances + InfluxDB + Grafana` with one Go binary, SQLite WAL storage, and an embedded retro React UI.

## Preview

```text
+----------------------------------------------------------------------+
| HARDWARE_WEATHER // ZIMABLADE                              SSE: LIVE |
+----------------------------------------------------------------------+
| [1] LIVE | [2] HISTORY | [3] STORAGE | [4] SETTINGS                  |
+----------------------------------+-----------------------------------+
| CPU LOAD          14.2%          | MEMORY      1.1 GB / 4.0 GB (28%) |
| [####......................]     | [#######...................]      |
+----------------------------------+-----------------------------------+
| NETWORK I/O                      | POWER USAGE   4.8 W               |
| RX: 120.4 KB/s | TX: 42.1 KB/s   | TEMP CPU: 44.0 C | UP: 12d 4h 10m |
+----------------------------------+-----------------------------------+
| TOP 3 PROCESSES // CPU           | TOP 3 PROCESSES // NET            |
| 412  dockerd     6.1%            | 889  caddy       84.2 KB/s        |
+----------------------------------+-----------------------------------+
```

## Key Features

- **Low-impact historical collection:** Samples CPU (total, per-core, load, iowait, freq), RAM, CPU temperature, network Rx/Tx & errors, and Intel RAPL power every **60s**; filesystem usage & S.M.A.R.T. health every **15m**.
- **On-demand live telemetry:** Instant CPU/RAM/Network + Top 3 processes (CPU, RAM, Network) streamed via SSE (`/api/live`) **only while the Live tab is open**.
- **Local SQLite persistence & retention:** Configurable retention window (editable in Settings, pruned hourly).
- **Dual retro themes:** Switchable **CRT Green Phosphor** and **Windows 98 Classic** themes + `en`/`it` localization.

## Quick Start (Docker / CasaOS)

```bash
docker compose up -d --build
```

Then open `http://<zimablade-ip>:8100`.

## Configuration

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `8100` | HTTP server port |
| `DB_PATH` | `/data/hardware-weather.db` | SQLite database file path |
| `RETENTION_DAYS` | `30` | Initial retention window (days) |
| `HOST_PROC` | `/proc` | Host `/proc` mount path |
| `HOST_SYS` | `/sys` | Host `/sys` mount path |

## Local Development & Tests

```bash
# Frontend build & unit tests
cd web && npm install && npm test && npm run build

# Backend unit & integration tests
go test ./...

# Run locally
go run ./cmd/hardware-weather
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for system design and extension points.
