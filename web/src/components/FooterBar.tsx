import React from 'react';
import { TuiFooterBar, type FooterKeyItem, type ThemeName } from '@udrk/retro-ui';
import { useI18n } from '../i18n';
import type { TabId } from './TopNav';

export interface FooterBarProps {
  activeTab: TabId;
  crtMode: boolean;
  theme: ThemeName;
  onSelectTab: (tab: TabId) => void;
  onOpenHelp: () => void;
  onToggleCrt: () => void;
  onCycleTheme: () => void;
}

export const FooterBar: React.FC<FooterBarProps> = ({
  activeTab,
  crtMode,
  theme,
  onSelectTab,
  onOpenHelp,
  onToggleCrt,
  onCycleTheme,
}) => {
  const { t } = useI18n();

  const mobileTabs: { id: TabId; key: string; label: string }[] = [
    { id: 'live', key: '1', label: t('nav.live') },
    { id: 'history', key: '2', label: t('nav.history') },
    { id: 'storage', key: '3', label: t('nav.storage') },
    { id: 'settings', key: '4', label: t('nav.settings') },
  ];

  const desktopItems: FooterKeyItem[] = [
    { id: 'help', hotkey: 'F1', label: t('footer.help'), onClick: onOpenHelp },
    {
      id: 'live',
      hotkey: 'F2',
      label: t('nav.live'),
      active: activeTab === 'live',
      onClick: () => onSelectTab('live'),
    },
    {
      id: 'history',
      hotkey: 'F3',
      label: t('nav.history'),
      active: activeTab === 'history',
      onClick: () => onSelectTab('history'),
    },
    {
      id: 'storage',
      hotkey: 'F4',
      label: t('nav.storage'),
      active: activeTab === 'storage',
      onClick: () => onSelectTab('storage'),
    },
    {
      id: 'settings',
      hotkey: 'F5',
      label: t('nav.settings'),
      active: activeTab === 'settings',
      onClick: () => onSelectTab('settings'),
    },
    {
      id: 'crt',
      hotkey: 'C',
      label: `${t('footer.crt')}: ${crtMode ? 'ON' : 'OFF'}`,
      active: crtMode,
      onClick: onToggleCrt,
    },
    {
      id: 'theme',
      hotkey: 'T',
      label: `${t('footer.theme')}: ${theme.toUpperCase()}`,
      onClick: onCycleTheme,
    },
  ];

  return (
    <>
      <nav className="hw-mobile-nav">
        {mobileTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`hw-mobile-tab ${active ? 'is-active' : ''}`}
            >
              <span className="hw-mobile-tab-key">{tab.key}.</span>
              <span className="hw-mobile-tab-label">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="hw-desktop-footer">
        <TuiFooterBar
          items={desktopItems}
          right={<span className="hw-muted">ZIMABLADE // TELEMETRY</span>}
        />
      </div>
    </>
  );
};
