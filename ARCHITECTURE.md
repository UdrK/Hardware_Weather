# HardwareWeather — Architecture

`HardwareWeather` is a single-binary, self-hosted hardware monitor designed for low-power Linux hosts (such as ZimaBlade). It collects host metrics, stores time-series data in a local SQLite database with configurable retention, and serves an embedded React retro Web UI.

## System Overview

```mermaid
flowchart LR
    subgraph Host["Linux Host (/proc, /sys, smartctl, nethogs)"]
        Proc["/proc & /sys"]
        Smart["smartctl"]
        Net["nethogs (on-demand)"]
    end

    subgraph Backend["Go Single Binary"]
        Fast["Fast Collectors (60s)"]
        Slow["Slow Collectors (15m)"]
        Live["Live Sampler (2s, on-demand)"]
        Store["SQLite WAL Store + Pruner (1h)"]
        HTTP["HTTP Server + SSE + go:embed"]
    end

    subgraph Frontend["React Retro UI (Static Bundle)"]
        RetroUI["retro-ui (CRT / Win98 Tokens & Components)"]
        I18n["i18n (en / it)"]
        Views["Live / History (uPlot) / Storage / Settings"]
    end

    Proc --> Fast
    Proc --> Slow
    Smart --> Slow
    Proc -.-> Live
    Net -.-> Live

    Fast --> Store
    Slow --> Store
    Store --> HTTP
    Live -. "SSE /api/live" .-> HTTP
    HTTP --> Frontend
```

## Directory Structure

- `cmd/hardware-weather/`: Application entrypoint, configuration, and scheduler wiring.
- `internal/collector/`: Modular host metric collectors (`cpu`, `ram`, `temp`, `net`, `power`, `system`, `storage`, `live`).
- `internal/storage/`: SQLite WAL persistence, schema migrations, query helpers, and retention pruner.
- `internal/server/`: HTTP REST API, SSE live broadcaster, and `go:embed` static asset handler.
- `web/src/retro-ui/`: Domain-agnostic retro component library and `--theme-*` CSS themes (`crt`, `win98`).
- `web/src/i18n/`: Nested JSON localization dictionaries (`en.json`, `it.json`).
- `web/src/features/`: HardwareWeather UI views (`LiveDashboard`, `HistoryCharts`, `StorageSmart`, `SettingsView`).

## Extension Points

1. **Adding a Metric Collector:** Implement `collector.Collector` (`Name()`, `Collect()`) in `internal/collector/` and register it in `internal/collector/registry.go`.
2. **Adding a UI Theme:** Create a new `[data-theme="<name>"]` stylesheet defining the canonical `--theme-*` tokens in `web/src/retro-ui/themes/` and register it in `ThemeProvider`.
3. **Extracting `retro-ui`:** `web/src/retro-ui/` has zero imports from `web/src/features/` and exposes its public API via `web/src/retro-ui/index.ts`.
4. **Adding a Language:** Add `web/src/i18n/locales/<lang>.json` following the `en.json` nested schema and register it in `web/src/i18n/index.ts`.
