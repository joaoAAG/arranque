/**
 * Local loop planner on the OSM street network around home.
 * Costs encode the rules: no private ways, prefer footpaths and confirmed sidewalks,
 * cross busy roads only at zebras/lights, green by day, lit at night. Pure and synchronous.
 */
import { haversine } from './geo';
import type { LatLng, MapAreas, Road } from './osmAreas';
import { pointInRing } from './osmAreas';

export interface GraphEdge {
  to: number;
  len: number;
  cost: number;
  /** Edge belongs to a busy car road (tertiary+). */
  busy: boolean;
  /** Pedestrian-only way (footway, path…). */
  ped: boolean;
  key: string;
}

export interface WalkGraph {
  nodes: Map<number, { lat: number; lng: number; adj: GraphEdge[] }>;
  busyNodes: Set<number>;
  roadNodes: Set<number>;
  markedNodes: Set<number>;
  /** Nodes of the largest connected network (isolated bits like condo paths are ignored). */
  main: Set<number>;
}

const BUSY = new Set(['primary', 'secondary', 'tertiary', 'trunk', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk_link']);

/** Penalties (metres-equivalent) for stepping onto a road node from a footpath. */
export const BUSY_CROSSING_PENALTY = 1000;
export const STREET_CROSSING_PENALTY = 25;

/**
 * 'balanced': streets without sidewalk info cost only a little more, so loops follow the natural
 * streets. 'strict': confirmed sidewalks/footpaths only, even with detours.
 */
export type Strictness = 'balanced' | 'strict';

/** Multiplier on length for walking along a way; Infinity = forbidden. */
export function edgeFactor(r: Road, night: boolean, inGreen: boolean, strictness: Strictness = 'strict'): number {
  const strict = strictness === 'strict';
  const hw = r.highway ?? '';
  let f: number;
  switch (r.walk) {
    case 'private':
      return Infinity;
    case 'none':
      if (r.kind === 'major' || BUSY.has(hw)) return Infinity;
      f = 4;
      break;
    case 'path':
      f = hw === 'steps' ? 1.6 : 1;
      break;
    case 'sidewalk':
      f = 1.05;
      break;
    case 'unknown-major':
      f = strict ? 8 : 4;
      break;
    default:
      f = hw === 'tertiary' || hw === 'tertiary_link' ? (strict ? 4 : 2) : strict ? 2.2 : 1.25;
  }
  if (night) {
    const isPath = r.walk === 'path';
    if (r.lit === false) f *= isPath ? 3 : 2.5;
    else if (r.lit === undefined) f *= isPath ? 1.6 : 1.4;
  } else if (inGreen) {
    f *= 0.75;
  }
  return f;
}

/** Builds the graph from cached OSM data (roads must carry node ids). */
export function buildWalkGraph(areas: MapAreas, night: boolean, strictness: Strictness = 'strict'): WalkGraph {
  const nodes: WalkGraph['nodes'] = new Map();
  const busyNodes = new Set<number>();
  const roadNodes = new Set<number>();
  const markedNodes = new Set<number>((areas.crossings ?? []).filter((c) => c.marked && c.id !== undefined).map((c) => c.id!));

  // Green test per way (centroid in a park), with bbox prefilter.
  const greens = areas.green.map((r) => {
    let s = Infinity, n = -Infinity, w = Infinity, e = -Infinity;
    for (const [la, ln] of r) {
      s = Math.min(s, la); n = Math.max(n, la); w = Math.min(w, ln); e = Math.max(e, ln);
    }
    return { r, s, n, w, e };
  });
  const isGreen = (lat: number, lng: number) =>
    greens.some((g) => lat >= g.s && lat <= g.n && lng >= g.w && lng <= g.e && pointInRing(lat, lng, g.r));

  for (const road of areas.roads ?? []) {
    if (!road.nodes || road.nodes.length < 2) continue;
    const hw = road.highway ?? '';
    const busy = BUSY.has(hw) || road.kind === 'major';
    const ped = road.walk === 'path';
    if (!ped) road.nodes.forEach((id) => roadNodes.add(id));
    if (busy) road.nodes.forEach((id) => busyNodes.add(id));
    const mid = road.coords[Math.floor(road.coords.length / 2)]!;
    const factor = edgeFactor(road, night, !night && isGreen(mid[0], mid[1]), strictness);
    road.nodes.forEach((id, i) => {
      if (!nodes.has(id)) nodes.set(id, { lat: road.coords[i]![0], lng: road.coords[i]![1], adj: [] });
    });
    if (!Number.isFinite(factor)) continue;
    for (let i = 1; i < road.nodes.length; i++) {
      const a = road.nodes[i - 1]!;
      const b = road.nodes[i]!;
      if (a === b) continue;
      const len = haversine(nodes.get(a)!, nodes.get(b)!);
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      nodes.get(a)!.adj.push({ to: b, len, cost: len * factor, busy, ped, key });
      nodes.get(b)!.adj.push({ to: a, len, cost: len * factor, busy, ped, key });
    }
  }
  return { nodes, busyNodes, roadNodes, markedNodes, main: largestComponent(nodes) };
}

function largestComponent(nodes: WalkGraph['nodes']): Set<number> {
  const seen = new Set<number>();
  let best: number[] = [];
  for (const [start, n] of nodes) {
    if (seen.has(start) || n.adj.length === 0) continue;
    const comp: number[] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const u = stack.pop()!;
      comp.push(u);
      for (const e of nodes.get(u)!.adj) {
        if (!seen.has(e.to)) {
          seen.add(e.to);
          stack.push(e.to);
        }
      }
    }
    if (comp.length > best.length) best = comp;
  }
  return new Set(best);
}

/** Nearest node on the main connected network. */
export function nearestNode(g: WalkGraph, p: { lat: number; lng: number }, maxM = 400): number | null {
  let best: number | null = null;
  let bestD = maxM;
  for (const [id, n] of g.nodes) {
    if (n.adj.length === 0 || !g.main.has(id)) continue;
    const d = haversine(n, p);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

class MinHeap {
  private a: [number, number][] = [];
  get size() {
    return this.a.length;
  }
  push(v: [number, number]) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]![0] <= a[i]![0]) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): [number, number] {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]![0] < a[m]![0]) m = l;
        if (r < a.length && a[r]![0] < a[m]![0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

/**
 * A* shortest path by cost. `reuse` multiplies the cost of already-used edges (to avoid
 * out-and-back loops). Returns node ids or null.
 */
export function shortestPath(g: WalkGraph, from: number, to: number, reuse: Map<string, number> = new Map()): number[] | null {
  const target = g.nodes.get(to);
  if (!target) return null;
  const dist = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const heap = new MinHeap();
  const h = (id: number) => haversine(g.nodes.get(id)!, target) * 0.75; // admissible (min factor 0.75)
  heap.push([h(from), from]);
  const done = new Set<number>();
  while (heap.size) {
    const [, u] = heap.pop();
    if (u === to) break;
    if (done.has(u)) continue;
    done.add(u);
    const du = dist.get(u)!;
    for (const e of g.nodes.get(u)!.adj) {
      let c = e.cost * (reuse.get(e.key) ?? 1);
      // Stepping onto a road node from a footpath = crossing that road (unless zebra/lights).
      if (e.ped && g.roadNodes.has(e.to) && !g.markedNodes.has(e.to)) {
        c += g.busyNodes.has(e.to) ? BUSY_CROSSING_PENALTY : STREET_CROSSING_PENALTY;
      } else if (!e.busy && g.busyNodes.has(e.to) && !g.markedNodes.has(e.to)) {
        c += BUSY_CROSSING_PENALTY;
      }
      const nd = du + c;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, u);
        heap.push([nd + h(e.to), e.to]);
      }
    }
  }
  if (!dist.has(to)) return null;
  const path = [to];
  while (path[path.length - 1] !== from) {
    const p = prev.get(path[path.length - 1]!);
    if (p === undefined) return null;
    path.push(p);
  }
  return path.reverse();
}

function pathLength(g: WalkGraph, ids: number[]): number {
  let m = 0;
  for (let i = 1; i < ids.length; i++) m += haversine(g.nodes.get(ids[i - 1]!)!, g.nodes.get(ids[i]!)!);
  return m;
}

const toPoint = (p: { lat: number; lng: number }, distM: number, bearingDeg: number) => {
  const b = (bearingDeg * Math.PI) / 180;
  return {
    lat: p.lat + (distM * Math.cos(b)) / 111_195,
    lng: p.lng + (distM * Math.sin(b)) / (111_195 * Math.cos((p.lat * Math.PI) / 180)),
  };
};

/** Typical detour of real streets vs straight lines. */
const DETOUR = 1.35;

/**
 * One loop: start → P1 → P2 → start, triangle pointing towards `bearingDeg`. The radius is tuned
 * (up to 3 tries) so the length lands within ~12% of the target.
 */
export function planLoop(g: WalkGraph, start: number, targetM: number, bearingDeg: number): { coords: LatLng[]; distanceM: number } | null {
  const s = g.nodes.get(start)!;
  let radius = targetM / (3 * DETOUR);
  let best: { ids: number[]; len: number } | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const p1 = nearestNode(g, toPoint(s, radius, bearingDeg - 30), Math.max(150, radius * 0.4));
    const p2 = nearestNode(g, toPoint(s, radius, bearingDeg + 30), Math.max(150, radius * 0.4));
    if (p1 === null || p2 === null || p1 === p2 || p1 === start || p2 === start) {
      radius *= 0.8;
      continue;
    }
    const reuse = new Map<string, number>();
    const legs: number[][] = [];
    for (const [a, b] of [[start, p1], [p1, p2], [p2, start]] as const) {
      const leg = shortestPath(g, a, b, reuse);
      if (!leg) break;
      legs.push(leg);
      // Discourage retracing the same street (×2), except near home where it's natural.
      for (let i = 1; i < leg.length; i++) {
        const a = g.nodes.get(leg[i - 1]!)!;
        if (haversine(a, s) < 250) continue;
        const k = leg[i - 1]! < leg[i]! ? `${leg[i - 1]}-${leg[i]}` : `${leg[i]}-${leg[i - 1]}`;
        reuse.set(k, 2);
      }
    }
    if (legs.length < 3) {
      radius *= 0.8;
      continue;
    }
    const ids = [...legs[0]!, ...legs[1]!.slice(1), ...legs[2]!.slice(1)];
    const len = pathLength(g, ids);
    if (!best || Math.abs(len - targetM) < Math.abs(best.len - targetM)) best = { ids, len };
    if (Math.abs(len - targetM) / targetM <= 0.12) break;
    radius *= targetM / len;
  }
  if (!best) return null;
  return { coords: best.ids.map((id) => [g.nodes.get(id)!.lat, g.nodes.get(id)!.lng] as LatLng), distanceM: best.len };
}

/** Several loops in different directions (rotated by `offsetDeg` for "outros percursos"). */
export function planLoops(
  g: WalkGraph,
  home: { lat: number; lng: number },
  targetM: number,
  count = 6,
  offsetDeg = 0,
): { coords: LatLng[]; distanceM: number; seed: number }[] {
  const start = nearestNode(g, home);
  if (start === null) return [];
  const out: { coords: LatLng[]; distanceM: number; seed: number }[] = [];
  for (let i = 0; i < count; i++) {
    const bearing = (offsetDeg + (360 / count) * i) % 360;
    const loop = planLoop(g, start, targetM, bearing);
    if (loop) out.push({ ...loop, seed: Math.round(bearing) });
  }
  return out;
}
