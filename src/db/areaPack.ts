import type { ArranqueDB } from './db';
import type { AreaPack } from './schema';
import { haversine } from '../domain/geo';
import type { LatLng } from '../domain/osmAreas';
import { fetchNeighbourhood } from '../services/overpass';

export const PACK_RADIUS_M = 2000;
/** v2: streets carry node ids + lighting (needed by the local planner). */
export const PACK_VERSION = 2;
const MAX_AGE_MS = 30 * 24 * 3600_000;

/** Is the cached pack usable for this home (same place, not too old)? */
export function packIsFresh(pack: AreaPack | undefined, home: { lat: number; lng: number }, now = Date.now()): pack is AreaPack {
  return !!pack && pack.version === PACK_VERSION && now - pack.fetchedAt < MAX_AGE_MS && haversine(pack, home) < 100;
}

/** True if every point of every route is inside the pack (with a 100 m margin). */
export function packCovers(pack: AreaPack, routes: LatLng[][]): boolean {
  const limit = pack.radiusM - 100;
  return routes.every((r) => r.every(([lat, lng]) => haversine(pack, { lat, lng }) <= limit));
}

/** Returns the cached neighbourhood data, downloading it once (or when stale / forced). */
export async function ensureHomePack(
  db: ArranqueDB,
  home: { lat: number; lng: number },
  opts: { force?: boolean; signal?: AbortSignal } = {},
): Promise<AreaPack> {
  const cached = await db.areaPacks.get('home');
  if (!opts.force && packIsFresh(cached, home)) return cached;
  const areas = await fetchNeighbourhood(home, PACK_RADIUS_M, opts.signal);
  const pack: AreaPack = { id: 'home', version: PACK_VERSION, lat: home.lat, lng: home.lng, radiusM: PACK_RADIUS_M, fetchedAt: Date.now(), areas };
  await db.areaPacks.put(pack);
  return pack;
}
