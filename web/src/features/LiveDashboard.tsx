import React from 'react';
import { LiveSnapshot, ProcessStat } from '../api/client';
import { useI18n } from '../i18n';
import { RetroPanel, RetroProgress, RetroTable } from '../retro-ui';
import { formatBytes, formatRate, formatUptime } from '../utils/format';

export const LiveDashboard: React.FC<{ snap: LiveSnapshot | null }> = ({ snap }) => {
  const { t } = useI18n();

  if (!snap) {
    return <RetroPanel>{t('common.loading')}</RetroPanel>;
  }

  const ramPct = snap.ram_total_bytes > 0 ? (snap.ram_used_bytes / snap.ram_total_bytes) * 100 : 0;

  const renderProcRows = (items: ProcessStat[] | undefined, fmt: (v: number) => string) =>
    (items ?? []).map((p) => [String(p.pid), p.name, fmt(p.value)]);

  return (
    <div className="hw-grid">
      <RetroPanel title={t('live.cpu')}>
        <div className="hw-kpi">{snap.cpu_percent.toFixed(1)}%</div>
        <RetroProgress value={snap.cpu_percent} />
      </RetroPanel>

      <RetroPanel title={t('live.ram')}>
        <div className="hw-kpi">
          {formatBytes(snap.ram_used_bytes)} / {formatBytes(snap.ram_total_bytes)} ({ramPct.toFixed(0)}%)
        </div>
        <RetroProgress value={ramPct} />
      </RetroPanel>

      <RetroPanel title={t('live.network')}>
        <div className="hw-kpi-sm">
          {t('live.rx')}: {formatRate(snap.net_rx_bps)}
        </div>
        <div className="hw-kpi-sm">
          {t('live.tx')}: {formatRate(snap.net_tx_bps)}
        </div>
      </RetroPanel>

      <RetroPanel title={t('live.power')}>
        <div className="hw-kpi">
          {snap.power_watts !== undefined ? `${snap.power_watts.toFixed(1)} W` : t('common.na')}
        </div>
        <div className="retro-muted">
          {t('live.temp')}: {snap.temp_c !== undefined ? `${snap.temp_c.toFixed(1)} C` : t('common.na')}
          {' | '}
          {t('live.uptime')}: {formatUptime(snap.uptime_s)}
        </div>
      </RetroPanel>

      <RetroPanel title={t('live.topCpu')}>
        <RetroTable
          headers={[t('live.pid'), t('live.name'), t('live.value')]}
          rows={renderProcRows(snap.top_cpu, (v) => `${v.toFixed(1)}%`)}
          emptyText={t('live.noProcs')}
        />
      </RetroPanel>

      <RetroPanel title={t('live.topRam')}>
        <RetroTable
          headers={[t('live.pid'), t('live.name'), t('live.value')]}
          rows={renderProcRows(snap.top_ram, formatBytes)}
          emptyText={t('live.noProcs')}
        />
      </RetroPanel>

      <RetroPanel title={t('live.topNet')}>
        <RetroTable
          headers={[t('live.pid'), t('live.name'), t('live.value')]}
          rows={renderProcRows(snap.top_net, formatRate)}
          emptyText={t('live.noProcs')}
        />
      </RetroPanel>
    </div>
  );
};
