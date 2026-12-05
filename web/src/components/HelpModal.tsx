import React from 'react';
import { TuiHelpModal, type HelpShortcutItem } from '@udrk/retro-ui';
import { useI18n } from '../i18n';

export interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

const ASCII_BANNER = [
  '╔══════════════════════════════════════════════════════════════════════════╗',
  '║    _   ______  ____  ______   ____  __  ____   _____ ______              ║',
  '║   / | / / __ \\/ __ \\/ ____/  / __ \\/ / / / /  / ___// ____/  TUI         ║',
  '║  /  |/ / / / / / / / __/    / /_/ / / / / /   \\__ \\/ __/     v1.0        ║',
  '║ / /|  / /_/ / /_/ / /___   / ____/ /_/ / /______/ / /___     TELEMETRY   ║',
  '║/_/ |_|\\____/_____/_____/  /_/    \\____/_____/____/_____/                 ║',
  '╚══════════════════════════════════════════════════════════════════════════╝',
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
      bannerText={ASCII_BANNER}
      onClose={onClose}
    />
  );
};
