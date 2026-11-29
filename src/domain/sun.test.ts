import { describe, expect, it } from 'vitest';
import { isDarkOutside, sunTimes } from './sun';

const LISBON = { lat: 38.7223, lng: -9.1393 };
const utcMinutes = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

describe('sunTimes (Lisbon)', () => {
  it('summer solstice: sunset ≈ 20:05 UTC, sunrise ≈ 05:12 UTC', () => {
    const t = sunTimes(new Date(Date.UTC(2026, 5, 21, 12)), LISBON.lat, LISBON.lng)!;
    expect(Math.abs(utcMinutes(t.sunset) - (20 * 60 + 5))).toBeLessThan(6);
    expect(Math.abs(utcMinutes(t.sunrise) - (5 * 60 + 12))).toBeLessThan(6);
  });

  it('winter solstice: sunset ≈ 17:18 UTC', () => {
    const t = sunTimes(new Date(Date.UTC(2026, 11, 21, 12)), LISBON.lat, LISBON.lng)!;
    expect(Math.abs(utcMinutes(t.sunset) - (17 * 60 + 18))).toBeLessThan(6);
  });

  it('dark detection', () => {
    expect(isDarkOutside(new Date(Date.UTC(2026, 11, 21, 12)), LISBON.lat, LISBON.lng)).toBe(false);
    expect(isDarkOutside(new Date(Date.UTC(2026, 11, 21, 19)), LISBON.lat, LISBON.lng)).toBe(true);
    expect(isDarkOutside(new Date(Date.UTC(2026, 11, 21, 6)), LISBON.lat, LISBON.lng)).toBe(true);
    // 30 min before sunset already counts as "dark" (dusk)
    expect(isDarkOutside(new Date(Date.UTC(2026, 11, 21, 17, 0)), LISBON.lat, LISBON.lng)).toBe(true);
  });
});
