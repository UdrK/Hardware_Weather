import React, { useCallback, useEffect, useState } from 'react';
import { CrtScanlines, useHotkeys, useTheme, type ThemeName } from '@udrk/retro-ui';
import { fetchSettings, LiveSnapshot, Settings } from './api/client';
import { FooterBar } from './components/FooterBar';
import { Header } from './components/Header';
import { HelpModal } from './components/HelpModal';
import { TopNav, type TabId } from './components/TopNav';
import { HistoryCharts } from './features/HistoryCharts';
import { LiveDashboard } from './features/LiveDashboard';
import { SettingsView } from './features/SettingsView';
import { StorageSmart } from './features/StorageSmart';
import { I18nProvider, useI18n } from './i18n';

const THEME_STORAGE_KEY = 'hw_weather_theme';
const CRT_STORAGE_KEY = 'hw_weather_crt_mode';

const DEFAULT_SETTINGS: Settings = {
  retention_days: 30,
  theme: 'crt',
  language: 'en',
  show_smart: true,
  cpu_warn: 65,
  cpu_danger: 85,
  ram_warn: 75,
  ram_danger: 90,
  temp_warn: 65,
  temp_danger: 80,
};

const Shell: React.FC = () => {
  const { setLang } = useI18n();
  const { theme, setTheme, availableThemes } = useTheme({
    storageKey: THEME_STORAGE_KEY,
    defaultTheme: 'cyan',
  });

  const [tab, setTab] = useState<TabId>('live');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [liveSnap, setLiveSnap] = useState<LiveSnapshot | null>(null);
  const [sseOnline, setSseOnline] = useState(false);
  const [crtMode, setCrtMode] = useState(
    () => localStorage.getItem(CRT_STORAGE_KEY) === 'true',
  );
  const [showHelpModal, setShowHelpModal] = useState(false);

  useEffect(() => {
    fetchSettings()
      .then((cfg) => {
        setSettings(cfg);
        setLang(cfg.language);
        if (!localStorage.getItem(THEME_STORAGE_KEY)) {
          setTheme('cyan');
        }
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

  const toggleCrt = useCallback(() => {
    setCrtMode((prev) => {
      const next = !prev;
      localStorage.setItem(CRT_STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  const cycleTheme = useCallback(() => {
    const idx = availableThemes.findIndex((item) => item.id === theme);
    const next: ThemeName = availableThemes[(idx + 1) % availableThemes.length].id;
    setTheme(next);
  }, [availableThemes, theme, setTheme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showHelpModal) {
        setShowHelpModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showHelpModal]);

  useHotkeys([
    { key: 'F1', handler: () => setShowHelpModal((v) => !v) },
    { key: 'F2', handler: () => setTab('live') },
    { key: '1', handler: () => setTab('live') },
    { key: 'F3', handler: () => setTab('history') },
    { key: '2', handler: () => setTab('history') },
    { key: 'F4', handler: () => setTab('storage') },
    { key: '3', handler: () => setTab('storage') },
    { key: 'F5', handler: () => setTab('settings') },
    { key: '4', handler: () => setTab('settings') },
    { key: 'c', handler: toggleCrt },
    { key: 't', handler: cycleTheme },
  ]);

  return (
    <div className="hw-shell">
      <CrtScanlines enabled={crtMode} />

      <Header
        sseOnline={sseOnline}
        onOpenHelp={() => setShowHelpModal(true)}
      />

      <TopNav
        activeTab={tab}
        sseOnline={sseOnline}
        onSelectTab={setTab}
      />

      <main className="hw-main">
        {tab === 'live' && <LiveDashboard snap={liveSnap} sseOnline={sseOnline} settings={settings} />}
        {tab === 'history' && <HistoryCharts settings={settings} />}
        {tab === 'storage' && <StorageSmart showSmart={settings.show_smart} />}
        {tab === 'settings' && (
          <SettingsView
            settings={settings}
            crtMode={crtMode}
            onToggleCrt={toggleCrt}
            onUpdated={setSettings}
          />
        )}
      </main>

      <FooterBar
        activeTab={tab}
        crtMode={crtMode}
        theme={theme}
        onSelectTab={setTab}
        onOpenHelp={() => setShowHelpModal(true)}
        onToggleCrt={toggleCrt}
        onCycleTheme={cycleTheme}
      />

      <HelpModal open={showHelpModal} onClose={() => setShowHelpModal(false)} />
    </div>
  );
};

export const App: React.FC = () => (
  <I18nProvider initialLang="en">
    <Shell />
  </I18nProvider>
);

export default App;
