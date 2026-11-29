import { describe, expect, it } from 'vitest';
import { formatDayLabel, fromDateKey, toDateKey } from './date';

describe('date keys', () => {
  it('uses the local day, padded', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(toDateKey(new Date(2026, 10, 29, 0, 1))).toBe('2026-11-29');
  });

  it('round-trips', () => {
    expect(toDateKey(fromDateKey('2026-02-28'))).toBe('2026-02-28');
  });

  it('labels today and yesterday, across a month boundary', () => {
    const now = new Date(2026, 11, 1, 10);
    expect(formatDayLabel('2026-12-01', now)).toBe('Hoje');
    expect(formatDayLabel('2026-11-30', now)).toBe('Ontem');
    expect(formatDayLabel('2026-11-27', now)).toMatch(/^Sexta-feira, 27 de novembro$/i);
  });
});
