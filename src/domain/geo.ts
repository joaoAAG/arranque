/** GPS maths and noise filtering. Pure functions — no browser APIs. */

export interface GeoPoint {
  t: number;
  lat: number;
  lng: number;
  /** Horizontal accuracy in metres (smaller is better). */
  acc: number;
  alt?: number;
  /** Continuous tracking segment; distance is never bridged across segments (e.g. a pause). */
  seg?: number;
}

export const MAX_ACCURACY_M = 25;
/** ~29 km/h: anything faster on foot is a GPS jump. */
export const MAX_SPEED_MS = 8;
/** Movements smaller than this are treated as jitter while standing still. */
export const MIN_STEP_M = 3;
/** Time without fixes considered a gap (screen locked, tunnel…). */
export const GAP_SEC = 30;

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface TrackAccumulator {
  last?: GeoPoint;
  distanceM: number;
  /** Seconds without fixes inside a segment. */
  gapSec: number;
  points: number;
}

export const emptyTrack = (): TrackAccumulator => ({ distanceM: 0, gapSec: 0, points: 0 });

export type PointVerdict = 'anchor' | 'accepted' | 'inaccurate' | 'jitter' | 'jump' | 'stale';

/**
 * Feeds one fix into the accumulator. Returns the new accumulator and what happened to the point;
 * only 'anchor' and 'accepted' points should be stored.
 */
export function addPoint(acc: TrackAccumulator, p: GeoPoint): { acc: TrackAccumulator; verdict: PointVerdict } {
  if (p.acc > MAX_ACCURACY_M) return { acc, verdict: 'inaccurate' };
  const last = acc.last;
  if (!last || (p.seg ?? 0) !== (last.seg ?? 0)) {
    return { acc: { ...acc, last: p, points: acc.points + 1 }, verdict: 'anchor' };
  }
  const dt = (p.t - last.t) / 1000;
  if (dt <= 0) return { acc, verdict: 'stale' };
  const d = haversine(last, p);
  if (d / dt > MAX_SPEED_MS) return { acc, verdict: 'jump' };
  if (d < MIN_STEP_M) return { acc, verdict: 'jitter' };
  return {
    acc: {
      last: p,
      distanceM: acc.distanceM + d,
      gapSec: acc.gapSec + (dt > GAP_SEC ? dt : 0),
      points: acc.points + 1,
    },
    verdict: 'accepted',
  };
}

export function trackFromPoints(points: GeoPoint[]): TrackAccumulator {
  return [...points].sort((a, b) => a.t - b.t).reduce((acc, p) => addPoint(acc, p).acc, emptyTrack());
}

/** Rolling pace (s/km) over the last `windowSec` of stored points; null if too little movement. */
export function rollingPace(points: GeoPoint[], now: number, windowSec = 30): number | null {
  const recent = points.filter((p) => now - p.t <= windowSec * 1000);
  if (recent.length < 2) return null;
  let d = 0;
  for (let i = 1; i < recent.length; i++) {
    if ((recent[i]!.seg ?? 0) === (recent[i - 1]!.seg ?? 0)) d += haversine(recent[i - 1]!, recent[i]!);
  }
  const dt = (recent.at(-1)!.t - recent[0]!.t) / 1000;
  if (d < 20 || dt < 10) return null;
  return dt / (d / 1000);
}

export function averagePace(distanceM: number, sec: number): number | undefined {
  return distanceM >= 50 ? sec / (distanceM / 1000) : undefined;
}

/** "7:30" (min:sec per km); "–:––" when unknown or absurd. */
export function formatPace(secPerKm: number | null | undefined): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm > 40 * 60) return '–:––';
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "850 m" below 1 km, "2,35 km" above. */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
}

export function speakPace(secPerKm: number): string {
  const s = Math.round(secPerKm);
  const min = Math.floor(s / 60);
  const sec = s % 60;
  const minTxt = min === 1 ? '1 minuto' : `${min} minutos`;
  return sec === 0 ? `${minTxt} por quilómetro` : `${minTxt} e ${sec} segundos por quilómetro`;
}

export type GpsQuality = 'good' | 'partial' | 'none';

export function gpsQuality(track: TrackAccumulator, activeSec: number): GpsQuality {
  if (track.points < 2 || track.distanceM < 50) return 'none';
  return track.gapSec > Math.max(60, activeSec * 0.1) ? 'partial' : 'good';
}
