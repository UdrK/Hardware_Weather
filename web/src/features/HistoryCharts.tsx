import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TuiAlertBanner,
  TuiBadge,
  TuiButton,
  TuiLoader,
  TuiPanel,
  TuiSparkline,
  TuiTable,
  TuiTabs,
  TuiWindow,
  type TuiSparklineSeries,
  type TuiSparklineThreshold,
  type TuiSparklineVariant,
  type TuiTabOption,
} from '@udrk/retro-ui';
import {
  fetchHistory,
  fetchHistoryProcesses,
  ProcessSnapshot,
  ProcessStat,
  Sample,
  Settings,
} from '../api/client';
import { useI18n } from '../i18n';
import { formatBytes, formatRate } from '../utils/format';
import { evaluateThresholdBreaches } from '../utils/thresholds';

const RANGES = ['1h', '6h', '24h', '7d', '30d'] as const;
type RangeId = (typeof RANGES)[number];
type HistoryViewMode = 'overview' | 'detail';

const METRIC_LIST = [
  'cpu.total',
  'cpu.iowait',
  'cpu.load1',
  'cpu.load5',
  'cpu.load15',
  'cpu.freq_mhz',
  'ram.used_bytes',
  'ram.free_bytes',
  'temp.cpu_c',
  'net.rx_bps',
  'net.tx_bps',
  'power.watts',
];

const TEMP_VARIANTS: TuiSparklineVariant[] = ['success', 'accent', 'highlight', 'danger'];

interface SeriesSpec {
  metric: string;
  name: string;
  scale?: number;
  variant?: TuiSparklineVariant;
  aggregate?: 'sum' | 'avg';
}

function formatXLabel(ts: number, range: RangeId): string {
  const d = new Date(ts * 1000);
  if (range === '7d' || range === '30d') {
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    return `${mm}/${dd} ${hh}h`;
  }
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function buildAligned(
  samples: Sample[],
  specs: SeriesSpec[],
  range: RangeId
): {
  timestamps: number[];
  xLabels: string[];
  series: TuiSparklineSeries[];
} {
  const tsSet = new Set<number>();
  const sums = new Map<string, Map<number, number>>();
  const counts = new Map<string, Map<number, number>>();

  for (const s of samples) {
    tsSet.add(s.ts);
    let sMap = sums.get(s.metric);
    let cMap = counts.get(s.metric);
    if (!sMap) {
      sMap = new Map();
      cMap = new Map();
      sums.set(s.metric, sMap);
      counts.set(s.metric, cMap);
    }
    sMap.set(s.ts, (sMap.get(s.ts) ?? 0) + s.value);
    cMap!.set(s.ts, (cMap!.get(s.ts) ?? 0) + 1);
  }

  const timestamps = Array.from(tsSet).sort((a, b) => a - b);
  const xLabels = timestamps.map((ts) => formatXLabel(ts, range));
  const series: TuiSparklineSeries[] = specs.map((sp) => {
    const sMap = sums.get(sp.metric);
    const cMap = counts.get(sp.metric);
    const scale = sp.scale ?? 1;
    return {
      label: sp.name,
      variant: sp.variant,
      data: timestamps.map((ts) => {
        const sum = sMap?.get(ts);
        const cnt = cMap?.get(ts) ?? 1;
        if (sum === undefined) return null;
        const val = sp.aggregate === 'avg' ? sum / cnt : sum;
        return Number((val * scale).toFixed(2));
      }),
    };
  });
  return { timestamps, xLabels, series };
}

function buildTempByZone(
  samples: Sample[],
  range: RangeId
): {
  timestamps: number[];
  xLabels: string[];
  series: TuiSparklineSeries[];
} {
  const tsSet = new Set<number>();
  const byZone = new Map<string, Map<number, number>>();

  for (const s of samples) {
    tsSet.add(s.ts);
    const zone = s.label || 'cpu';
    let map = byZone.get(zone);
    if (!map) {
      map = new Map();
      byZone.set(zone, map);
    }
    map.set(s.ts, s.value);
  }

  const timestamps = Array.from(tsSet).sort((a, b) => a - b);
  const xLabels = timestamps.map((ts) => formatXLabel(ts, range));
  const zones = Array.from(byZone.keys()).sort();

  const series: TuiSparklineSeries[] = zones.map((zone, idx) => {
    const map = byZone.get(zone)!;
    return {
      label: zone.toUpperCase(),
      variant: TEMP_VARIANTS[idx % TEMP_VARIANTS.length],
      data: timestamps.map((ts) => {
        const v = map.get(ts);
        return v !== undefined ? Number(v.toFixed(1)) : null;
      }),
    };
  });

  return { timestamps, xLabels, series };
}

function computeSeriesStats(values: (number | null)[]): {
  cur: number;
  min: number;
  avg: number;
  max: number;
} | null {
  const nums = values.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (nums.length === 0) return null;
  let min = nums[0];
  let max = nums[0];
  let sum = 0;
  for (const v of nums) {
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  return {
    cur: nums[nums.length - 1],
    min,
    avg: sum / nums.length,
    max,
  };
}

function formatStatNum(v: number): string {
  if (Math.abs(v) >= 1000) return Math.round(v).toString();
  if (Math.abs(v) >= 100) return v.toFixed(0);
  return v.toFixed(1);
}

interface ChartConfig {
  id: string;
  shortLabel: string;
  title: string;
  unit: string;
  min?: number;
  max?: number;
  thresholds?: TuiSparklineThreshold[];
  data: { timestamps: number[]; xLabels: string[]; series: TuiSparklineSeries[] };
}

export const HistoryCharts: React.FC<{ settings: Settings }> = ({ settings }) => {
  const { t } = useI18n();
  const [viewMode, setViewMode] = useState<HistoryViewMode>('overview');
  const [detailChartId, setDetailChartId] = useState<string>('cpu');
  const [range, setRange] = useState<RangeId>('1h');
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);

  const [pinned, setPinned] = useState<{
    chartId: string;
    ts: number;
    idx: number;
  } | null>(null);
  const [procSnap, setProcSnap] = useState<ProcessSnapshot | null>(null);
  const [procLoading, setProcLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPinned(null);
    setProcSnap(null);
    fetchHistory(METRIC_LIST, range)
      .then((data) => {
        if (active) setSamples(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const inspectTimestamp = useCallback((chart: ChartConfig, idx: number) => {
    const ts = chart.data.timestamps[idx];
    if (!ts) return;
    setPinned({ chartId: chart.id, ts, idx });
    setProcLoading(true);
    fetchHistoryProcesses(ts)
      .then((snap) => setProcSnap(snap))
      .catch(() => setProcSnap(null))
      .finally(() => setProcLoading(false));
  }, []);

  const openDetailFor = useCallback((chartId: string) => {
    setDetailChartId(chartId);
    setPinned(null);
    setProcSnap(null);
    setViewMode('detail');
  }, []);

  const viewOptions: TuiTabOption<HistoryViewMode>[] = [
    { id: 'overview', label: t('history.viewOverview') },
    { id: 'detail', label: t('history.viewDetail') },
  ];

  const rangeOptions: TuiTabOption<RangeId>[] = RANGES.map((r) => ({
    id: r,
    label: t(`history.range${r}`),
  }));

  const charts: ChartConfig[] = useMemo(
    () => [
      {
        id: 'cpu',
        shortLabel: 'CPU',
        title: t('history.cpuTotal'),
        unit: '%',
        min: 0,
        max: 100,
        thresholds: [
          { value: settings.cpu_warn, label: `${settings.cpu_warn}%`, variant: 'highlight' },
          { value: settings.cpu_danger, label: `${settings.cpu_danger}%`, variant: 'danger' },
        ],
        data: buildAligned(
          samples.filter((s) => s.metric === 'cpu.total' || s.metric === 'cpu.iowait'),
          [
            { metric: 'cpu.total', name: 'CPU %', variant: 'accent', aggregate: 'avg' },
            { metric: 'cpu.iowait', name: 'IOwait %', variant: 'highlight', aggregate: 'avg' },
          ],
          range
        ),
      },
      {
        id: 'temp',
        shortLabel: 'TEMP',
        title: t('history.temperature'),
        unit: '°C',
        min: 20,
        thresholds: [
          { value: settings.temp_warn, label: `${settings.temp_warn}°`, variant: 'highlight' },
          { value: settings.temp_danger, label: `${settings.temp_danger}°`, variant: 'danger' },
        ],
        data: buildTempByZone(
          samples.filter((s) => s.metric === 'temp.cpu_c'),
          range
        ),
      },
      {
        id: 'ram',
        shortLabel: 'RAM',
        title: t('history.ramUsage'),
        unit: ' GB',
        min: 0,
        data: buildAligned(
          samples.filter((s) => s.metric.startsWith('ram.')),
          [
            { metric: 'ram.used_bytes', name: 'Used', scale: 1 / (1024 * 1024 * 1024), variant: 'accent' },
            { metric: 'ram.free_bytes', name: 'Free', scale: 1 / (1024 * 1024 * 1024), variant: 'success' },
          ],
          range
        ),
      },
      {
        id: 'net',
        shortLabel: 'NET',
        title: t('history.networkTraffic'),
        unit: ' KB/s',
        min: 0,
        data: buildAligned(
          samples.filter((s) => s.metric === 'net.rx_bps' || s.metric === 'net.tx_bps'),
          [
            { metric: 'net.rx_bps', name: 'Rx', scale: 1 / 1024, variant: 'accent' },
            { metric: 'net.tx_bps', name: 'Tx', scale: 1 / 1024, variant: 'success' },
          ],
          range
        ),
      },
      {
        id: 'load',
        shortLabel: 'LOAD',
        title: t('history.cpuLoad'),
        unit: '',
        min: 0,
        data: buildAligned(
          samples.filter((s) => s.metric.startsWith('cpu.load')),
          [
            { metric: 'cpu.load1', name: '1m', variant: 'accent' },
            { metric: 'cpu.load5', name: '5m', variant: 'highlight' },
            { metric: 'cpu.load15', name: '15m', variant: 'success' },
          ],
          range
        ),
      },
      {
        id: 'freq',
        shortLabel: 'FREQ',
        title: t('history.cpuFreq'),
        unit: ' MHz',
        data: buildAligned(
          samples.filter((s) => s.metric === 'cpu.freq_mhz'),
          [{ metric: 'cpu.freq_mhz', name: 'MHz', variant: 'accent', aggregate: 'avg' }],
          range
        ),
      },
      {
        id: 'power',
        shortLabel: 'POWER',
        title: t('history.powerUsage'),
        unit: ' W',
        min: 0,
        data: buildAligned(
          samples.filter((s) => s.metric === 'power.watts'),
          [{ metric: 'power.watts', name: 'Watts', variant: 'highlight' }],
          range
        ),
      },
    ],
    [samples, range, t, settings]
  );

  const detailOptions: TuiTabOption<string>[] = charts.map((c) => ({
    id: c.id,
    label: c.shortLabel,
  }));
  const activeDetailChart = charts.find((c) => c.id === detailChartId) ?? charts[0];

  const alertState = useMemo(() => {
    const maxOf = (metric: string): number | undefined => {
      const vals = samples.filter((s) => s.metric === metric).map((s) => s.value);
      return vals.length > 0 ? Math.max(...vals) : undefined;
    };
    const ramUsedMax = (() => {
      const byTs = new Map<number, { used?: number; free?: number }>();
      for (const s of samples) {
        if (s.metric !== 'ram.used_bytes' && s.metric !== 'ram.free_bytes') continue;
        const entry = byTs.get(s.ts) ?? {};
        if (s.metric === 'ram.used_bytes') entry.used = s.value;
        else entry.free = s.value;
        byTs.set(s.ts, entry);
      }
      let peakPct: number | undefined;
      for (const e of byTs.values()) {
        if (e.used !== undefined && e.free !== undefined && e.used + e.free > 0) {
          const pct = (e.used / (e.used + e.free)) * 100;
          if (peakPct === undefined || pct > peakPct) peakPct = pct;
        }
      }
      return peakPct;
    })();
    return evaluateThresholdBreaches(
      { cpu: maxOf('cpu.total'), ramPct: ramUsedMax, tempC: maxOf('temp.cpu_c') },
      settings
    );
  }, [samples, settings]);

  const renderProcRows = (items: ProcessStat[] | undefined, fmt: (v: number) => string) =>
    (items ?? []).map((p) => [String(p.pid), p.name, fmt(p.value)]);

  const renderChartCard = (ch: ChartConfig, isHero: boolean) => {
    const stats = ch.data.series[0] ? computeSeriesStats(ch.data.series[0].data) : null;
    const pinnedIdx = pinned && pinned.chartId === ch.id ? pinned.idx : null;
    return (
      <TuiPanel key={ch.id} title={ch.title} variant="telemetry">
        {ch.data.xLabels.length === 0 ? (
          <div className="hw-muted">{t('history.noData')}</div>
        ) : (
          <div className="hw-chart-card">
            <div className="hw-chart-stats">
              {stats ? (
                <div className="hw-chart-stats-vals">
                  <span>
                    MIN <strong>{formatStatNum(stats.min)}{ch.unit}</strong>
                  </span>
                  <span>
                    AVG <strong>{formatStatNum(stats.avg)}{ch.unit}</strong>
                  </span>
                  <span>
                    MAX <strong>{formatStatNum(stats.max)}{ch.unit}</strong>
                  </span>
                  <span className="hw-text-accent">
                    CUR <strong>{formatStatNum(stats.cur)}{ch.unit}</strong>
                  </span>
                </div>
              ) : (
                <span />
              )}
              {!isHero && (
                <TuiButton size="sm" onClick={() => openDetailFor(ch.id)}>
                  {t('history.inspectBtn')}
                </TuiButton>
              )}
            </div>
            <TuiSparkline
              label={ch.data.series[0]?.label ?? 'TREND'}
              width={isHero ? 960 : 500}
              height={isHero ? 240 : 185}
              min={ch.min}
              max={ch.max}
              unit={ch.unit}
              xLabels={ch.data.xLabels}
              series={ch.data.series}
              thresholds={ch.thresholds}
              pinnedIndex={isHero ? pinnedIdx : null}
              onPointClick={isHero ? (idx) => inspectTimestamp(ch, idx) : undefined}
              fill
              interactive
            />
          </div>
        )}
      </TuiPanel>
    );
  };

  return (
    <TuiWindow title={t('nav.history')} badge={`RANGE: ${t(`history.range${range}`)}`} hotkey="F3" variant="telemetry">
      <div className="hw-toolbar">
        <TuiTabs
          options={viewOptions}
          value={viewMode}
          onChange={setViewMode}
          decorator={{ prefix: '', suffix: '' }}
        />
        <TuiTabs
          options={rangeOptions}
          value={range}
          onChange={setRange}
          decorator={{ prefix: '', suffix: '' }}
        />
      </div>

      {!loading && alertState.level && (
        <div style={{ marginBottom: '12px' }}>
          <TuiAlertBanner variant={alertState.level} title={t('history.alertTitle')}>
            {alertState.breaches.map((b) => `${b.metric} ${b.valueText} (${b.limitText})`).join(' · ')}
          </TuiAlertBanner>
        </div>
      )}

      {loading ? (
        <TuiLoader
          title="SYS // SELF-TEST"
          banner="NODE_PULSE // TELEMETRY HISTORY"
          subtitle={`WINDOW: ${t(`history.range${range}`)}`}
          steps={[
            { label: 'DB: OPENING SQLITE ARCHIVE', status: 'OK' },
            { label: 'TS: AGGREGATING METRIC SERIES', status: 'OK' },
          ]}
          prompt={t('common.loading')}
        />
      ) : viewMode === 'overview' ? (
        <div className="hw-grid-2">
          {charts.map((ch) => renderChartCard(ch, false))}
        </div>
      ) : (
        <div className="hw-stack">
          <div className="hw-toolbar">
            <TuiTabs
              options={detailOptions}
              value={activeDetailChart.id}
              onChange={(id) => openDetailFor(id)}
              decorator={{ prefix: '', suffix: '' }}
            />
          </div>

          {renderChartCard(activeDetailChart, true)}

          <TuiPanel title={t('history.procInspectorTitle')} variant="telemetry">
            <div className="hw-proc-inspector">
              {pinned ? (
                <div className="hw-proc-meta">
                  <TuiBadge variant="accent">
                    {new Date(pinned.ts * 1000).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </TuiBadge>
                  <span className="hw-muted">
                    {t('history.procSource')}: {activeDetailChart.title}
                  </span>
                </div>
              ) : (
                <div className="hw-muted">{t('history.procClickHint')}</div>
              )}

              {procLoading ? (
                <div className="hw-muted">{t('common.loading')}</div>
              ) : pinned && !procSnap ? (
                <div className="hw-muted">{t('history.procNoSnapshot')}</div>
              ) : (
                <div className="hw-live-procs">
                  <TuiPanel title={t('live.topCpu')}>
                    <TuiTable
                      headers={[t('live.pid'), t('live.name'), t('live.value')]}
                      rows={renderProcRows(procSnap?.top_cpu, (v) => `${v.toFixed(1)}%`)}
                      emptyText={t('live.noProcs')}
                    />
                  </TuiPanel>
                  <TuiPanel title={t('live.topRam')}>
                    <TuiTable
                      headers={[t('live.pid'), t('live.name'), t('live.value')]}
                      rows={renderProcRows(procSnap?.top_ram, formatBytes)}
                      emptyText={t('live.noProcs')}
                    />
                  </TuiPanel>
                  <TuiPanel title={t('live.topNet')}>
                    <TuiTable
                      headers={[t('live.pid'), t('live.name'), t('live.value')]}
                      rows={renderProcRows(procSnap?.top_net, formatRate)}
                      emptyText={t('live.noProcs')}
                    />
                  </TuiPanel>
                </div>
              )}
            </div>
          </TuiPanel>
        </div>
      )}
    </TuiWindow>
  );
};
