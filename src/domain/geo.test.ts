import { describe, expect, it } from 'vitest';
import {
  addPoint,
  averagePace,
  emptyTrack,
  formatDistance,
  formatPace,
  gpsQuality,
  haversine,
  rollingPace,
  speakPace,
  trackFromPoints,
  type GeoPoint,
} from './geo';

// ~111 m per 0.001° of latitude.
const LISBON = { lat: 38.7223, lng: -9.1393 };
const north = (m: number) => m / 111_195;
const pt = (t: number, metresNorth: number, extra: Partial<GeoPoint> = {}): GeoPoint => ({
  t: t * 1000,
  lat: LISBON.lat + north(metresNorth),
  lng: LISBON.lng,
  acc: 5,
  ...extra,
});

describe('haversine', () => {
  it('measures ~111 m per 0.001° latitude', () => {
    expect(haversine(LISBON, { lat: LISBON.lat + 0.001, lng: LISBON.lng })).toBeCloseTo(111.2, 0);
  });
  it('is zero for the same point', () => {
    expect(haversine(LISBON, LISBON)).toBe(0);
  });
});

describe('addPoint filtering', () => {
  it('first point is an anchor, then distance accumulates', () => {
    let acc = emptyTrack();
    ({ acc } = addPoint(acc, pt(0, 0)));
    const r = addPoint(acc, pt(10, 25)); // 2.5 m/s jog
    expect(r.verdict).toBe('accepted');
    expect(r.acc.distanceM).toBeCloseTo(25, 0);
  });

  it('rejects inaccurate fixes', () => {
    expect(addPoint(emptyTrack(), pt(0, 0, { acc: 60 })).verdict).toBe('inaccurate');
  });

  it('rejects impossible jumps (> 8 m/s)', () => {
    const { acc } = addPoint(emptyTrack(), pt(0, 0));
    expect(addPoint(acc, pt(5, 200)).verdict).toBe('jump');
  });

  it('ignores jitter while standing still', () => {
    let acc = emptyTrack();
    ({ acc } = addPoint(acc, pt(0, 0)));
    for (let i = 1; i <= 30; i++) acc = addPoint(acc, pt(i, i % 2 ? 1.5 : 0)).acc;
    expect(acc.distanceM).toBe(0);
  });

  it('never bridges distance across segments (pause)', () => {
    const track = trackFromPoints([pt(0, 0, { seg: 0 }), pt(10, 25, { seg: 0 }), pt(300, 600, { seg: 1 }), pt(310, 625, { seg: 1 })]);
    expect(track.distanceM).toBeCloseTo(50, 0);
  });

  it('counts long gaps inside a segment (screen locked) and reports partial quality', () => {
    const track = trackFromPoints([pt(0, 0), pt(10, 25), pt(310, 700), pt(320, 725)]);
    expect(track.gapSec).toBe(300);
    expect(track.distanceM).toBeCloseTo(725, 0);
    expect(gpsQuality(track, 320)).toBe('partial');
  });

  it('simulated 1 km jog at 7:00/km with noise and a bad fix', () => {
    const pts: GeoPoint[] = [];
    const speed = 1000 / 420;
    for (let t = 0; t <= 420; t += 3) pts.push(pt(t, speed * t + (t % 2 ? 1 : -1)));
    pts.push(pt(200.5, 5000)); // GPS glitch
    pts.push(pt(201, 480, { acc: 80 })); // inaccurate
    const track = trackFromPoints(pts);
    expect(track.distanceM).toBeGreaterThan(980);
    expect(track.distanceM).toBeLessThan(1060);
    expect(gpsQuality(track, 420)).toBe('good');
    expect(formatPace(averagePace(track.distanceM, 420))).toMatch(/^(6:[45]\d|7:0\d)$/);
  });
});

describe('rollingPace', () => {
  it('computes pace over the last 30 s', () => {
    const pts = Array.from({ length: 11 }, (_, i) => pt(i * 3, i * 3 * 2.5)); // 2.5 m/s
    expect(rollingPace(pts, 30_000)!).toBeCloseTo(400, -1); // 6:40/km
  });
  it('is null when barely moving', () => {
    expect(rollingPace([pt(0, 0), pt(20, 5)], 20_000)).toBeNull();
  });
});

describe('formatting', () => {
  it('pace', () => {
    expect(formatPace(450)).toBe('7:30');
    expect(formatPace(null)).toBe('–:––');
    expect(formatPace(99999)).toBe('–:––');
  });
  it('distance', () => {
    expect(formatDistance(850.4)).toBe('850 m');
    expect(formatDistance(2345)).toBe('2,35 km');
  });
  it('spoken pace', () => {
    expect(speakPace(450)).toBe('7 minutos e 30 segundos por quilómetro');
    expect(speakPace(360)).toBe('6 minutos por quilómetro');
  });
  it('quality none without data', () => {
    expect(gpsQuality(emptyTrack(), 600)).toBe('none');
  });
});
