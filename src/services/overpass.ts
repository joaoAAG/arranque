import { bboxAround, bboxOf, overpassQuery, parseOverpass, type MapAreas } from '../domain/osmAreas';

// Public Overpass servers (the small queries try them in order; the big one races them).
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
  return raceQuery(overpassQuery(bboxAround(center, radiusM), { allStreets: true, timeoutSec: 60 }), signal, 60_000);
}

/** Asks every server at once and keeps the first good answer (aborting the others). */
async function raceQuery(query: string, signal: AbortSignal | undefined, timeoutMs: number): Promise<MapAreas> {
  const body = new URLSearchParams({ data: query }).toString();
  const ctrls = ENDPOINTS.map(() => new AbortController());
  const abortAll = () => ctrls.forEach((c) => c.abort());
  const timer = setTimeout(abortAll, timeoutMs);
  signal?.addEventListener('abort', abortAll);
  try {
    return await Promise.any(
      ENDPOINTS.map(async (url, i) => {
        const res = await fetch(url, {
          method: 'POST',
          body,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          signal: ctrls[i]!.signal,
        });
        if (!res.ok) throw new Error(`Overpass ${res.status}`);
        const json = await res.json();
        if (json.remark && /timed out|runtime error/i.test(json.remark)) throw new Error('Overpass timeout');
        return parseOverpass(json);
      }),
    );
  } catch {
    throw new Error(signal?.aborted ? 'AbortError' : 'Overpass unavailable');
  } finally {
    clearTimeout(timer);
    abortAll();
    signal?.removeEventListener('abort', abortAll);
  }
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
