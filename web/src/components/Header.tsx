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
      brand="HW-TUI"
      meta={
        <>
          NODE:{' '}
          <span className={sseOnline ? 'hw-text-success' : 'hw-text-danger'}>
            {sseOnline ? 'ONLINE' : 'STANDBY'}
          </span>
        </>
      }
      title={t('common.appTitle')}
      right={
        <>
          <TuiClock />
          <TuiButton
            variant="accent"
            hotkey="F1"
            onClick={onOpenHelp}
            title="Keyboard guide (F1)"
          >
            {t('header.help')}
          </TuiButton>
        </>
      }
    />
  );
};
