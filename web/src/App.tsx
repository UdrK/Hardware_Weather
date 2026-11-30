import React, { useEffect, useState } from 'react';
import { fetchSettings, LiveSnapshot, Settings } from './api/client';
import { HistoryCharts } from './features/HistoryCharts';
import { LiveDashboard } from './features/LiveDashboard';
import { SettingsView } from './features/SettingsView';
import { StorageSmart } from './features/StorageSmart';
import { I18nProvider, useI18n } from './i18n';
import {
  RetroStatusBar,
  RetroTabs,
  RetroTheme,
  RetroWindow,
  TabItem,
  ThemeProvider,
  useTheme,
} from './retro-ui';
import './App.css';

type TabId = 'live' | 'history' | 'storage' | 'settings';

const DEFAULT_SETTINGS: Settings = {
  retention_days: 30,
  theme: 'crt',
  language: 'en',
  show_smart: true,
};

const Shell: React.FC = () => {
  const { t, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = useState<TabId>('live');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [liveSnap, setLiveSnap] = useState<LiveSnapshot | null>(null);
  const [sseOnline, setSseOnline] = useState(false);

  useEffect(() => {
    fetchSettings()
      .then((cfg) => {
        setSettings(cfg);
        setTheme(cfg.theme);
        setLang(cfg.language);
      })
      .catch(() => {});
  }, [setTheme, setLang]);

  // Connect SSE only while viewing Live tab so ZimaBlade stays idle otherwise.
  useEffect(() => {
    if (tab !== 'live') {
      setSseOnline(false);
      return;
    }
    const es = new EventSource('/api/live');
    es.onopen = () => setSseOnline(true);
    es.onmessage = (ev) => {
      try {
        setLiveSnap(JSON.parse(ev.data) as LiveSnapshot);
        setSseOnline(true);
      } catch {
        // Ignore malformed frame.
      }
    };
    es.onerror = () => setSseOnline(false);
    return () => {
      es.close();
      setSseOnline(false);
    };
  }, [tab]);

  // Keyboard shortcuts: 1-4 switch tabs, T toggles CRT <-> Win98.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === '1') setTab('live');
      else if (e.key === '2') setTab('history');
      else if (e.key === '3') setTab('storage');
      else if (e.key === '4') setTab('settings');
      else if (e.key === 't' || e.key === 'T') {
        const next: RetroTheme = theme === 'crt' ? 'win98' : 'crt';
        setTheme(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [theme, setTheme]);

  const tabs: TabItem[] = [
    { id: 'live', label: t('nav.live'), shortcut: '1' },
    { id: 'history', label: t('nav.history'), shortcut: '2' },
    { id: 'storage', label: t('nav.storage'), shortcut: '3' },
    { id: 'settings', label: t('nav.settings'), shortcut: '4' },
  ];

  return (
    <RetroWindow
      title={t('common.appTitle')}
      rightSlot={<span>{sseOnline ? t('common.statusOnline') : t('common.statusOffline')}</span>}
    >
      <RetroTabs tabs={tabs} activeId={tab} onSelect={(id) => setTab(id as TabId)} />
      <main className="hw-main">
        {tab === 'live' && <LiveDashboard snap={liveSnap} />}
        {tab === 'history' && <HistoryCharts />}
        {tab === 'storage' && <StorageSmart showSmart={settings.show_smart} />}
        {tab === 'settings' && <SettingsView settings={settings} onUpdated={setSettings} />}
      </main>
      <RetroStatusBar left={t('common.shortcutsHint')} right={`THEME: ${theme.toUpperCase()}`} />
    </RetroWindow>
  );
};

export const App: React.FC = () => (
  <ThemeProvider initialTheme="crt">
    <I18nProvider initialLang="en">
      <Shell />
    </I18nProvider>
  </ThemeProvider>
);

export default App;
