import React, { useEffect, useState } from 'react';
import {
  TuiAlertBanner,
  TuiBadge,
  TuiPanel,
  TuiSegmentDisplay,
  TuiSparkline,
  TuiSpecList,
  TuiTable,
  TuiThresholdBar,
  TuiWindow,
} from '@udrk/retro-ui';
import { LiveSnapshot, ProcessStat, Settings } from '../api/client';
import { TelemetryLoader } from '../components/TelemetryLoader';
import { useI18n } from '../i18n';
import { formatBytes, formatRate, formatUptime } from '../utils/format';
import { evaluateThresholdBreaches } from '../utils/thresholds';

const MAX_LIVE_POINTS = 40;

interface LiveTrace {
  cpu: number[];
  ram: number[];
  rxKb: number[];
  txKb: number[];
}

export const LiveDashboard: React.FC<{
  snap: LiveSnapshot | null;
  sseOnline?: boolean;
  settings: Settings;
}> = ({ snap, sseOnline = false, settings }) => {
  const { t } = useI18n();
  const [trace, setTrace] = useState<LiveTrace>({ cpu: [], ram: [], rxKb: [], txKb: [] });

  useEffect(() => {
    if (!snap) return;
    const ramPct = snap.ram_total_bytes > 0 ? (snap.ram_used_bytes / snap.ram_total_bytes) * 100 : 0;
    setTrace((prev) => ({
      cpu: [...prev.cpu.slice(-(MAX_LIVE_POINTS - 1)), Number(snap.cpu_percent.toFixed(1))],
      ram: [...prev.ram.slice(-(MAX_LIVE_POINTS - 1)), Number(ramPct.toFixed(1))],
      rxKb: [...prev.rxKb.slice(-(MAX_LIVE_POINTS - 1)), Number((snap.net_rx_bps / 1024).toFixed(1))],
      txKb: [...prev.txKb.slice(-(MAX_LIVE_POINTS - 1)), Number((snap.net_tx_bps / 1024).toFixed(1))],
    }));
  }, [snap]);

  const badge = sseOnline ? t('common.statusOnline') : t('common.statusOffline');

  if (!snap) {
    return (
      <TuiWindow title={t('nav.live')} badge={badge} hotkey="F2">
        <TelemetryLoader />
      </TuiWindow>
    );
  }

  const ramPct = snap.ram_total_bytes > 0 ? (snap.ram_used_bytes / snap.ram_total_bytes) * 100 : 0;
  const ramFree = Math.max(0, snap.ram_total_bytes - snap.ram_used_bytes);
  const netIssues = (snap.net_errors ?? 0) + (snap.net_drops ?? 0);

  const alertState = evaluateThresholdBreaches(
    { cpu: snap.cpu_percent, ramPct, tempC: snap.temp_c },
    settings
  );

  const renderProcRows = (items: ProcessStat[] | undefined, fmt: (v: number) => string) =>
    (items ?? []).map((p) => [String(p.pid), p.name, fmt(p.value)]);

  const cpuSpecs = [
    { label: t('live.iowait'), value: `${(snap.cpu_iowait ?? 0).toFixed(1)}%` },
    {
      label: t('live.freq'),
      value: snap.cpu_freq_mhz !== undefined ? `${Math.round(snap.cpu_freq_mhz)} MHz` : t('common.na'),
    },
    {
      label: t('live.load'),
      value: `${(snap.load1 ?? 0).toFixed(2)} / ${(snap.load5 ?? 0).toFixed(2)} / ${(snap.load15 ?? 0).toFixed(2)}`,
    },
    { label: t('live.procs'), value: snap.procs !== undefined ? String(snap.procs) : t('common.na') },
  ];

  const ramSpecs = [
    { label: t('live.used'), value: formatBytes(snap.ram_used_bytes), highlight: true },
    { label: t('live.free'), value: formatBytes(ramFree) },
    { label: t('live.total'), value: formatBytes(snap.ram_total_bytes) },
    { label: t('live.uptime'), value: formatUptime(snap.uptime_s) },
  ];

  return (
    <TuiWindow title={t('nav.live')} badge={badge} hotkey="F2" variant="telemetry">
      <div className="hw-live-hud">
        {alertState.level && (
          <TuiAlertBanner variant={alertState.level} title={t('history.alertTitle')}>
            {alertState.breaches.map((b) => `${b.metric} ${b.valueText} (${b.limitText})`).join(' · ')}
          </TuiAlertBanner>
        )}

        {/* ROW 1: HERO TELEMETRY (CPU + MEMORY) */}
        <div className="hw-live-hero">
          <TuiPanel title={t('live.cpu')} variant="telemetry">
            <div className="hw-hero-body">
              <div className="hw-hero-top">
                <TuiSegmentDisplay
                  value={`${snap.cpu_percent.toFixed(1)}%`}
                  size="lg"
                  color={
                    snap.cpu_percent >= settings.cpu_danger
                      ? 'danger'
                      : snap.cpu_percent >= settings.cpu_warn
                        ? 'highlight'
                        : 'accent'
                  }
                />
                <div className="hw-hero-specs">
                  <TuiSpecList dense items={cpuSpecs} />
                </div>
              </div>

              <TuiThresholdBar
                value={Number(snap.cpu_percent.toFixed(1))}
                width={32}
                thresholds={[
                  { value: settings.cpu_warn, label: `${settings.cpu_warn}% WARN`, level: 'warn' },
                  { value: settings.cpu_danger, label: `${settings.cpu_danger}% DANG`, level: 'danger' },
                ]}
              />

              {snap.cpu_cores && snap.cpu_cores.length > 0 && (
                <div className="hw-core-block">
                  <div className="hw-sub-label">{t('live.cores')}</div>
                  <div className="hw-core-grid">
                    {snap.cpu_cores.map((pct, idx) => {
                      const tone =
                        pct >= settings.cpu_danger ? 'is-danger' : pct >= settings.cpu_warn ? 'is-warn' : 'is-ok';
                      return (
                        <div key={idx} className="hw-core-cell">
                          <span className="hw-core-id">C{idx}</span>
                          <div className="hw-core-bar">
                            <div className={`hw-core-fill ${tone}`} style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} />
                          </div>
                          <span className="hw-core-val">{Math.round(pct)}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <TuiSparkline
                label={t('live.liveTrace')}
                data={trace.cpu}
                min={0}
                max={100}
                width={420}
                height={78}
                unit="%"
                fill
                variant={
                  snap.cpu_percent >= settings.cpu_danger
                    ? 'danger'
                    : snap.cpu_percent >= settings.cpu_warn
                      ? 'highlight'
                      : 'accent'
                }
              />
            </div>
          </TuiPanel>

          <TuiPanel title={t('live.ram')} variant="telemetry">
            <div className="hw-hero-body">
              <div className="hw-hero-top">
                <TuiSegmentDisplay
                  value={`${ramPct.toFixed(1)}%`}
                  size="lg"
                  color={
                    ramPct >= settings.ram_danger
                      ? 'danger'
                      : ramPct >= settings.ram_warn
                        ? 'highlight'
                        : 'success'
                  }
                />
                <div className="hw-hero-specs">
                  <TuiSpecList dense items={ramSpecs} />
                </div>
              </div>

              <TuiThresholdBar
                value={Number(ramPct.toFixed(0))}
                width={32}
                thresholds={[
                  { value: settings.ram_warn, label: `${settings.ram_warn}% WARN`, level: 'warn' },
                  { value: settings.ram_danger, label: `${settings.ram_danger}% DANG`, level: 'danger' },
                ]}
              />

              <TuiSparkline
                label={t('live.liveTrace')}
                data={trace.ram}
                min={0}
                max={100}
                width={420}
                height={118}
                unit="%"
                fill
                variant={
                  ramPct >= settings.ram_danger
                    ? 'danger'
                    : ramPct >= settings.ram_warn
                      ? 'highlight'
                      : 'success'
                }
              />
            </div>
          </TuiPanel>
        </div>

        {/* ROW 2: SUBSYSTEMS (NETWORK + THERMAL/POWER) */}
        <div className="hw-live-hero">
          <TuiPanel title={t('live.network')} variant="telemetry">
            <div className="hw-hero-body">
              <div className="hw-net-kpis">
                <TuiSegmentDisplay
                  label={`${t('live.rx')} (${formatRate(snap.net_rx_bps)})`}
                  value={(snap.net_rx_bps / 1024).toFixed(1)}
                  size="md"
                  color="accent"
                />
                <TuiSegmentDisplay
                  label={`${t('live.tx')} (${formatRate(snap.net_tx_bps)})`}
                  value={(snap.net_tx_bps / 1024).toFixed(1)}
                  size="md"
                  color="success"
                />
                <div className="hw-net-health">
                  <span className="hw-sub-label">{t('live.netErrDrop')}</span>
                  <TuiBadge variant={netIssues > 0 ? 'danger' : 'success'}>
                    {Math.round(snap.net_errors ?? 0)} / {Math.round(snap.net_drops ?? 0)}
                  </TuiBadge>
                </div>
              </div>
              <TuiSparkline
                label={t('live.liveTrace')}
                width={420}
                height={88}
                min={0}
                unit=" KB/s"
                fill
                series={[
                  { label: t('live.rx'), data: trace.rxKb, variant: 'accent' },
                  { label: t('live.tx'), data: trace.txKb, variant: 'success' },
                ]}
              />
            </div>
          </TuiPanel>

          <TuiPanel title={t('live.power')} variant="telemetry">
            <div className="hw-hero-body">
              <div className="hw-net-kpis">
                <TuiSegmentDisplay
                  label={t('live.temp')}
                  value={snap.temp_c !== undefined ? `${snap.temp_c.toFixed(1)}°C` : t('common.na')}
                  size="md"
                  color={
                    snap.temp_c === undefined
                      ? 'accent'
                      : snap.temp_c >= settings.temp_danger
                        ? 'danger'
                        : snap.temp_c >= settings.temp_warn
                          ? 'highlight'
                          : 'success'
                  }
                />
                <TuiSegmentDisplay
                  label={`${t('live.power')} (W)`}
                  value={snap.power_watts !== undefined ? snap.power_watts.toFixed(1) : t('common.na')}
                  size="md"
                  color="highlight"
                />
              </div>

              <TuiSpecList
                dense
                items={[
                  ...(snap.temps && snap.temps.length > 0
                    ? snap.temps.map((tz) => ({
                        label: tz.label.toUpperCase(),
                        value: `${tz.value_c.toFixed(1)}°C`,
                        highlight: tz.value_c >= settings.temp_warn,
                      }))
                    : []),
                  { label: t('live.uptime'), value: formatUptime(snap.uptime_s) },
                  { label: t('live.procs'), value: snap.procs !== undefined ? String(snap.procs) : t('common.na') },
                ]}
              />
            </div>
          </TuiPanel>
        </div>

        {/* ROW 3: TOP PROCESSES */}
        <div className="hw-live-procs">
          <TuiPanel title={t('live.topCpu')}>
            <TuiTable
              headers={[t('live.pid'), t('live.name'), t('live.value')]}
              rows={renderProcRows(snap.top_cpu, (v) => `${v.toFixed(1)}%`)}
              emptyText={t('live.noProcs')}
            />
          </TuiPanel>

          <TuiPanel title={t('live.topRam')}>
            <TuiTable
              headers={[t('live.pid'), t('live.name'), t('live.value')]}
              rows={renderProcRows(snap.top_ram, formatBytes)}
              emptyText={t('live.noProcs')}
            />
          </TuiPanel>

          <TuiPanel title={t('live.topNet')}>
            <TuiTable
              headers={[t('live.pid'), t('live.name'), t('live.value')]}
              rows={renderProcRows(snap.top_net, formatRate)}
              emptyText={t('live.noProcs')}
            />
          </TuiPanel>
        </div>
      </div>
    </TuiWindow>
  );
};
