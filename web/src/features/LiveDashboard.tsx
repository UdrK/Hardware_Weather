import React from 'react';
import {
  TuiPanel,
  TuiSegmentDisplay,
  TuiSpecList,
  TuiTable,
  TuiThresholdBar,
  TuiWindow,
} from '@udrk/retro-ui';
import { LiveSnapshot, ProcessStat } from '../api/client';
import { TelemetryLoader } from '../components/TelemetryLoader';
import { useI18n } from '../i18n';
import { formatBytes, formatRate, formatUptime } from '../utils/format';

export const LiveDashboard: React.FC<{ snap: LiveSnapshot | null; sseOnline?: boolean }> = ({
  snap,
  sseOnline = false,
}) => {
  const { t } = useI18n();

  const badge = sseOnline ? 'SSE: LIVE' : 'SSE: IDLE';

  if (!snap) {
    return (
      <TuiWindow title={t('nav.live')} badge={badge} hotkey="F2">
        <TelemetryLoader />
      </TuiWindow>
    );
  }

  const ramPct = snap.ram_total_bytes > 0 ? (snap.ram_used_bytes / snap.ram_total_bytes) * 100 : 0;

  const renderProcRows = (items: ProcessStat[] | undefined, fmt: (v: number) => string) =>
    (items ?? []).map((p) => [String(p.pid), p.name, fmt(p.value)]);

  return (
    <TuiWindow title={t('nav.live')} badge={badge} hotkey="F2" variant="telemetry">
      <div className="hw-grid">
        <TuiPanel title={t('live.cpu')} variant="telemetry">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <TuiSegmentDisplay
              value={`${snap.cpu_percent.toFixed(1)}%`}
              size="md"
              color={snap.cpu_percent >= 85 ? 'danger' : snap.cpu_percent >= 65 ? 'highlight' : 'accent'}
            />
            <TuiThresholdBar
              value={Number(snap.cpu_percent.toFixed(1))}
              width={20}
              thresholds={[
                { value: 65, label: '65%', level: 'warn' },
                { value: 85, label: '85%', level: 'danger' },
              ]}
            />
          </div>
        </TuiPanel>

        <TuiPanel title={t('live.ram')} variant="telemetry">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="hw-kpi-sm">
              {formatBytes(snap.ram_used_bytes)} / {formatBytes(snap.ram_total_bytes)}
            </div>
            <TuiThresholdBar
              value={Number(ramPct.toFixed(0))}
              width={20}
              thresholds={[
                { value: 75, label: '75%', level: 'warn' },
                { value: 90, label: '90%', level: 'danger' },
              ]}
            />
          </div>
        </TuiPanel>

        <TuiPanel title={t('live.network')} variant="telemetry">
          <TuiSpecList
            items={[
              { label: t('live.rx'), value: formatRate(snap.net_rx_bps), highlight: true },
              { label: t('live.tx'), value: formatRate(snap.net_tx_bps), highlight: true },
            ]}
          />
        </TuiPanel>

        <TuiPanel title={t('live.power')} variant="telemetry">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {snap.temp_c !== undefined && (
              <TuiSegmentDisplay
                label={t('live.temp')}
                value={`${snap.temp_c.toFixed(1)}°C`}
                size="sm"
                color={snap.temp_c >= 80 ? 'danger' : snap.temp_c >= 65 ? 'highlight' : 'success'}
              />
            )}
            <TuiSpecList
              dense
              items={[
                {
                  label: t('live.power'),
                  value: snap.power_watts !== undefined ? `${snap.power_watts.toFixed(1)} W` : t('common.na'),
                  highlight: true,
                },
                { label: t('live.uptime'), value: formatUptime(snap.uptime_s) },
              ]}
            />
          </div>
        </TuiPanel>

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
    </TuiWindow>
  );
};
