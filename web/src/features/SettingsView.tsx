import React, { useState } from 'react';
import { saveSettings, Settings } from '../api/client';
import { Language, useI18n } from '../i18n';
import { RetroButton, RetroPanel, RetroTheme, useTheme } from '../retro-ui';

export const SettingsView: React.FC<{
  settings: Settings;
  onUpdated: (s: Settings) => void;
}> = ({ settings, onUpdated }) => {
  const { t, setLang } = useI18n();
  const { setTheme } = useTheme();
  const [retention, setRetention] = useState(String(settings.retention_days));
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const persist = async (patch: Partial<Settings>) => {
    const next: Settings = { ...settings, ...patch };
    try {
      const saved = await saveSettings(next);
      setTheme(saved.theme);
      setLang(saved.language);
      onUpdated(saved);
      setStatus({ ok: true, text: t('common.saved') });
    } catch {
      setStatus({ ok: false, text: t('common.error') });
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

  const themes: { id: RetroTheme; label: string }[] = [
    { id: 'crt', label: t('settings.themeCrt') },
    { id: 'win98', label: t('settings.themeWin98') },
  ];

  const langs: { id: Language; label: string }[] = [
    { id: 'en', label: t('settings.langEn') },
    { id: 'it', label: t('settings.langIt') },
  ];

  return (
    <div className="hw-settings">
      {status && (
        <div className={`hw-settings-status ${status.ok ? '' : 'error'}`}>
          &gt;&gt; {status.text}
        </div>
      )}

      <RetroPanel title={`┌──[ 1. ${t('settings.themeLabel')} ]`}>
        <div className="hw-btn-row">
          {themes.map((th) => (
            <RetroButton
              key={th.id}
              active={settings.theme === th.id}
              onClick={() => void persist({ theme: th.id })}
            >
              {th.label} {settings.theme === th.id ? '● ON' : ''}
            </RetroButton>
          ))}
        </div>
      </RetroPanel>

      <RetroPanel title={`┌──[ 2. ${t('settings.langLabel')} ]`}>
        <div className="hw-btn-row">
          {langs.map((l) => (
            <RetroButton
              key={l.id}
              active={settings.language === l.id}
              onClick={() => void persist({ language: l.id })}
            >
              {l.label} {settings.language === l.id ? '● ON' : ''}
            </RetroButton>
          ))}
        </div>
      </RetroPanel>

      <RetroPanel title={`┌──[ 3. ${t('settings.retentionDays')} ]`}>
        <div className="hw-btn-row" style={{ alignItems: 'center' }}>
          <input
            className="retro-input"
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
            style={{ width: 96 }}
          />
          <small className="retro-muted">{t('settings.retentionHint')}</small>
        </div>
      </RetroPanel>

      <RetroPanel title={`┌──[ 4. ${t('settings.showSmartLabel')} ]`}>
        <div className="hw-btn-row">
          <RetroButton
            active={settings.show_smart}
            onClick={() => void persist({ show_smart: true })}
          >
            ON {settings.show_smart ? '●' : ''}
          </RetroButton>
          <RetroButton
            active={!settings.show_smart}
            onClick={() => void persist({ show_smart: false })}
          >
            OFF {!settings.show_smart ? '●' : ''}
          </RetroButton>
        </div>
      </RetroPanel>
    </div>
  );
};
