import { describe, expect, it } from 'vitest';
import { formatBytes, formatRate, formatUptime } from './format';

describe('format helpers', () => {
  it('formats bytes cleanly', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe('2.0 GB');
  });

  it('formats network rates', () => {
    expect(formatRate(2048)).toBe('2.0 KB/s');
  });

  it('formats uptime durations', () => {
    expect(formatUptime(90060)).toBe('1d 1h 1m');
    expect(formatUptime(3660)).toBe('1h 1m');
    expect(formatUptime(120)).toBe('2m');
  });
});
