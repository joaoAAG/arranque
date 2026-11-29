import { describe, expect, it } from 'vitest';
import { buildWalkGraph, edgeFactor, nearestNode, planLoops, shortestPath } from './walkGraph';
import type { LatLng, MapAreas, Road, WalkClass } from './osmAreas';
import { haversine } from './geo';

const O = { lat: 38.72, lng: -9.14 };
const dLat = (m: number) => m / 111_195;
const dLng = (m: number) => m / (111_195 * Math.cos((O.lat * Math.PI) / 180));
/** Node id for grid position (x, y), 100 m spacing. */
const id = (x: number, y: number) => 1000 * y + x + 1;
const at = (x: number, y: number): LatLng => [O.lat + dLat(y * 100), O.lng + dLng(x * 100)];

function way(points: [number, number][], walk: WalkClass, highway: string, extra: Partial<Road> = {}): Road {
  return {
    kind: ['primary', 'secondary'].includes(highway) ? 'major' : walk === 'path' ? 'path' : 'minor',
    walk,
    highway,
    coords: points.map(([x, y]) => at(x, y)),
    nodes: points.map(([x, y]) => id(x, y)),
    ...extra,
  };
}

const areas = (roads: Road[], extra: Partial<MapAreas> = {}): MapAreas => ({ green: [], water: [], roads, crossings: [], ...extra });

describe('edgeFactor', () => {
  it('forbids private ways and main roads without sidewalk', () => {
    expect(edgeFactor(way([[0, 0], [1, 0]], 'private', 'service'), false, false)).toBe(Infinity);
    expect(edgeFactor(way([[0, 0], [1, 0]], 'none', 'secondary'), false, false)).toBe(Infinity);
  });
  it('orders footpath < sidewalk < unknown street < unknown main road', () => {
    const f = (w: WalkClass, hw: string) => edgeFactor(way([[0, 0], [1, 0]], w, hw), false, false);
    expect(f('path', 'footway')).toBeLessThan(f('sidewalk', 'residential'));
    expect(f('sidewalk', 'residential')).toBeLessThan(f('unknown', 'residential'));
    expect(f('unknown', 'residential')).toBeLessThan(f('unknown-major', 'primary'));
  });
  it('night punishes dark ways; day rewards green', () => {
    const p = way([[0, 0], [1, 0]], 'path', 'footway', { lit: false });
    expect(edgeFactor(p, true, false)).toBeGreaterThan(edgeFactor({ ...p, lit: true }, true, false));
    expect(edgeFactor(p, false, true)).toBeLessThan(edgeFactor(p, false, false));
  });
});

describe('shortestPath rules', () => {
  it('takes a slightly longer footpath instead of an unknown street', () => {
    const g = buildWalkGraph(
      areas([
        way([[0, 0], [3, 0]], 'unknown', 'residential'), // 300 m direct
        way([[0, 0], [0, 1], [3, 1], [3, 0]], 'path', 'footway'), // 500 m around
      ]),
      false,
    );
    const p = shortestPath(g, id(0, 0), id(3, 0))!;
    expect(p).toContain(id(0, 1));
  });

  it('never uses private ways even if it is the only shortcut', () => {
    const g = buildWalkGraph(
      areas([
        way([[0, 0], [1, 0]], 'private', 'service'),
        way([[0, 0], [0, 1], [1, 1], [1, 0]], 'sidewalk', 'residential'),
      ]),
      false,
    );
    expect(shortestPath(g, id(0, 0), id(1, 0))).toEqual([id(0, 0), id(0, 1), id(1, 1), id(1, 0)]);
    const onlyPrivate = buildWalkGraph(areas([way([[0, 0], [1, 0]], 'private', 'service')]), false);
    expect(shortestPath(onlyPrivate, id(0, 0), id(1, 0))).toBeNull();
  });

  it('crosses a busy road at the zebra, not straight across', () => {
    // Avenue along y=1 from x=0..4. Footways cross it at x=0 (no zebra) and x=3 (zebra).
    const avenue = way([[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]], 'sidewalk', 'secondary');
    const g = buildWalkGraph(
      areas(
        [
          avenue,
          way([[0, 0], [0, 1], [0, 2]], 'path', 'footway'), // crossing without zebra
          way([[3, 0], [3, 1], [3, 2]], 'path', 'footway'), // crossing with zebra
          way([[0, 0], [1, 0], [2, 0], [3, 0]], 'path', 'footway'),
          way([[0, 2], [1, 2], [2, 2], [3, 2]], 'path', 'footway'),
        ],
        { crossings: [{ id: id(3, 1), lat: at(3, 1)[0], lng: at(3, 1)[1], marked: true }] },
      ),
      false,
    );
    const p = shortestPath(g, id(0, 0), id(0, 2))!;
    expect(p).toContain(id(3, 1)); // detour via zebra
    expect(p).not.toContain(id(0, 1));
  });
});

describe('planLoops', () => {
  // 30×30 grid of residential streets with sidewalks, 100 m apart, plus a footpath network.
  const roads: Road[] = [];
  for (let y = 0; y < 30; y++) roads.push(way(Array.from({ length: 30 }, (_, x) => [x, y] as [number, number]), 'sidewalk', 'residential'));
  for (let x = 0; x < 30; x++) roads.push(way(Array.from({ length: 30 }, (_, y) => [x, y] as [number, number]), 'sidewalk', 'residential'));
  const g = buildWalkGraph(areas(roads), false);
  const home = { lat: at(15, 15)[0], lng: at(15, 15)[1] };

  it('returns loops that start/end at home and land near the target length', () => {
    const loops = planLoops(g, home, 3000, 6);
    expect(loops.length).toBeGreaterThanOrEqual(4);
    for (const l of loops) {
      const first = { lat: l.coords[0]![0], lng: l.coords[0]![1] };
      const last = { lat: l.coords.at(-1)![0], lng: l.coords.at(-1)![1] };
      expect(haversine(first, home)).toBeLessThan(80);
      expect(haversine(first, last)).toBeLessThan(1);
      expect(l.distanceM).toBeGreaterThan(3000 * 0.8);
      expect(l.distanceM).toBeLessThan(3000 * 1.25);
    }
  });

  it('loops go in different directions', () => {
    const loops = planLoops(g, home, 3000, 4);
    const mids = loops.map((l) => l.coords[Math.floor(l.coords.length / 3)]!);
    expect(new Set(mids.map((m) => `${m[0].toFixed(4)},${m[1].toFixed(4)}`)).size).toBe(loops.length);
  });

  it('nearestNode ignores isolated nodes', () => {
    expect(nearestNode(g, home)).toBe(id(15, 15));
  });
});

describe('isolated bits', () => {
  it('starts from the main network, not an isolated path right next to home', () => {
    const roads: Road[] = [];
    for (let y = 0; y < 10; y++) roads.push(way(Array.from({ length: 10 }, (_, x) => [x, y] as [number, number]), 'sidewalk', 'residential'));
    for (let x = 0; x < 10; x++) roads.push(way(Array.from({ length: 10 }, (_, y) => [x, y] as [number, number]), 'sidewalk', 'residential'));
    // A condo footway 30 m from home, only connected through a private road.
    const condoA: LatLng = [O.lat + dLat(530), O.lng + dLng(530)];
    const condoB: LatLng = [O.lat + dLat(560), O.lng + dLng(560)];
    roads.push({ kind: 'path', walk: 'path', highway: 'footway', coords: [condoA, condoB], nodes: [90001, 90002] });
    roads.push({ kind: 'minor', walk: 'private', highway: 'service', coords: [at(5, 5), condoA], nodes: [id(5, 5), 90001] });
    const g = buildWalkGraph(areas(roads), false);
    const home = { lat: condoB[0], lng: condoB[1] };
    expect(nearestNode(g, home)).not.toBe(90002);
    expect(g.main.has(id(0, 0))).toBe(true);
    expect(planLoops(g, home, 2000, 4).length).toBeGreaterThan(0);
  });
});

describe('strictness', () => {
  it('balanced follows the direct unknown street; strict detours to the footpath', () => {
    const roads = [
      way([[0, 0], [3, 0]], 'unknown', 'residential'), // 300 m direct
      way([[0, 0], [0, 1], [3, 1], [3, 0]], 'path', 'footway'), // 500 m around
    ];
    const balanced = buildWalkGraph(areas(roads), false, 'balanced');
    const strict = buildWalkGraph(areas(roads), false, 'strict');
    expect(shortestPath(balanced, id(0, 0), id(3, 0))).not.toContain(id(0, 1));
    expect(shortestPath(strict, id(0, 0), id(3, 0))).toContain(id(0, 1));
  });

  it('both still forbid private ways', () => {
    const r = way([[0, 0], [1, 0]], 'private', 'service');
    expect(edgeFactor(r, false, false, 'balanced')).toBe(Infinity);
  });
});
