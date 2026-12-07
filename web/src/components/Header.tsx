import React from 'react';
import { TuiButton, TuiClock, TuiHeader } from '@udrk/retro-ui';
import { useI18n } from '../i18n';

export interface HeaderProps {
  sseOnline: boolean;
  onOpenHelp: () => void;
}

export const Header: React.FC<HeaderProps> = ({ sseOnline, onOpenHelp }) => {
  const { t } = useI18n();

  return (
    <TuiHeader
      left={
        <div className="tui-header-group">
          <span className="tui-header-brand">┌─[ HW-TUI ]</span>
          <span className="tui-header-meta">
            ──[ NODE:{' '}
            <span className={sseOnline ? 'hw-text-success' : 'hw-text-danger'}>
              {sseOnline ? 'ONLINE' : 'STANDBY'}
            </span>{' '}
            ]──
          </span>
        </div>
      }
      center={<span className="tui-header-title hw-header-title">{t('common.appTitle')}</span>}
      right={
        <div className="tui-header-group">
          <TuiClock />
          <TuiButton
            variant="accent"
            hotkey="F1"
            onClick={onOpenHelp}
            title="Keyboard guide (F1)"
          >
            {t('header.help')}
          </TuiButton>
          <span className="tui-header-corner">─┐</span>
        </div>
      }
    />
  );
};
