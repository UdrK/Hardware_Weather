import React from 'react';
import { TuiLoader, type TuiLoaderStep } from '@udrk/retro-ui';
import { useI18n } from '../i18n';

const INIT_STEPS: TuiLoaderStep[] = [
  { label: 'CPU: PROBING CORES & FREQUENCY', status: 'OK' },
  { label: 'MEM: CHECKING RAM ALLOCATION', status: 'OK' },
  { label: 'NET: INITIALIZING I/O INTERFACES', status: 'OK' },
  { label: 'SYS: READING THERMALS & POWER', status: 'OK' },
];

/**
 * Retro terminal-style self-test loading screen shown while waiting for the first SSE snapshot.
 */
export const TelemetryLoader: React.FC = () => {
  const { t } = useI18n();

  return (
    <TuiLoader
      title="SYS // SELF-TEST"
      banner="NODE_PULSE // SYSTEM CHECK"
      subtitle="ZIMABLADE NODE // LOCAL-FIRST MONITOR"
      steps={INIT_STEPS}
      prompt={`SSE: ${t('common.loading')}`}
    />
  );
};
