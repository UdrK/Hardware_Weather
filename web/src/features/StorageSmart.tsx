import React, { useEffect, useState } from 'react';
import { TuiBadge, TuiPanel, TuiWindow } from '@udrk/retro-ui';
import { fetchStorage, StorageResponse } from '../api/client';
import { RetroProgressBar } from '../components/RetroProgressBar';
import { RetroTable } from '../components/RetroTable';
import { useI18n } from '../i18n';
import { formatBytes } from '../utils/format';

export const StorageSmart: React.FC<{ showSmart: boolean }> = ({ showSmart }) => {
  const { t } = useI18n();
  const [data, setData] = useState<StorageResponse | null>(null);

  useEffect(() => {
    fetchStorage().then(setData).catch(() => setData({ disks: [], smart: [] }));
  }, []);

  const badge = showSmart ? 'S.M.A.R.T.: ON' : 'DISKS';

  if (!data) {
    return (
      <TuiWindow title={t('nav.storage')} badge={badge} hotkey="F4">
        <TuiPanel>
          <span className="hw-muted">&gt; {t('common.loading')}</span>
        </TuiPanel>
      </TuiWindow>
    );
  }

  const mounts = new Map<string, { used: number; free: number }>();
  for (const s of data.disks) {
    const cur = mounts.get(s.label) ?? { used: 0, free: 0 };
    if (s.metric === 'disk.used_bytes') cur.used = s.value;
    if (s.metric === 'disk.free_bytes') cur.free = s.value;
    mounts.set(s.label, cur);
  }

  const diskRows = Array.from(mounts.entries()).map(([mount, info]) => {
    const total = info.used + info.free;
    const pct = total > 0 ? (info.used / total) * 100 : 0;
    return [
      mount,
      formatBytes(info.used),
      formatBytes(info.free),
      formatBytes(total),
      <RetroProgressBar key={mount} value={pct} width={12} />,
    ];
  });

  const smartRows = data.smart.map((d) => [
    d.device,
    d.model || t('common.na'),
    <TuiBadge key={d.device} variant={d.status === 'PASSED' ? 'success' : 'danger'}>
      {d.status}
    </TuiBadge>,
    d.temp_c !== undefined ? `${d.temp_c.toFixed(0)} C` : t('common.na'),
  ]);

  return (
    <TuiWindow title={t('nav.storage')} badge={badge} hotkey="F4">
      <div className="hw-stack">
        <TuiPanel title={t('storage.disksTitle')}>
          <RetroTable
            headers={[t('storage.mount'), t('storage.used'), t('storage.free'), t('storage.total'), '%']}
            rows={diskRows}
            emptyText={t('storage.noDisks')}
          />
        </TuiPanel>

        {showSmart && (
          <TuiPanel title={t('storage.smartTitle')}>
            <RetroTable
              headers={[t('storage.device'), t('storage.model'), t('storage.status'), t('storage.temp')]}
              rows={smartRows}
              emptyText={t('storage.noSmart')}
            />
          </TuiPanel>
        )}
      </div>
    </TuiWindow>
  );
};
