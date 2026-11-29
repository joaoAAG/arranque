import type { LatLng } from '../domain/osmAreas';

// api.openrouteservice.org was retired on 2026-11-24 in favour of api.heigit.org.
const URL = 'https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson';

export type OrsErrorCode = 'invalid-key' | 'quota' | 'no-route' | 'network' | 'gone';
export class OrsError extends Error {
  constructor(public code: OrsErrorCode, message?: string) {
    super(message ?? code);
  }
}

export interface OrsRoute {
  coords: LatLng[];
  distanceM: number;
  seed: number;
}

async function request(key: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(URL, {
      method: 'POST',
      headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new OrsError('network');
  }
}

/**
 * Loop on foot starting and ending at `start`, of roughly `lengthM`, preferring green and quiet ways.
 * Falls back to a plain round trip if the server rejects the weightings.
 */
export async function roundTrip(
  key: string,
  start: { lat: number; lng: number },
  lengthM: number,
  seed: number,
  signal?: AbortSignal,
  /** GeoJSON MultiPolygon coordinates ([lng,lat]) the route must avoid. */
  avoid?: number[][][][],
): Promise<OrsRoute> {
  const base = {
    coordinates: [[start.lng, start.lat]],
    instructions: false,
    elevation: false,
  };
  const roundTripOpts = { length: Math.round(lengthM), points: 5, seed };
  const avoidOpt = avoid?.length ? { avoid_polygons: { type: 'MultiPolygon', coordinates: avoid } } : {};
  let res = await request(
    key,
    { ...base, options: { round_trip: roundTripOpts, profile_params: { weightings: { green: 1, quiet: 1 } }, ...avoidOpt } },
    signal,
  );
  if (res.status === 400) {
    res = await request(key, { ...base, options: { round_trip: roundTripOpts, ...avoidOpt } }, signal);
  }
  if (res.status === 401 || res.status === 403) throw new OrsError('invalid-key');
  if (res.status === 429) throw new OrsError('quota');
  if (res.status === 404 || res.status === 410) throw new OrsError('gone');
  if (!res.ok) throw new OrsError('no-route', `ORS ${res.status}`);

  const json = (await res.json()) as {
    features?: { geometry: { coordinates: [number, number][] }; properties?: { summary?: { distance?: number } } }[];
  };
  const f = json.features?.[0];
  if (!f) throw new OrsError('no-route');
  return {
    coords: f.geometry.coordinates.map(([lng, lat]) => [lat, lng] as LatLng),
    distanceM: f.properties?.summary?.distance ?? 0,
    seed,
  };
}

export function orsErrorMessage(code: OrsErrorCode): string {
  switch (code) {
    case 'invalid-key':
      return 'A chave do OpenRouteService não é válida. Confirma-a nas Definições.';
    case 'quota':
      return 'Limite diário do OpenRouteService atingido. Tenta amanhã.';
    case 'no-route':
      return 'Não consegui criar um percurso a partir daqui. Tenta outra distância.';
    case 'network':
      return 'Não consegui contactar o serviço de percursos. Confirma a ligação à internet.';
    case 'gone':
      return 'O serviço de percursos mudou de endereço. É preciso atualizar a app.';
  }
}
