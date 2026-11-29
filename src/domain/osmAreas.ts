/** Green/water areas from OpenStreetMap (Overpass JSON) and simple geometry helpers. Pure. */

export type LatLng = [number, number];
export type Ring = LatLng[];

export interface MapAreas {
  green: Ring[];
  water: Ring[];
  /** Streets with an explicit OSM `lit` tag (only fetched for route planning). */
  lit?: LitWay[];
  /** Street network for the self-drawn clean basemap (run detail). */
  roads?: Road[];
}

export type RoadKind = 'major' | 'minor' | 'path';
export interface Road {
  kind: RoadKind;
  coords: LatLng[];
}

const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link']);
const PATHS = new Set(['footway', 'path', 'cycleway', 'track', 'steps', 'bridleway']);
const ROAD_RE = '^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|residential|unclassified|living_street|pedestrian|service|footway|path|cycleway|track|steps)$';

export function roadKind(highway: string): RoadKind {
  if (MAJOR.has(highway)) return 'major';
  if (PATHS.has(highway)) return 'path';
  return 'minor';
}

export interface LitWay {
  lit: boolean;
  coords: LatLng[];
}

export interface BBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** Bounding box of points, padded by `padM` metres. */
export function bboxOf(points: { lat: number; lng: number }[], padM = 300): BBox {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const p of points) {
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
    west = Math.min(west, p.lng);
    east = Math.max(east, p.lng);
  }
  const dLat = padM / 111_195;
  const dLng = padM / (111_195 * Math.cos(((south + north) / 2) * (Math.PI / 180)));
  return { south: south - dLat, west: west - dLng, north: north + dLat, east: east + dLng };
}

const GREEN_FILTERS = [
  'leisure~"^(park|garden|nature_reserve|recreation_ground)$"',
  'landuse~"^(forest|grass|meadow|recreation_ground|village_green)$"',
  'natural~"^(wood|scrub|grassland|heath)$"',
];
const WATER_FILTERS = ['natural=water', 'waterway=riverbank'];

export function overpassQuery(b: BBox, opts: { lit?: boolean; roads?: boolean } = {}): string {
  const box = `(${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)})`;
  const parts = [...GREEN_FILTERS, ...WATER_FILTERS].flatMap((f) => [`way[${f}]${box};`, `relation[${f}]${box};`]);
  if (opts.lit) parts.push(`way[highway][lit]${box};`);
  if (opts.roads) parts.push(`way[highway~"${ROAD_RE}"]${box};`);
  return `[out:json][timeout:25];(${parts.join('')});out geom;`;
}

/** OSM lit values: yes, 24/7, automatic, sunset-sunrise, limited, interval… → lit; no/disused → unlit. */
export function isLitValue(v: string): boolean {
  return !['no', 'disused', 'unknown'].includes(v.trim().toLowerCase());
}

interface OverpassElement {
  type: 'way' | 'relation' | 'node';
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
}

function isWater(tags: Record<string, string> = {}): boolean {
  return tags.natural === 'water' || tags.waterway === 'riverbank';
}

const toRing = (g: { lat: number; lon: number }[]): Ring => g.map((p) => [p.lat, p.lon]);

/** Converts Overpass `out geom` JSON into rings. Multipolygon relations: outer rings only. */
export function parseOverpass(json: { elements?: OverpassElement[] }): MapAreas {
  const areas: MapAreas = { green: [], water: [], lit: [], roads: [] };
  for (const el of json.elements ?? []) {
    if (el.type === 'way' && el.tags?.highway) {
      if (el.geometry && el.geometry.length >= 2) {
        const coords = toRing(el.geometry);
        if (el.tags.lit) areas.lit!.push({ lit: isLitValue(el.tags.lit), coords });
        areas.roads!.push({ kind: roadKind(el.tags.highway), coords });
      }
      continue;
    }
    const rings: Ring[] = [];
    if (el.type === 'way' && el.geometry && el.geometry.length >= 3) rings.push(toRing(el.geometry));
    if (el.type === 'relation') {
      for (const m of el.members ?? []) {
        if (m.type === 'way' && m.role === 'outer' && m.geometry && m.geometry.length >= 3) rings.push(toRing(m.geometry));
      }
    }
    (isWater(el.tags) ? areas.water : areas.green).push(...rings);
  }
  return areas;
}

/** Ray casting point-in-polygon (fine at city scale). */
export function pointInRing(lat: number, lng: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i]!;
    const [yj, xj] = ring[j]!;
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Share (0..1) of route points that fall inside any green area. */
export function greenShare(points: { lat: number; lng: number }[], green: Ring[]): number {
  if (points.length === 0 || green.length === 0) return 0;
  // Cheap prefilter by ring bbox.
  const boxes = green.map((r) => {
    let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
    for (const [la, ln] of r) {
      s = Math.min(s, la); n = Math.max(n, la); w = Math.min(w, ln); e = Math.max(e, ln);
    }
    return { s, w, n, e, r };
  });
  let hits = 0;
  for (const p of points) {
    if (boxes.some((b) => p.lat >= b.s && p.lat <= b.n && p.lng >= b.w && p.lng <= b.e && pointInRing(p.lat, p.lng, b.r))) hits++;
  }
  return hits / points.length;
}
