import React from 'react';
import { TuiHelpModal, type HelpShortcutItem } from '@udrk/retro-ui';
import { useI18n } from '../i18n';

export interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

const ASCII_BANNER = [
  '╔═══════════════════════════════════════════════════════════════════════════════════════════════════╗',
  '║    __ _____   ___  ___ _      _____   ___  ____   _      _________ ________ _________             ║',
  '║   / // / _ | / _ \\/ _ \\ | /| / / _ | / _ \\/ __/__| | /| / / __/ _ /_  __/ // / __/ _ \\  TUI       ║',
  '║  / _  / __ |/ , _/ // / |/ |/ / __ |/ , _/ _//___/ |/ |/ / _// __ |/ / / _  / _// , _/  v1.0      ║',
  '║ /_//_/_/ |_/_/|_/____/|__/|__/_/ |_/_/|_/___/    |__/|__/___/_/ |_/_/ /_//_/___/_/|_|   TELEMETRY ║',
  '╚═══════════════════════════════════════════════════════════════════════════════════════════════════╝',
].join('\n');

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  const { t } = useI18n();

  const shortcuts: HelpShortcutItem[] = [
    { key: 'F1 / ?', description: t('help.showHelp') },
    { key: 'F2 / 1', description: t('help.live') },
    { key: 'F3 / 2', description: t('help.history') },
    { key: 'F4 / 3', description: t('help.storage') },
    { key: 'F5 / 4', description: t('help.settings') },
    { key: 'C', description: t('help.toggleCrt') },
    { key: 'T', description: t('help.cycleTheme') },
    { key: 'ESC', description: t('help.close') },
  ];

  return (
    <TuiHelpModal
      open={open}
      title={t('help.title')}
      closeLabel={t('help.closeBtn')}
      shortcuts={shortcuts}
      className="hw-help-modal"
      banner={
        <div className="hw-ascii-wrap">
          <pre className="hw-ascii-banner">{ASCII_BANNER}</pre>
        </div>
      }
      onClose={onClose}
    />
  );
};
