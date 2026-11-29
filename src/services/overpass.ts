import { bboxAround, bboxOf, overpassQuery, parseOverpass, type MapAreas } from '../domain/osmAreas';

// Public Overpass servers, tried in order (each with its own timeout).
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const TIMEOUT_MS = 25_000;

/** Fetches parks/woods/grass and water around the given points from the public Overpass API. */
export async function fetchMapAreas(
  points: { lat: number; lng: number }[],
  signal?: AbortSignal,
  opts: { lit?: boolean; roads?: boolean; near?: import('../domain/osmAreas').LatLng[][] } = {},
): Promise<MapAreas> {
  return runQuery(overpassQuery(bboxOf(points, 300), opts), signal, TIMEOUT_MS);
}

/** Everything around home in one go (streets, sidewalks, access, crossings, greens, lighting). */
export async function fetchNeighbourhood(
  center: { lat: number; lng: number },
  radiusM: number,
  signal?: AbortSignal,
): Promise<MapAreas> {
  return runQuery(overpassQuery(bboxAround(center, radiusM), { allStreets: true, timeoutSec: 90 }), signal, 100_000);
}

async function runQuery(query: string, signal: AbortSignal | undefined, timeoutMs: number): Promise<MapAreas> {
  const body = new URLSearchParams({ data: query });
  let lastError: unknown;
  for (const url of ENDPOINTS) {
    if (signal?.aborted) break;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort);
    try {
      const res = await fetch(url, { method: 'POST', body, signal: ctrl.signal });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      return parseOverpass(await res.json());
    } catch (e) {
      lastError = e;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }
  throw lastError ?? new Error('Overpass unavailable');
}
