import React from 'react';
import { TuiTopNav, type TuiNavItem } from '@udrk/retro-ui';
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

  const items: TuiNavItem[] = NAV_ITEMS.map((item) => ({
    id: item.id,
    prefix: `${item.num}.`,
    label: t(item.nameKey),
    hotkey: item.key,
    active: activeTab === item.id,
  }));

  return (
    <TuiTopNav
      items={items}
      ariaLabel={t('nav.navHeader')}
      hideOnMobile
      decorator={{ prefix: '', suffix: '' }}
      onSelect={(id) => onSelectTab(id as TabId)}
      right={
        <>
          <span className="hw-text-accent">COLLECTOR:</span>
          <span className={sseOnline ? 'hw-text-success' : 'hw-muted'}>
            {sseOnline ? '[LIVE] ●' : '[IDLE] ○'}
          </span>
        </>
      }
    />
  );
};
