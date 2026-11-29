/** Route-planning helpers: sampling, lighting share, privacy offset and ranking. Pure. */
import type { LatLng, LitWay, MapAreas } from './osmAreas';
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

/** For each sample, the nearest tagged street within `maxM` decides lit/unlit; otherwise unknown. */
export function lightShares(samples: { lat: number; lng: number }[], ways: LitWay[], maxM = 20): LightShares {
  if (samples.length === 0) return { lit: 0, unlit: 0, unknown: 1 };
  const pad = maxM / M_PER_DEG;
  const boxed = ways.map((w) => {
    let s = Infinity, n = -Infinity, we = Infinity, e = -Infinity;
    for (const [la, ln] of w.coords) {
      s = Math.min(s, la); n = Math.max(n, la); we = Math.min(we, ln); e = Math.max(e, ln);
    }
    return { w, s: s - pad, n: n + pad, we: we - pad * 1.4, e: e + pad * 1.4 };
  });
  let lit = 0;
  let unlit = 0;
  for (const p of samples) {
    let best = Infinity;
    let bestLit = false;
    for (const b of boxed) {
      if (p.lat < b.s || p.lat > b.n || p.lng < b.we || p.lng > b.e) continue;
      const c = b.w.coords;
      for (let i = 1; i < c.length; i++) {
        const d = distToSegment(p, c[i - 1]!, c[i]!);
        if (d < best) {
          best = d;
          bestLit = b.w.lit;
        }
      }
    }
    if (best <= maxM) bestLit ? lit++ : unlit++;
  }
  const n = samples.length;
  return { lit: lit / n, unlit: unlit / n, unknown: (n - lit - unlit) / n };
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
  score: number;
}

/** Scores a route: by day green matters most; at night lighting dominates and dark streets cost. */
export function scoreRoute(green: number, light: LightShares, night: boolean): number {
  return night ? light.lit * 0.7 + green * 0.3 - light.unlit * 0.6 : green * 0.8 + light.lit * 0.2;
}

export function evaluateRoutes(routes: { coords: LatLng[]; distanceM: number }[], areas: MapAreas, night: boolean): ScoredRoute[] {
  return routes
    .map((r) => {
      const samples = samplePolyline(r.coords, 25);
      const green = greenShare(samples, areas.green);
      const light = lightShares(samples, areas.lit ?? []);
      return { ...r, green, light, score: scoreRoute(green, light, night) };
    })
    .sort((a, b) => b.score - a.score);
}

/** Warning text when a night route has too little confirmed lighting. */
export function nightWarning(light: LightShares): string | null {
  if (light.unlit >= 0.15) return `⚠️ ${Math.round(light.unlit * 100)}% em ruas sem iluminação`;
  if (light.lit < 0.6) return `⚠️ Só ${Math.round(light.lit * 100)}% com iluminação confirmada`;
  return null;
}
