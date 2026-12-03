import React from 'react';
import { useI18n } from '../i18n';

export type TabId = 'live' | 'history' | 'storage' | 'settings';

export interface TopNavProps {
  activeTab: TabId;
  sseOnline: boolean;
  onSelectTab: (tab: TabId) => void;
}

const NAV_ITEMS: { id: TabId; num: string; key: string; nameKey: string }[] = [
  { id: 'live', num: '1', key: 'F2', nameKey: 'nav.live' },
  { id: 'history', num: '2', key: 'F3', nameKey: 'nav.history' },
  { id: 'storage', num: '3', key: 'F4', nameKey: 'nav.storage' },
  { id: 'settings', num: '4', key: 'F5', nameKey: 'nav.settings' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  sseOnline,
  onSelectTab,
}) => {
  const { t } = useI18n();

  return (
    <nav className="hw-topnav" aria-label={t('nav.navHeader')}>
      <div className="hw-topnav-items">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`hw-topnav-item ${active ? 'is-active' : ''}`}
            >
              <span className="hw-nav-arrow">{active ? '►' : ' '}</span>
              <span className="hw-nav-label">
                {item.num}. [{t(item.nameKey)}]
              </span>
              <span className="hw-nav-key">{item.key}</span>
            </button>
          );
        })}
      </div>

      <div className="hw-topnav-status">
        <span className="hw-text-accent">COLLECTOR:</span>
        <span className={sseOnline ? 'hw-text-success' : 'hw-muted'}>
          {sseOnline ? '[LIVE] ●' : '[IDLE] ○'}
        </span>
      </div>
    </nav>
  );
};
