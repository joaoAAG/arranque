import { bboxOf, overpassQuery, parseOverpass, type MapAreas } from '../domain/osmAreas';

const ENDPOINT = 'https://overpass-api.de/api/interpreter';

/** Fetches parks/woods/grass and water around the given points from the public Overpass API. */
export async function fetchMapAreas(
  points: { lat: number; lng: number }[],
  signal?: AbortSignal,
  opts: { lit?: boolean; roads?: boolean } = {},
): Promise<MapAreas> {
  const body = new URLSearchParams({ data: overpassQuery(bboxOf(points, 300), opts) });
  const res = await fetch(ENDPOINT, { method: 'POST', body, signal });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  return parseOverpass(await res.json());
}
