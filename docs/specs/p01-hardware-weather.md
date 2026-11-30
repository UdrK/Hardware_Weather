# p01 — HardwareWeather: Minimalist Self-Hosted Hardware Monitor

## 1. Objective & Scope Boundaries

- **Goal:** Replace the `Glances + InfluxDB + Grafana` stack on a ZimaBlade with a single, lightweight self-hosted application (`HardwareWeather`) that collects host hardware metrics, persists time-series data in SQLite with configurable retention, and serves a dual-theme retro Web UI (`crt` / `win98`).
- **Minimal Scope:**
  - **Fast Historical Metrics (60s interval, persisted in SQLite):**
    - **CPU:** Total %, per-core %, load average (`1m`, `5m`, `15m`), `iowait` %, current frequency (MHz).
    - **RAM:** Used and free bytes.
    - **Temperature:** CPU / package temperature (via `/sys/class/thermal` or `hwmon`).
    - **Network:** Rx/Tx bytes/s and error/drop counters per host interface.
    - **Power Usage:** CPU/SoC package power in Watts via Intel RAPL (`/sys/class/powercap`) or `hwmon`, with graceful `N/A` fallback if unsupported.
    - **System:** Uptime seconds and active process count.
  - **Slow Historical Metrics (15m interval, persisted in SQLite):**
    - **Storage:** Used and free bytes per mount point.
    - **S.M.A.R.T. Health:** Drive health status (`PASSED` / `FAILED` / `UNKNOWN`) and drive temperature via `smartctl`.
  - **On-Demand Live View (SSE, zero DB writes, active only when UI is connected):**
    - Instantaneous CPU, RAM, and Network throughput.
    - Top 3 host processes by CPU, RAM, and Network usage (using host PID/net visibility).
  - **Settings & Retention:**
    - Configurable retention window (days, default `30` via `RETENTION_DAYS` env var, editable in UI and persisted in SQLite) with hourly pruning.
    - Switchable UI theme (`crt` green phosphor vs `win98` classic) and language (`en` / `it`) persisted in `localStorage` / Settings.
  - **Single-Container Deployment:**
    - Multi-stage `Dockerfile` (React static build embedded into Go binary via `go:embed`, Alpine runtime with `smartmontools`, no `VOLUME` instruction).
    - `docker-compose.yml` with `pid: host`, `network_mode: host`, `/proc` & `/sys` read-only mounts, `CAP_NET_RAW`, `CAP_NET_ADMIN`, `CAP_SYS_RAWIO`, `healthcheck`, and `x-casaos` metadata.
- **Anti-Scope (What NOT to do):**
  - No per-container Docker monitoring (host metrics only).
  - No fan speed sensors.
  - No alerting, webhooks, or notification channels.
  - No user authentication, RBAC, or multi-host federation.
  - No separate npm package/repo for `retro-ui` yet (isolated inside `web/src/retro-ui/` for future extraction).

---

## 2. Technical Architecture & Modularity

### Components & Responsibilities

- **Collector (`internal/collector/`):** Independent metric modules implementing a common `Collector` interface (`Name() string`, `Collect(ctx) ([]Sample, error)`), plus an on-demand `LiveSampler` for instant CPU/RAM/Net + Top 3 processes.
- **Storage (`internal/storage/`):** SQLite adapter (WAL mode) managing schema migrations, batched sample writes, time-range downsampled/raw queries, `settings` key-value persistence, and hourly retention pruning.
- **Server (`internal/server/`):** HTTP router exposing REST endpoints (`/api/health`, `/api/history`, `/api/storage`, `/api/settings`), SSE stream (`/api/live`), and embedded React static assets (`go:embed`).
- **Frontend (`web/` — React + Vite + TypeScript):**
  - `web/src/retro-ui/`: Domain-agnostic retro component library (`RetroWindow`, `RetroPanel`, `RetroTabs`, `RetroTable`, `RetroButton`, `RetroProgress`, `RetroSelect`, `ThemeProvider`) + CSS design tokens (`crt.css`, `win98.css`).
  - `web/src/i18n/`: Lightweight nested JSON dictionary loader (`en.json`, `it.json`).
  - `web/src/features/`: `HardwareWeather` views (`LiveDashboard`, `HistoryCharts` using `uPlot`, `StorageSmart`, `SettingsView`).

### Architecture Diagram

```mermaid
flowchart LR
    Host["Linux Host (/proc, /sys, smartctl, net)"] --> FastCol["Fast Collectors (60s)"]
    Host --> SlowCol["Slow Collectors (15m)"]
    Host -. "On-demand (SSE client connected)" .-> LiveCol["Live Sampler + Top 3 Procs (2s)"]

    FastCol --> Store["SQLite WAL (samples, smart_status, settings)"]
    SlowCol --> Store
    Store --> Pruner["Hourly Retention Pruner"]

    Store --> API["Go HTTP Server (REST + go:embed)"]
    LiveCol -.-> SSE["SSE Stream (/api/live)"]
    API --> UI["React Retro UI (CRT / Win98 + uPlot)"]
    SSE -.-> UI
```

### Extensibility & Decoupling

- **Adding a Metric Collector:** Implement `Collector` in `internal/collector/<name>.go` and register it in `internal/collector/registry.go`; no changes needed in storage or HTTP server.
- **Extracting `retro-ui`:** `web/src/retro-ui/` has zero imports from `features/` or `HardwareWeather` domain types and exposes all public components/tokens through `web/src/retro-ui/index.ts`.
- **Database Replacement:** `internal/server` and scheduler depend on a small `Store` interface in `internal/storage/store.go`, keeping SQLite implementation details isolated.

### UI & i18n Strategy

- **Canonical CSS Tokens (`--theme-*`):** Defined on `[data-theme="crt"]` and `[data-theme="win98"]`:
  - `--theme-bg`, `--theme-surface`, `--theme-panel`, `--theme-fg`, `--theme-muted`
  - `--theme-border`, `--theme-accent`, `--theme-danger`, `--theme-success`
  - `--theme-font-mono`
- **Keyboard Navigation:** Numeric/tab shortcuts (`1` Live, `2` History, `3` Storage, `4` Settings) and `T` to quick-toggle theme.
- **Nested i18n Dictionaries (`web/src/i18n/locales/{en,it}.json`):**
  - `common`: `{ appTitle, loading, na, save, saved, error, theme, language }`
  - `nav`: `{ live, history, storage, settings }`
  - `live`: `{ cpu, ram, network, power, uptime, topProcesses, byCpu, byRam, byNet, pid, name, value }`
  - `history`: `{ range1h, range6h, range24h, range7d, range30d, cpuTotal, cpuLoad, cpuFreq, cpuIowait, ramUsage, temperature, networkTraffic, powerUsage }`
  - `storage`: `{ mount, used, free, total, smartDevice, smartStatus, smartTemp }`
  - `settings`: `{ retentionDays, retentionHint, themeLabel, themeCrt, themeWin98, langLabel }`

---

## 3. Implementation & Test Checklist

- [ ] **1. Project Scaffold & Architecture Docs**
  - Initialize `go.mod`, `web/` (Vite + React + TS), and `ARCHITECTURE.md` at repo root with Mermaid diagram and extension points.
  - *Test:* `go test ./...` and `npm run build` succeed cleanly on empty scaffold.
- [ ] **2. SQLite Storage & Retention Layer (`internal/storage/`)**
  - Implement WAL-mode SQLite schema (`samples`, `storage_snapshots`, `settings`), batch insert, range query, settings get/set, and `PruneOlderThan(cutoff)`.
  - *Test:* Unit tests using `:memory:` or temp SQLite file verifying batch inserts, time-range filtering, settings persistence, and retention pruning edge cases (empty DB, exact boundary timestamps).
- [ ] **3. Host Metric Collectors (`internal/collector/`)**
  - Implement modular collectors (`cpu`, `ram`, `temp`, `net`, `power`, `system`, `storage_smart`) reading from configurable host paths (`HOST_PROC`, `HOST_SYS`) and `smartctl`.
  - *Test:* Unit tests with mocked `/proc`/`/sys` fixture files and sample `smartctl --json` output verifying parsing, RAPL delta calculation, and graceful `N/A` fallback when RAPL/SMART is unavailable.
- [ ] **4. On-Demand Live Sampler & Top 3 Processes (`internal/collector/live.go`)**
  - Implement live snapshot collector computing instant CPU/RAM/Net rates and Top 3 processes for CPU, RAM, and Network (with graceful fallback if packet inspection is unavailable).
  - *Test:* Unit tests verifying Top-N sorting, tie-breaking, and delta rate calculation across two consecutive snapshots.
- [ ] **5. HTTP Server, SSE Stream & Scheduler (`internal/server/`, `cmd/hardware-weather/`)**
  - Wire background 60s fast loop, 15m storage loop, 1h retention pruner, REST endpoints (`/api/health`, `/api/history`, `/api/storage`, `/api/settings`), SSE `/api/live` (starting live sampler only when `>= 1` subscriber is connected), and `go:embed` static serving.
  - *Test:* `httptest` integration tests for `/api/health`, `/api/history` validation, `/api/settings` update + persistence, and SSE connection lifecycle.
- [ ] **6. Retro UI Design System & i18n (`web/src/retro-ui/`, `web/src/i18n/`)**
  - Implement `tokens.css`, `crt.css`, `win98.css`, `ThemeProvider`, core `retro-ui` components, and nested `en.json` / `it.json` dictionaries with `t()` helper.
  - *Test:* Verify `web/src/retro-ui/` has zero domain imports and `tsc --noEmit` + `vite build` pass without warnings.
- [ ] **7. HardwareWeather Views & `uPlot` Charts (`web/src/features/`)**
  - Implement `LiveDashboard` (gauges + Top 3 tables), `HistoryCharts` (`uPlot` responsive time-series with range selector), `StorageSmart`, `SettingsView`, and keyboard shortcuts.
  - *Test:* Component/unit tests for data formatting helpers (bytes, watts, duration) and `vite build` production bundle verification.
- [ ] **8. Docker, CasaOS & README (`Dockerfile`, `docker-compose.yml`, `README.md`)**
  - Add multi-stage `Dockerfile` (no `VOLUME`), `docker-compose.yml` with host mounts, capabilities, `healthcheck`, `x-casaos` block, and root `README.md`.
  - *Test:* Validate `docker compose config` syntax and verify binary startup + `/api/health` locally.
