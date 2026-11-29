import { describe, expect, it } from 'vitest';
import {
  avoidPolygonsFor,
  crossingAnalysis,
  dedupeRoutes,
  distToSegment,
  evaluateRoutes,
  lightShares,
  nightWarning,
  offsetPoint,
  safetyWarnings,
  samplePolyline,
  scoreRoute,
  walkAnalysis,
} from './routes';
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

describe('sidewalks', () => {
  const route = samplePolyline(line(400), 25);
  const roads = [
    { kind: 'path' as const, walk: 'path' as const, coords: line(100) },
    { kind: 'major' as const, walk: 'none' as const, coords: [[O.lat + dLat(100), O.lng], [O.lat + dLat(200), O.lng]] as LatLng[] },
    { kind: 'minor' as const, walk: 'sidewalk' as const, coords: [[O.lat + dLat(200), O.lng], [O.lat + dLat(300), O.lng]] as LatLng[] },
  ];

  it('splits safe / risky / unknown and extracts the risky stretch', () => {
    const a = walkAnalysis(route, roads);
    expect(a.shares.safe).toBeGreaterThan(0.4);
    expect(a.shares.risky).toBeGreaterThan(0.15);
    expect(a.shares.unknown).toBeGreaterThan(0.15);
    expect(a.hazards.length).toBeGreaterThanOrEqual(1);
    expect(safetyWarnings({ walk: a.shares, crossings: { unsafe: [], safe: 0 } }).join()).toMatch(/sem passeio/);
  });

  it('a route along a road without sidewalk loses to one on footpaths', () => {
    const footRoute = { coords: line(300, 10), distanceM: 300 };
    const roadRoute = { coords: line(300, 10).map(([a, b]) => [a, b + 0.01] as LatLng), distanceM: 300 };
    const r = evaluateRoutes([roadRoute, footRoute], {
      green: [],
      water: [],
      lit: [],
      roads: [
        { kind: 'path', walk: 'path', coords: footRoute.coords },
        { kind: 'major', walk: 'none', coords: roadRoute.coords },
      ],
    }, false);
    expect(r[0]!.coords).toBe(footRoute.coords);
    expect(r[1]!.walk.risky).toBeGreaterThan(0.9);
  });

  it('risky stretches outweigh greenery', () => {
    expect(scoreRoute(1, { lit: 0, unlit: 0, unknown: 1 }, false, { safe: 0, risky: 0.5, unknown: 0.5 })).toBeLessThan(
      scoreRoute(0.2, { lit: 0, unlit: 0, unknown: 1 }, false, { safe: 0.5, risky: 0, unknown: 0.5 }),
    );
  });
});

describe('road crossings', () => {
  const kx = 111_195 * Math.cos((O.lat * Math.PI) / 180);
  const east = (m: number) => m / kx;
  // Busy road running east–west at +100 m north.
  const road = { kind: 'major' as const, highway: 'secondary', coords: [[O.lat + dLat(100), O.lng - east(200)], [O.lat + dLat(100), O.lng + east(200)]] as LatLng[] };
  // Route going straight north across it.
  const across: LatLng[] = [[O.lat, O.lng], [O.lat + dLat(200), O.lng]];

  it('flags a busy-road crossing without zebra', () => {
    const r = crossingAnalysis(across, [road], []);
    expect(r.unsafe).toHaveLength(1);
    expect(r.unsafe[0]![0]).toBeCloseTo(O.lat + dLat(100), 4);
  });

  it('a zebra within 15 m makes it safe', () => {
    const r = crossingAnalysis(across, [road], [{ lat: O.lat + dLat(100), lng: O.lng + east(8), marked: true }]);
    expect(r.unsafe).toHaveLength(0);
    expect(r.safe).toBe(1);
  });

  it('an unmarked mapped crossing is still unsafe', () => {
    const r = crossingAnalysis(across, [road], [{ lat: O.lat + dLat(100), lng: O.lng, marked: false }]);
    expect(r.unsafe).toHaveLength(1);
  });

  it('joining and following the road is not a crossing', () => {
    const join: LatLng[] = [[O.lat, O.lng], [O.lat + dLat(100), O.lng], [O.lat + dLat(100), O.lng + east(150)]];
    expect(crossingAnalysis(join, [road], []).unsafe).toHaveLength(0);
  });

  it('small residential streets are ignored', () => {
    expect(crossingAnalysis(across, [{ ...road, kind: 'minor', highway: 'residential' }], []).unsafe).toHaveLength(0);
  });

  it('warnings mention private property and crossings', () => {
    const w = safetyWarnings({ walk: { safe: 0.5, risky: 0.1, unknown: 0.4, private: 0.1 }, crossings: { unsafe: [[0, 0], [1, 1]], safe: 0 } });
    expect(w).toEqual(['⚠️ Passa por propriedade privada', '⚠️ 2 travessias sem passadeira']);
  });
});

describe('detours', () => {
  it('avoid polygons skip the start and merge close points', () => {
    const polys = avoidPolygonsFor(
      [[O.lat + dLat(10), O.lng], [O.lat + dLat(300), O.lng], [O.lat + dLat(305), O.lng], [O.lat + dLat(600), O.lng]],
      O,
    );
    expect(polys).toHaveLength(2);
    const ring = polys[0]![0]!;
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]);
    expect(ring[0]![0]).toBeLessThan(O.lng); // [lng, lat] order
  });

  it('dedupes identical routes', () => {
    const a = { coords: line(500, 5), distanceM: 1000 };
    const b = { coords: line(500, 5), distanceM: 1004 };
    const c = { coords: line(900, 5), distanceM: 1800 };
    expect(dedupeRoutes([a, b, c])).toEqual([a, c]);
  });
});
