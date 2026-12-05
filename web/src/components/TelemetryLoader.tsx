import React, { useEffect, useState } from 'react';
import { TuiPanel } from '@udrk/retro-ui';
import { useI18n } from '../i18n';

const INIT_STEPS = [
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
  const [visibleSteps, setVisibleSteps] = useState(1);

  useEffect(() => {
    if (visibleSteps >= INIT_STEPS.length) return;
    const timer = window.setTimeout(() => {
      setVisibleSteps((n) => Math.min(INIT_STEPS.length, n + 1));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [visibleSteps]);

  return (
    <TuiPanel title="SYS // SELF-TEST">
      <div className="hw-loader" role="status" aria-live="polite">
        <div className="hw-loader-banner">
          <div>NODE_PULSE // SYSTEM CHECK</div>
          <div className="hw-muted">ZIMABLADE NODE // LOCAL-FIRST MONITOR</div>
        </div>

        <div className="hw-loader-lines">
          {INIT_STEPS.slice(0, visibleSteps).map((step) => (
            <div key={step.label} className="hw-loader-line">
              <span className="hw-loader-label">{step.label}</span>
              <span className="hw-loader-dots" aria-hidden="true" />
              <span className="hw-text-success">[ {step.status} ]</span>
            </div>
          ))}
        </div>

        <div className="hw-loader-prompt">
          <span className="hw-text-accent">&gt;</span>{' '}
          <span>SSE: {t('common.loading')}</span>
          <span className="hw-loader-cursor" aria-hidden="true">_</span>
        </div>
      </div>
    </TuiPanel>
  );
};
