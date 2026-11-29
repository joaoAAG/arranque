import type { ArranqueDB } from './db';
import type { RunAreas } from './schema';
import { greenShare } from '../domain/osmAreas';
import { fetchMapAreas } from '../services/overpass';
import type { GeoPoint } from '../domain/geo';

/** Cached areas for a run; fetched from Overpass the first time (needs internet). */
export async function getRunAreas(db: ArranqueDB, workoutId: string, points: GeoPoint[], signal?: AbortSignal): Promise<RunAreas> {
  const cached = await db.runAreas.get(workoutId);
  // Rows cached before the self-drawn basemap have no roads: refetch once.
  if (cached?.areas.roads) return cached;
  const areas = await fetchMapAreas(points, signal, { roads: true });
  const row: RunAreas = { workoutId, fetchedAt: Date.now(), areas, greenShare: greenShare(points, areas.green) };
  await db.runAreas.put(row);
  return row;
}
