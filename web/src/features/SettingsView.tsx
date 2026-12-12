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
  const [cpuWarn, setCpuWarn] = useState(String(settings.cpu_warn ?? 65));
  const [cpuDanger, setCpuDanger] = useState(String(settings.cpu_danger ?? 85));
  const [ramWarn, setRamWarn] = useState(String(settings.ram_warn ?? 75));
  const [ramDanger, setRamDanger] = useState(String(settings.ram_danger ?? 90));
  const [tempWarn, setTempWarn] = useState(String(settings.temp_warn ?? 65));
  const [tempDanger, setTempDanger] = useState(String(settings.temp_danger ?? 80));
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
    if (settings.theme !== 'crt') {
      void persist({ theme: 'crt' });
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

  const commitThresholds = (overrides?: Partial<Record<'cpuWarn' | 'cpuDanger' | 'ramWarn' | 'ramDanger' | 'tempWarn' | 'tempDanger', string>>) => {
    const cw = parseFloat(overrides?.cpuWarn ?? cpuWarn);
    const cd = parseFloat(overrides?.cpuDanger ?? cpuDanger);
    const rw = parseFloat(overrides?.ramWarn ?? ramWarn);
    const rd = parseFloat(overrides?.ramDanger ?? ramDanger);
    const tw = parseFloat(overrides?.tempWarn ?? tempWarn);
    const td = parseFloat(overrides?.tempDanger ?? tempDanger);
    if (
      ![cw, cd, rw, rd, tw, td].every((n) => Number.isFinite(n) && n > 0) ||
      cw >= cd ||
      rw >= rd ||
      tw >= td
    ) {
      setStatus({ ok: false, text: t('settings.thresholdInvalid') });
      return;
    }
    if (
      cw === settings.cpu_warn &&
      cd === settings.cpu_danger &&
      rw === settings.ram_warn &&
      rd === settings.ram_danger &&
      tw === settings.temp_warn &&
      td === settings.temp_danger
    ) {
      return;
    }
    void persist({
      cpu_warn: cw,
      cpu_danger: cd,
      ram_warn: rw,
      ram_danger: rd,
      temp_warn: tw,
      temp_danger: td,
    });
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

        <TuiPanel title={`1. ${t('settings.themeLabel')}`}>
          <TuiThemeSelector value={theme} onChange={handleSelectTheme} decorator="none" />
        </TuiPanel>

        <TuiPanel title={`2. ${t('settings.langLabel')}`}>
          <div className="hw-btn-row">
            {langs.map((l) => (
              <TuiButton
                key={l.id}
                variant={settings.language === l.id ? 'accent' : 'default'}
                onClick={() => void persist({ language: l.id })}
              >
                {l.label}
              </TuiButton>
            ))}
          </div>
        </TuiPanel>

        <TuiPanel title={`3. ${t('settings.retentionDays')}`}>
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

        <TuiPanel title={`4. ${t('settings.showSmartLabel')}`}>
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

        <TuiPanel title={`5. ${t('settings.crtLabel')}`}>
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

        <TuiPanel title={`6. ${t('settings.thresholdsTitle')}`}>
          <div className="hw-threshold-grid">
            <span className="hw-muted">{t('settings.thresholdCpu')}</span>
            <TuiInput
              prompt="W>"
              type="number"
              value={cpuWarn}
              onChange={(e) => setCpuWarn(e.target.value)}
              onBlur={() => commitThresholds()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              wrapperClassName="hw-input-num"
            />
            <TuiInput
              prompt="D>"
              type="number"
              value={cpuDanger}
              onChange={(e) => setCpuDanger(e.target.value)}
              onBlur={() => commitThresholds()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              wrapperClassName="hw-input-num"
            />

            <span className="hw-muted">{t('settings.thresholdRam')}</span>
            <TuiInput
              prompt="W>"
              type="number"
              value={ramWarn}
              onChange={(e) => setRamWarn(e.target.value)}
              onBlur={() => commitThresholds()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              wrapperClassName="hw-input-num"
            />
            <TuiInput
              prompt="D>"
              type="number"
              value={ramDanger}
              onChange={(e) => setRamDanger(e.target.value)}
              onBlur={() => commitThresholds()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              wrapperClassName="hw-input-num"
            />

            <span className="hw-muted">{t('settings.thresholdTemp')}</span>
            <TuiInput
              prompt="W>"
              type="number"
              value={tempWarn}
              onChange={(e) => setTempWarn(e.target.value)}
              onBlur={() => commitThresholds()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              wrapperClassName="hw-input-num"
            />
            <TuiInput
              prompt="D>"
              type="number"
              value={tempDanger}
              onChange={(e) => setTempDanger(e.target.value)}
              onBlur={() => commitThresholds()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              wrapperClassName="hw-input-num"
            />
          </div>
          <div style={{ marginTop: '8px' }}>
            <small className="hw-muted">{t('settings.thresholdsHint')}</small>
          </div>
        </TuiPanel>
      </div>
    </TuiWindow>
  );
};
