import React, { useState } from 'react';
import { TuiButton, TuiInput, TuiPanel, TuiThemeSelector, TuiWindow, useTheme, type ThemeName } from '@udrk/retro-ui';
import { saveSettings, Settings } from '../api/client';
import { Language, useI18n } from '../i18n';

export const SettingsView: React.FC<{
  settings: Settings;
  crtMode: boolean;
  onToggleCrt: () => void;
  onUpdated: (s: Settings) => void;
}> = ({ settings, crtMode, onToggleCrt, onUpdated }) => {
  const { t, setLang } = useI18n();
  const { theme, setTheme } = useTheme({
    storageKey: 'hw_weather_theme',
    defaultTheme: 'cyan',
  });
  const [retention, setRetention] = useState(String(settings.retention_days));
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const persist = async (patch: Partial<Settings>) => {
    const next: Settings = { ...settings, ...patch };
    try {
      const saved = await saveSettings(next);
      setLang(saved.language);
      onUpdated(saved);
      setStatus({ ok: true, text: t('common.saved') });
    } catch {
      setStatus({ ok: false, text: t('common.error') });
    }
  };

  const handleSelectTheme = (nextTheme: ThemeName) => {
    setTheme(nextTheme);
    const backendTheme: Settings['theme'] = nextTheme === 'win98' ? 'win98' : 'crt';
    if (settings.theme !== backendTheme) {
      void persist({ theme: backendTheme });
    } else {
      setStatus({ ok: true, text: t('common.saved') });
    }
  };

  const commitRetention = () => {
    const parsed = parseInt(retention, 10);
    const days = Number.isFinite(parsed) ? Math.max(1, Math.min(3650, parsed)) : settings.retention_days;
    setRetention(String(days));
    if (days !== settings.retention_days) {
      void persist({ retention_days: days });
    }
  };

  const langs: { id: Language; label: string }[] = [
    { id: 'en', label: t('settings.langEn') },
    { id: 'it', label: t('settings.langIt') },
  ];

  return (
    <TuiWindow title={t('settings.title')} badge="NODE: LOCALHOST" hotkey="F5">
      <div className="hw-settings">
        {status && (
          <div className={`hw-settings-status ${status.ok ? '' : 'error'}`}>
            &gt;&gt; {status.text}
          </div>
        )}

        <TuiPanel title={`┌──[ 1. ${t('settings.themeLabel')} ]`}>
          <TuiThemeSelector value={theme} onChange={handleSelectTheme} />
        </TuiPanel>

        <TuiPanel title={`┌──[ 2. ${t('settings.langLabel')} ]`}>
          <div className="hw-btn-row">
            {langs.map((l) => (
              <TuiButton
                key={l.id}
                variant={settings.language === l.id ? 'accent' : 'default'}
                onClick={() => void persist({ language: l.id })}
              >
                [{l.label}]
              </TuiButton>
            ))}
          </div>
        </TuiPanel>

        <TuiPanel title={`┌──[ 3. ${t('settings.retentionDays')} ]`}>
          <div className="hw-btn-row" style={{ alignItems: 'center' }}>
            <TuiInput
              prompt=">"
              type="number"
              inputMode="numeric"
              min={1}
              max={3650}
              value={retention}
              onChange={(e) => setRetention(e.target.value)}
              onBlur={commitRetention}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              wrapperClassName="hw-input-num"
            />
            <small className="hw-muted">{t('settings.retentionHint')}</small>
          </div>
        </TuiPanel>

        <TuiPanel title={`┌──[ 4. ${t('settings.showSmartLabel')} ]`}>
          <div className="hw-btn-row">
            <TuiButton
              variant={settings.show_smart ? 'accent' : 'default'}
              onClick={() => void persist({ show_smart: true })}
            >
              ON {settings.show_smart ? '●' : ''}
            </TuiButton>
            <TuiButton
              variant={!settings.show_smart ? 'accent' : 'default'}
              onClick={() => void persist({ show_smart: false })}
            >
              OFF {!settings.show_smart ? '●' : ''}
            </TuiButton>
          </div>
        </TuiPanel>

        <TuiPanel title={`┌──[ 5. ${t('settings.crtLabel')} ]`}>
          <div className="hw-btn-row">
            <TuiButton
              variant={crtMode ? 'accent' : 'default'}
              onClick={() => {
                if (!crtMode) onToggleCrt();
                setStatus({ ok: true, text: t('common.saved') });
              }}
            >
              ON {crtMode ? '●' : ''}
            </TuiButton>
            <TuiButton
              variant={!crtMode ? 'accent' : 'default'}
              onClick={() => {
                if (crtMode) onToggleCrt();
                setStatus({ ok: true, text: t('common.saved') });
              }}
            >
              OFF {!crtMode ? '●' : ''}
            </TuiButton>
          </div>
        </TuiPanel>
      </div>
    </TuiWindow>
  );
};
