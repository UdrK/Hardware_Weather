import React, { useEffect, useState } from 'react';
import { TuiLoader, TuiPanel, TuiTabs, TuiWindow, type TuiTabOption } from '@udrk/retro-ui';
import { fetchHistory, Sample } from '../api/client';
import { useI18n } from '../i18n';
import { ChartSeries, RetroChart } from './RetroChart';

const RANGES = ['1h', '6h', '24h', '7d', '30d'] as const;
type RangeId = (typeof RANGES)[number];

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

function buildAligned(samples: Sample[], specs: { metric: string; label?: string; name: string; scale?: number }[]): {
  timestamps: number[];
  series: ChartSeries[];
} {
  const tsSet = new Set<number>();
  const lookup = new Map<string, Map<number, number>>();
  for (const s of samples) {
    const key = s.metric;
    tsSet.add(s.ts);
    if (!lookup.has(key)) lookup.set(key, new Map());
    const map = lookup.get(key)!;
    // Sum across interfaces (e.g., net) or pick matching label if provided.
    map.set(s.ts, (map.get(s.ts) ?? 0) + s.value);
  }
  const timestamps = Array.from(tsSet).sort((a, b) => a - b);
  const series: ChartSeries[] = specs.map((sp) => {
    const map = lookup.get(sp.metric);
    const scale = sp.scale ?? 1;
    return {
      label: sp.name,
      values: timestamps.map((ts) => {
        const v = map?.get(ts);
        return v !== undefined ? v * scale : null;
      }),
    };
  });
  return { timestamps, series };
}

export const HistoryCharts: React.FC = () => {
  const { t } = useI18n();
  const [range, setRange] = useState<RangeId>('1h');
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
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

  const rangeOptions: TuiTabOption<RangeId>[] = RANGES.map((r) => ({
    id: r,
    label: t(`history.range${r}`),
  }));

  const charts = [
    {
      title: t('history.cpuTotal'),
      data: buildAligned(samples.filter((s) => s.metric === 'cpu.total' || s.metric === 'cpu.iowait'), [
        { metric: 'cpu.total', name: 'CPU %' },
        { metric: 'cpu.iowait', name: 'IOwait %' },
      ]),
    },
    {
      title: t('history.cpuLoad'),
      data: buildAligned(samples.filter((s) => s.metric.startsWith('cpu.load')), [
        { metric: 'cpu.load1', name: '1m' },
        { metric: 'cpu.load5', name: '5m' },
        { metric: 'cpu.load15', name: '15m' },
      ]),
    },
    {
      title: t('history.cpuFreq'),
      data: buildAligned(samples.filter((s) => s.metric === 'cpu.freq_mhz'), [
        { metric: 'cpu.freq_mhz', name: 'MHz' },
      ]),
    },
    {
      title: t('history.ramUsage'),
      data: buildAligned(samples.filter((s) => s.metric.startsWith('ram.')), [
        { metric: 'ram.used_bytes', name: 'Used MB', scale: 1 / (1024 * 1024) },
        { metric: 'ram.free_bytes', name: 'Free MB', scale: 1 / (1024 * 1024) },
      ]),
    },
    {
      title: t('history.temperature'),
      data: buildAligned(samples.filter((s) => s.metric === 'temp.cpu_c'), [
        { metric: 'temp.cpu_c', name: 'Temp C' },
      ]),
    },
    {
      title: t('history.networkTraffic'),
      data: buildAligned(samples.filter((s) => s.metric === 'net.rx_bps' || s.metric === 'net.tx_bps'), [
        { metric: 'net.rx_bps', name: 'Rx KB/s', scale: 1 / 1024 },
        { metric: 'net.tx_bps', name: 'Tx KB/s', scale: 1 / 1024 },
      ]),
    },
    {
      title: t('history.powerUsage'),
      data: buildAligned(samples.filter((s) => s.metric === 'power.watts'), [
        { metric: 'power.watts', name: 'Watts' },
      ]),
    },
  ];

  return (
    <TuiWindow title={t('nav.history')} badge={`RANGE: ${t(`history.range${range}`)}`} hotkey="F3">
      <div className="hw-toolbar">
        <TuiTabs options={rangeOptions} value={range} onChange={setRange} />
      </div>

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
      ) : (
        <div className="hw-grid-2">
          {charts.map((ch) => (
            <TuiPanel key={ch.title} title={ch.title}>
              {ch.data.timestamps.length === 0 ? (
                <div className="hw-muted">{t('history.noData')}</div>
              ) : (
                <RetroChart timestamps={ch.data.timestamps} series={ch.data.series} />
              )}
            </TuiPanel>
          ))}
        </div>
      )}
    </TuiWindow>
  );
};
