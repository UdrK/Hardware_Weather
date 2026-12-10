import React, { useEffect, useState } from 'react';
import {
  TuiBadge,
  TuiLoader,
  TuiPanel,
  TuiProgressBar,
  TuiStatusMatrix,
  TuiTable,
  TuiWindow,
} from '@udrk/retro-ui';
import { fetchStorage, StorageResponse } from '../api/client';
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
        <TuiLoader
          title="SYS // SELF-TEST"
          banner="NODE_PULSE // STORAGE & S.M.A.R.T."
          steps={[
            { label: 'FS: PROBING MOUNTED VOLUMES', status: 'OK' },
            { label: 'DEV: READING S.M.A.R.T. ATTRIBUTES', status: 'OK' },
          ]}
          prompt={t('common.loading')}
        />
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

  const diskItems = Array.from(mounts.entries()).map(([mount, info]) => {
    const total = info.used + info.free;
    const pct = total > 0 ? (info.used / total) * 100 : 0;
    return {
      mount,
      used: formatBytes(info.used),
      free: formatBytes(info.free),
      total: formatBytes(total),
      pct,
    };
  });

  const diskRows = diskItems.map((item) => [
    item.mount,
    item.used,
    item.free,
    item.total,
    <TuiProgressBar key={item.mount} value={item.pct} width={12} variant="segmented" />,
  ]);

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
          <div className="hw-storage-desktop">
            <TuiTable
              headers={[t('storage.mount'), t('storage.used'), t('storage.free'), t('storage.total'), '%']}
              rows={diskRows}
              emptyText={t('storage.noDisks')}
            />
          </div>
          <div className="hw-storage-mobile">
            <div className="tui-table-wrap">
              <table className="tui-table hw-storage-mobile-table">
                <thead>
                  <tr>
                    <th>{t('storage.mount')}</th>
                    <th>{t('storage.used')}</th>
                    <th>{t('storage.free')}</th>
                    <th>{t('storage.total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {diskItems.length === 0 ? (
                    <tr className="tui-table-empty-row">
                      <td colSpan={4} className="tui-table-empty">
                        {t('storage.noDisks')}
                      </td>
                    </tr>
                  ) : (
                    diskItems.map((item) => (
                      <React.Fragment key={item.mount}>
                        <tr className="hw-storage-row-main">
                          <td>{item.mount}</td>
                          <td>{item.used}</td>
                          <td>{item.free}</td>
                          <td>{item.total}</td>
                        </tr>
                        <tr className="hw-storage-row-bar">
                          <td colSpan={4}>
                            <div className="hw-storage-bar-cell">
                              <TuiProgressBar value={item.pct} width={16} variant="segmented" />
                            </div>
                          </td>
                        </tr>
                      </React.Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TuiPanel>

        {showSmart && (
          <TuiPanel title={t('storage.smartTitle')} variant="telemetry">
            {data.smart.length > 0 && (
              <div style={{ marginBottom: '10px' }}>
                <TuiStatusMatrix
                  columns={3}
                  cellSize="sm"
                  items={data.smart.map((d) => ({
                    id: d.device,
                    label: `${d.device} (${d.status})`,
                    status: d.status === 'PASSED' ? 'ok' : 'danger',
                  }))}
                />
              </div>
            )}
            <TuiTable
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
