/** Route-planning helpers: sampling, lighting share, privacy offset and ranking. Pure. */
import type { Crossing, LatLng, LitWay, MapAreas, Road } from './osmAreas';
import { greenShare } from './osmAreas';
import { haversine } from './geo';

const M_PER_DEG = 111_195;

/** Points every `stepM` metres along a polyline (always includes both ends). */
export function samplePolyline(coords: LatLng[], stepM = 25): { lat: number; lng: number }[] {
  if (coords.length === 0) return [];
  const out = [{ lat: coords[0]![0], lng: coords[0]![1] }];
  let carry = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = { lat: coords[i - 1]![0], lng: coords[i - 1]![1] };
    const b = { lat: coords[i]![0], lng: coords[i]![1] };
    const d = haversine(a, b);
    let t = stepM - carry;
    while (t <= d) {
      const f = t / d;
      out.push({ lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f });
      t += stepM;
    }
    carry = d - (t - stepM);
  }
  const last = coords.at(-1)!;
  out.push({ lat: last[0], lng: last[1] });
  return out;
}

/** Distance in metres from a point to a segment (local equirectangular projection). */
export function distToSegment(p: { lat: number; lng: number }, a: LatLng, b: LatLng): number {
  const kx = M_PER_DEG * Math.cos((p.lat * Math.PI) / 180);
  const ax = (a[1] - p.lng) * kx;
  const ay = (a[0] - p.lat) * M_PER_DEG;
  const bx = (b[1] - p.lng) * kx;
  const by = (b[0] - p.lat) * M_PER_DEG;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

export interface LightShares {
  lit: number;
  unlit: number;
  unknown: number;
}

/**
 * For each sample, the index of the nearest way within `maxM` metres (or -1).
 * Ways are prefiltered by their padded bounding boxes.
 */
export function nearestWays(samples: { lat: number; lng: number }[], ways: { coords: LatLng[] }[], maxM = 20): number[] {
  const pad = maxM / M_PER_DEG;
  const boxed = ways.map((w, idx) => {
    let s = Infinity, n = -Infinity, we = Infinity, e = -Infinity;
    for (const [la, ln] of w.coords) {
      s = Math.min(s, la); n = Math.max(n, la); we = Math.min(we, ln); e = Math.max(e, ln);
    }
    return { idx, c: w.coords, s: s - pad, n: n + pad, we: we - pad * 1.4, e: e + pad * 1.4 };
  });
  return samples.map((p) => {
    let best = Infinity;
    let bestIdx = -1;
    for (const b of boxed) {
      if (p.lat < b.s || p.lat > b.n || p.lng < b.we || p.lng > b.e) continue;
      for (let i = 1; i < b.c.length; i++) {
        const d = distToSegment(p, b.c[i - 1]!, b.c[i]!);
        if (d < best) {
          best = d;
          bestIdx = b.idx;
        }
      }
    }
    return best <= maxM ? bestIdx : -1;
  });
}

/** For each sample, the nearest tagged street within `maxM` decides lit/unlit; otherwise unknown. */
export function lightShares(samples: { lat: number; lng: number }[], ways: LitWay[], maxM = 20): LightShares {
  if (samples.length === 0) return { lit: 0, unlit: 0, unknown: 1 };
  let lit = 0;
  let unlit = 0;
  for (const i of nearestWays(samples, ways, maxM)) {
    if (i < 0) continue;
    if (ways[i]!.lit) lit++;
    else unlit++;
  }
  const n = samples.length;
  return { lit: lit / n, unlit: unlit / n, unknown: (n - lit - unlit) / n };
}

export interface WalkShares {
  /** Footpaths, pedestrian streets, roads with a mapped sidewalk. */
  safe: number;
  /** Mapped without sidewalk, motorways, main roads with no sidewalk info, or private ways. */
  risky: number;
  unknown: number;
  /** Part of `risky` that is private property. */
  private?: number;
}

export interface WalkAnalysis {
  shares: WalkShares;
  /** Consecutive risky stretches, to draw in red. */
  hazards: LatLng[][];
}

/** Classifies each sample by the street it runs on (nearest way within 12 m). */
export function walkAnalysis(samples: { lat: number; lng: number }[], roads: Road[], maxM = 12): WalkAnalysis {
  if (samples.length === 0) return { shares: { safe: 0, risky: 0, unknown: 1 }, hazards: [] };
  const nearest = nearestWays(samples, roads, maxM);
  let safe = 0;
  let risky = 0;
  let priv = 0;
  const hazards: LatLng[][] = [];
  let current: LatLng[] | null = null;
  nearest.forEach((i, k) => {
    const w = i >= 0 ? (roads[i]!.walk ?? 'unknown') : 'unknown';
    const isRisky = w === 'none' || w === 'unknown-major' || w === 'private';
    if (w === 'private') priv++;
    if (w === 'path' || w === 'sidewalk') safe++;
    if (isRisky) {
      risky++;
      const pt: LatLng = [samples[k]!.lat, samples[k]!.lng];
      if (current) current.push(pt);
      else hazards.push((current = [pt]));
    } else {
      current = null;
    }
  });
  const n = samples.length;
  return { shares: { safe: safe / n, risky: risky / n, unknown: (n - safe - risky) / n, private: priv / n }, hazards };
}

// ── Road crossings ────────────────────────────────────────────────────────

/** Car roads where crossing without a zebra is dangerous. */
const BUSY = new Set(['primary', 'secondary', 'tertiary', 'trunk', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk_link']);
export const isBusyRoad = (r: Road) => (r.highway ? BUSY.has(r.highway) : r.kind === 'major');

function toXY(p: { lat: number; lng: number }, lat0: number): [number, number] {
  return [p.lng * M_PER_DEG * Math.cos((lat0 * Math.PI) / 180), p.lat * M_PER_DEG];
}

/** Signed side of point p relative to the directed line a→b (local metres). */
function side(p: [number, number], a: [number, number], b: [number, number]): number {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
}

function segIntersect(p1: [number, number], p2: [number, number], q1: [number, number], q2: [number, number]): boolean {
  const d1 = side(q1, p1, p2);
  const d2 = side(q2, p1, p2);
  const d3 = side(p1, q1, q2);
  const d4 = side(p2, q1, q2);
  return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0);
}

export interface CrossingAnalysis {
  /** Points where the route crosses a busy road with no marked crossing within 15 m. */
  unsafe: LatLng[];
  /** Busy-road crossings that do have a zebra / lights. */
  safe: number;
}

/**
 * Finds where the route goes from one side of a busy road to the other (not where it merely joins
 * and follows it) and checks for a mapped zebra/traffic light nearby.
 */
export function crossingAnalysis(coords: LatLng[], roads: Road[], crossings: Crossing[]): CrossingAnalysis {
  const busy = roads.filter(isBusyRoad);
  if (coords.length < 2 || busy.length === 0) return { unsafe: [], safe: 0 };
  const dense = samplePolyline(coords, 5);
  const lat0 = dense[0]!.lat;
  const xy = dense.map((p) => toXY(p, lat0));
  const found: { lat: number; lng: number }[] = [];

  for (const road of busy) {
    const rxy = road.coords.map(([la, ln]) => toXY({ lat: la, lng: ln }, lat0));
    for (let j = 1; j < rxy.length; j++) {
      const a = rxy[j - 1]!;
      const b = rxy[j]!;
      const minX = Math.min(a[0], b[0]) - 5, maxX = Math.max(a[0], b[0]) + 5;
      const minY = Math.min(a[1], b[1]) - 5, maxY = Math.max(a[1], b[1]) + 5;
      for (let i = 1; i < xy.length; i++) {
        const p = xy[i - 1]!;
        const q = xy[i]!;
        if (Math.max(p[0], q[0]) < minX || Math.min(p[0], q[0]) > maxX || Math.max(p[1], q[1]) < minY || Math.min(p[1], q[1]) > maxY) continue;
        if (!segIntersect(p, q, a, b)) continue;
        // Must be clearly on opposite sides 15 m before and after (not joining/following the road).
        const before = xy[Math.max(0, i - 4)]!;
        const after = xy[Math.min(xy.length - 1, i + 3)]!;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const sb = side(before, a, b) / len;
        const sa = side(after, a, b) / len;
        if (sb * sa < 0 && Math.abs(sb) > 4 && Math.abs(sa) > 4) found.push(dense[i]!);
      }
    }
  }

  // Dedupe (a crossing can hit several road segments / dual carriageways).
  const points: { lat: number; lng: number }[] = [];
  for (const f of found) if (!points.some((p) => haversine(p, f) < 25)) points.push(f);

  let safe = 0;
  const unsafe: LatLng[] = [];
  for (const p of points) {
    if (crossings.some((c) => c.marked && haversine(c, p) <= 15)) safe++;
    else unsafe.push([p.lat, p.lng]);
  }
  return { unsafe, safe };
}

/**
 * Small squares (GeoJSON MultiPolygon, [lng,lat]) around a route's problems, to ask the router
 * for a detour. Problems within `keepClearM` of the start are skipped (or no route is possible).
 */
export function avoidPolygonsFor(
  problems: LatLng[],
  start: { lat: number; lng: number },
  halfM = 15,
  keepClearM = 60,
  max = 40,
): number[][][][] {
  const out: number[][][][] = [];
  const kept: LatLng[] = [];
  for (const p of problems) {
    if (haversine(start, { lat: p[0], lng: p[1] }) < keepClearM) continue;
    if (kept.some((k) => haversine({ lat: k[0], lng: k[1] }, { lat: p[0], lng: p[1] }) < halfM * 1.5)) continue;
    kept.push(p);
    const dLat = halfM / M_PER_DEG;
    const dLng = halfM / (M_PER_DEG * Math.cos((p[0] * Math.PI) / 180));
    const [la, ln] = p;
    out.push([[[ln - dLng, la - dLat], [ln + dLng, la - dLat], [ln + dLng, la + dLat], [ln - dLng, la + dLat], [ln - dLng, la - dLat]]]);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Privacy: the route starts ~`distanceM` away from home in a fixed direction, so the exact
 * address never leaves the phone. `bearingDeg` is chosen once and stored.
 */
export function offsetPoint(p: { lat: number; lng: number }, distanceM: number, bearingDeg: number): { lat: number; lng: number } {
  const b = (bearingDeg * Math.PI) / 180;
  return {
    lat: p.lat + (distanceM * Math.cos(b)) / M_PER_DEG,
    lng: p.lng + (distanceM * Math.sin(b)) / (M_PER_DEG * Math.cos((p.lat * Math.PI) / 180)),
  };
}

export interface ScoredRoute {
  coords: LatLng[];
  distanceM: number;
  green: number;
  light: LightShares;
  walk: WalkShares;
  hazards: LatLng[][];
  crossings: CrossingAnalysis;
  score: number;
  /** Router seed, so the route can be re-requested with detours. */
  seed?: number;
}

/**
 * Day: green first. Night: lighting first, dark streets cost. Always: stretches without a sidewalk
 * cost a lot, so they sink to the bottom.
 */
export function scoreRoute(
  green: number,
  light: LightShares,
  night: boolean,
  walk: WalkShares = { safe: 0, risky: 0, unknown: 1 },
  unsafeCrossings = 0,
): number {
  const base = night
    ? light.lit * 0.6 + green * 0.2 + walk.safe * 0.2 - light.unlit * 0.6
    : green * 0.6 + walk.safe * 0.3 + light.lit * 0.1;
  // Streets with no sidewalk info also count against (prefer confirmed sidewalks/footpaths).
  return base - walk.risky * 1.5 - walk.unknown * 0.35 - unsafeCrossings * 0.2;
}

/** True when a route has something worth re-routing around. */
export function hasProblems(r: ScoredRoute): boolean {
  return r.walk.risky >= 0.02 || r.crossings.unsafe.length > 0;
}

/** Points to avoid when re-requesting this route. */
export function problemPoints(r: ScoredRoute): LatLng[] {
  return [...r.hazards.flat(), ...r.crossings.unsafe];
}

export function evaluateRoutes(
  routes: { coords: LatLng[]; distanceM: number; seed?: number }[],
  areas: MapAreas,
  night: boolean,
): ScoredRoute[] {
  return routes
    .map((r) => {
      const samples = samplePolyline(r.coords, 25);
      const green = greenShare(samples, areas.green);
      const light = lightShares(samples, areas.lit ?? []);
      const { shares: walk, hazards } = walkAnalysis(samples, areas.roads ?? []);
      const crossings = crossingAnalysis(r.coords, areas.roads ?? [], areas.crossings ?? []);
      return { ...r, green, light, walk, hazards, crossings, score: scoreRoute(green, light, night, walk, crossings.unsafe.length) };
    })
    .sort((a, b) => b.score - a.score);
}

/** Drops near-duplicate routes (same length ±1% and same midpoint ±30 m). */
export function dedupeRoutes<T extends { coords: LatLng[]; distanceM: number }>(routes: T[]): T[] {
  const out: T[] = [];
  for (const r of routes) {
    const mid = r.coords[Math.floor(r.coords.length / 2)]!;
    const dup = out.some((o) => {
      const om = o.coords[Math.floor(o.coords.length / 2)]!;
      return Math.abs(o.distanceM - r.distanceM) <= r.distanceM * 0.01 && haversine({ lat: mid[0], lng: mid[1] }, { lat: om[0], lng: om[1] }) < 30;
    });
    if (!dup) out.push(r);
  }
  return out;
}

/** Warnings about sidewalks, private property and crossings. */
export function safetyWarnings(r: Pick<ScoredRoute, 'walk' | 'crossings'>): string[] {
  const w: string[] = [];
  const priv = r.walk.private ?? 0;
  const road = r.walk.risky - priv;
  if (road >= 0.02) w.push(`⚠️ ${Math.max(1, Math.round(road * 100))}% em estrada sem passeio`);
  if (priv > 0) w.push('⚠️ Passa por propriedade privada');
  const n = r.crossings.unsafe.length;
  if (n > 0) w.push(`⚠️ ${n} ${n === 1 ? 'travessia' : 'travessias'} sem passadeira`);
  return w;
}

/** Warning text when a night route has too little confirmed lighting. */
export function nightWarning(light: LightShares): string | null {
  if (light.unlit >= 0.15) return `⚠️ ${Math.round(light.unlit * 100)}% em ruas sem iluminação`;
  if (light.lit < 0.6) return `⚠️ Só ${Math.round(light.lit * 100)}% com iluminação confirmada`;
  return null;
}
