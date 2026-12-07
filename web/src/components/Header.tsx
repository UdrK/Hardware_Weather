import React, { useEffect, useState } from 'react';
import { TuiButton, TuiHeader } from '@udrk/retro-ui';
import { useI18n } from '../i18n';

export interface HeaderProps {
  sseOnline: boolean;
  onOpenHelp: () => void;
}

export const Header: React.FC<HeaderProps> = ({ sseOnline, onOpenHelp }) => {
  const { t } = useI18n();
  const [currentTime, setCurrentTime] = useState(() =>
    new Date().toLocaleTimeString('en-US', { hour12: false }),
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString('en-US', { hour12: false }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <TuiHeader
      className="hw-header"
      left={
        <div className="hw-header-group">
          <span className="hw-header-brand">┌─[ HW-TUI ]</span>
          <span className="hw-header-node">
            ──[ NODE:{' '}
            <span className={sseOnline ? 'hw-text-success' : 'hw-text-danger'}>
              {sseOnline ? 'ONLINE' : 'STANDBY'}
            </span>{' '}
            ]──
          </span>
        </div>
      }
      center={<span className="hw-header-title">{t('common.appTitle')}</span>}
      right={
        <div className="hw-header-group">
          <div className="hw-header-clock">
            <span className="hw-muted">TIME:</span>
            <span className="hw-clock-val">{currentTime}</span>
          </div>
          <TuiButton
            variant="accent"
            hotkey="F1"
            onClick={onOpenHelp}
            title="Keyboard guide (F1)"
          >
            {t('header.help')}
          </TuiButton>
          <span className="hw-header-corner">─┐</span>
        </div>
      }
    />
  );
};
