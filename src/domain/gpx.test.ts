import { describe, expect, it } from 'vitest';
import { buildGpx } from './gpx';

describe('buildGpx', () => {
  it('writes one trkseg per tracking segment, sorted by time, escaped name', () => {
    const t0 = Date.UTC(2026, 10, 30, 7, 0, 0);
    const gpx = buildGpx('S1 & D1 <teste>', [
      { t: t0 + 4000, lat: 38.7201, lng: -9.14, acc: 5, seg: 0 },
      { t: t0, lat: 38.72, lng: -9.14, acc: 10, alt: 50, seg: 0 },
      { t: t0 + 60000, lat: 38.73, lng: -9.14, acc: 5, seg: 1 },
    ]);
    expect(gpx).toContain('<name>S1 &amp; D1 &lt;teste&gt;</name>');
    expect(gpx.match(/<trkseg>/g)).toHaveLength(2);
    expect(gpx.indexOf('38.7200000')).toBeLessThan(gpx.indexOf('38.7201000'));
    expect(gpx).toContain('<ele>50.0</ele><time>2026-11-30T07:00:00.000Z</time>');
    expect(gpx).toMatch(/^<\?xml/);
  });
});
