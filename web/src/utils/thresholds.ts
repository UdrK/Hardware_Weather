import type { Settings } from '../api/client';

export type AlertLevel = 'warning' | 'hazard';

export interface ThresholdBreach {
  metric: string;
  valueText: string;
  limitText: string;
  level: AlertLevel;
}

export function evaluateThresholdBreaches(
  values: { cpu?: number; ramPct?: number; tempC?: number },
  settings: Pick<Settings, 'cpu_warn' | 'cpu_danger' | 'ram_warn' | 'ram_danger' | 'temp_warn' | 'temp_danger'>
): { level: AlertLevel | null; breaches: ThresholdBreach[] } {
  const breaches: ThresholdBreach[] = [];

  const check = (label: string, val: number | undefined, warn: number, danger: number, unit: string) => {
    if (val === undefined || Number.isNaN(val)) return;
    if (val >= danger) {
      breaches.push({
        metric: label,
        valueText: `${val.toFixed(1)}${unit}`,
        limitText: `>${danger}${unit}`,
        level: 'hazard',
      });
    } else if (val >= warn) {
      breaches.push({
        metric: label,
        valueText: `${val.toFixed(1)}${unit}`,
        limitText: `>${warn}${unit}`,
        level: 'warning',
      });
    }
  };

  check('CPU', values.cpu, settings.cpu_warn, settings.cpu_danger, '%');
  check('RAM', values.ramPct, settings.ram_warn, settings.ram_danger, '%');
  check('TEMP', values.tempC, settings.temp_warn, settings.temp_danger, '°C');

  if (breaches.length === 0) return { level: null, breaches: [] };
  const level: AlertLevel = breaches.some((b) => b.level === 'hazard') ? 'hazard' : 'warning';
  return { level, breaches };
}
