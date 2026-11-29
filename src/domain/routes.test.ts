import { describe, expect, it } from 'vitest';
import { distToSegment, evaluateRoutes, lightShares, nightWarning, offsetPoint, samplePolyline, scoreRoute } from './routes';
import { haversine } from './geo';
import { isLitValue, overpassQuery, parseOverpass, type LatLng } from './osmAreas';

const O = { lat: 38.72, lng: -9.14 };
const dLat = (m: number) => m / 111_195;
const line = (m: number, n = 2): LatLng[] => Array.from({ length: n }, (_, i) => [O.lat + dLat((m * i) / (n - 1)), O.lng]);

describe('samplePolyline', () => {
  it('samples every ~25 m including ends', () => {
    const s = samplePolyline(line(100), 25);
    expect(s.length).toBeGreaterThanOrEqual(5); // 0,25,50,75,(100) + end
    expect(s.length).toBeLessThanOrEqual(6);
    expect(haversine(s[0]!, s[1]!)).toBeCloseTo(25, 0);
  });
});

describe('distToSegment', () => {
  it('measures perpendicular distance in metres', () => {
    const a: LatLng = [O.lat, O.lng];
    const b: LatLng = [O.lat + dLat(100), O.lng];
    const p = { lat: O.lat + dLat(50), lng: O.lng + 10 / (111_195 * Math.cos((O.lat * Math.PI) / 180)) };
    expect(distToSegment(p, a, b)).toBeCloseTo(10, 0);
  });
});

describe('lightShares', () => {
  it('lit / unlit / unknown by nearest tagged street within 20 m', () => {
    const route = samplePolyline(line(300), 25);
    const litWay = { lit: true, coords: line(100) };
    const darkWay = { lit: false, coords: [[O.lat + dLat(110), O.lng], [O.lat + dLat(200), O.lng]] as LatLng[] };
    const s = lightShares(route, [litWay, darkWay]);
    expect(s.lit).toBeGreaterThan(0.3);
    expect(s.unlit).toBeGreaterThan(0.2);
    expect(s.unknown).toBeGreaterThan(0.2);
    expect(s.lit + s.unlit + s.unknown).toBeCloseTo(1);
  });
});

describe('osm lit parsing', () => {
  it('maps lit values and keeps lit ways separate from green areas', () => {
    expect(isLitValue('yes')).toBe(true);
    expect(isLitValue('24/7')).toBe(true);
    expect(isLitValue('no')).toBe(false);
    const a = parseOverpass({
      elements: [
        { type: 'way', tags: { highway: 'footway', lit: 'yes' }, geometry: [{ lat: 1, lon: 1 }, { lat: 2, lon: 2 }] },
        { type: 'way', tags: { highway: 'path', lit: 'no' }, geometry: [{ lat: 1, lon: 1 }, { lat: 2, lon: 2 }] },
      ],
    });
    expect(a.lit).toEqual([
      { lit: true, coords: [[1, 1], [2, 2]] },
      { lit: false, coords: [[1, 1], [2, 2]] },
    ]);
    expect(a.green).toHaveLength(0);
    expect(overpassQuery({ south: 0, west: 0, north: 1, east: 1 }, { lit: true })).toContain('way[highway][lit]');
  });
});

describe('offsetPoint', () => {
  it('moves the start ~150 m away from home', () => {
    for (const bearing of [0, 90, 200, 315]) expect(haversine(O, offsetPoint(O, 150, bearing))).toBeCloseTo(150, -1);
  });
});

describe('ranking', () => {
  const sq = (lat: number, lng: number, d: number): LatLng[] => [[lat, lng], [lat + d, lng], [lat + d, lng + d], [lat, lng + d], [lat, lng]];
  const parkRoute = { coords: line(500, 10), distanceM: 500 };
  const streetRoute = { coords: line(500, 10).map(([a, b]) => [a, b + 0.01] as LatLng), distanceM: 500 };
  const areas = {
    green: [sq(O.lat - 0.001, O.lng - 0.001, 0.006)],
    water: [],
    lit: [{ lit: true, coords: streetRoute.coords }, { lit: false, coords: parkRoute.coords }],
  };

  it('by day prefers the park', () => {
    const r = evaluateRoutes([streetRoute, parkRoute], areas, false);
    expect(r[0]!.coords).toBe(parkRoute.coords);
    expect(r[0]!.green).toBeGreaterThan(0.9);
  });

  it('at night prefers the lit street over the dark park', () => {
    const r = evaluateRoutes([parkRoute, streetRoute], areas, true);
    expect(r[0]!.coords).toBe(streetRoute.coords);
    expect(nightWarning(r[1]!.light)).toMatch(/sem iluminação/);
    expect(nightWarning(r[0]!.light)).toBeNull();
  });

  it('score penalises unlit streets at night', () => {
    expect(scoreRoute(0.5, { lit: 0.2, unlit: 0.8, unknown: 0 }, true)).toBeLessThan(
      scoreRoute(0.5, { lit: 0.2, unlit: 0, unknown: 0.8 }, true),
    );
  });
});
