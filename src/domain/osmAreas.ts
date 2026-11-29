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
  /** Mapped pedestrian crossings / traffic lights near the routes. */
  crossings?: Crossing[];
}

export interface Crossing {
  id?: number;
  lat: number;
  lng: number;
  /** Zebra, marked or signal-controlled. */
  marked: boolean;
}

export type RoadKind = 'major' | 'minor' | 'path';
/** Is it safe to walk/run along this way? */
export type WalkClass = 'path' | 'sidewalk' | 'none' | 'private' | 'unknown-major' | 'unknown';
export interface Road {
  kind: RoadKind;
  coords: LatLng[];
  walk?: WalkClass;
  /** Raw OSM highway value (for crossing checks). */
  highway?: string;
  /** OSM node ids, aligned with `coords` (for the local walking graph). */
  nodes?: number[];
  /** lit=yes → true, lit=no → false, untagged → undefined. */
  lit?: boolean;
}

const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link']);
const PATHS = new Set(['footway', 'path', 'cycleway', 'track', 'steps', 'bridleway']);
const ROAD_RE = '^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|residential|unclassified|living_street|pedestrian|service|footway|path|cycleway|track|steps)$';

const WALK_YES = new Set(['yes', 'both', 'left', 'right', 'separate']);
const WALK_NO = new Set(['no', 'none']);
const PEDESTRIAN = new Set(['footway', 'path', 'pedestrian', 'living_street', 'steps', 'track', 'cycleway', 'bridleway', 'corridor']);
const NO_WALK = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link']);

/** Classifies a way for pedestrians from its OSM tags (highway, sidewalk*, foot). */
const PRIVATE = new Set(['private', 'no', 'customers', 'permit', 'delivery', 'agricultural', 'forestry']);
const FOOT_OK = new Set(['yes', 'designated', 'permissive']);

export function walkClass(tags: Record<string, string>): WalkClass {
  const hw = tags.highway ?? '';
  if (tags.foot === 'private' || (tags.access && PRIVATE.has(tags.access) && !FOOT_OK.has(tags.foot ?? ''))) return 'private';
  // Driveways, parking aisles, drive-throughs: private-ish, never route through them.
  if (hw === 'service' && ['driveway', 'parking_aisle', 'drive-through'].includes(tags.service ?? '')) return 'private';
  if (tags.foot === 'no' || NO_WALK.has(hw)) return 'none';
  if (PEDESTRIAN.has(hw)) return 'path';
  const sides = ['sidewalk', 'sidewalk:both', 'sidewalk:left', 'sidewalk:right']
    .map((k) => tags[k]?.toLowerCase())
    .filter((v): v is string => !!v);
  if (sides.some((v) => WALK_YES.has(v))) return 'sidewalk';
  if (sides.length > 0 && sides.every((v) => WALK_NO.has(v))) return 'none';
  if (tags.foot === 'designated') return 'sidewalk';
  return MAJOR.has(hw) ? 'unknown-major' : 'unknown';
}

export const NOT_WALKABLE =
  '^(motorway|motorway_link|trunk|trunk_link|construction|proposed|abandoned|disused|raceway|bus_guideway|busway|platform|elevator|via_ferrata|escape|rest_area|services)$';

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

/** Square box of radius `radiusM` around a point. */
export function bboxAround(p: { lat: number; lng: number }, radiusM: number): BBox {
  const dLat = radiusM / 111_195;
  const dLng = radiusM / (111_195 * Math.cos((p.lat * Math.PI) / 180));
  return { south: p.lat - dLat, west: p.lng - dLng, north: p.lat + dLat, east: p.lng + dLng };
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

export function overpassQuery(
  b: BBox,
  opts: {
    lit?: boolean;
    roads?: boolean;
    /** Only fetch streets within ~20 m of these lines. */
    near?: LatLng[][];
    /** Every street + crossing in the box (the cached "neighbourhood pack"). */
    allStreets?: boolean;
    timeoutSec?: number;
  } = {},
): string {
  const box = `(${b.south.toFixed(5)},${b.west.toFixed(5)},${b.north.toFixed(5)},${b.east.toFixed(5)})`;
  const parts = [...GREEN_FILTERS, ...WATER_FILTERS].flatMap((f) => [`way[${f}]${box};`, `relation[${f}]${box};`]);
  if (opts.allStreets) {
    // Skip ways a runner never uses (motorways, construction, proposals, platforms…).
    parts.push(`way[highway][highway!~"${NOT_WALKABLE}"]${box};`);
    parts.push(`node[highway~"^(crossing|traffic_signals)$"]${box};`);
  } else if (opts.near?.length) {
    // All streets along the candidate routes (for sidewalks + lighting), much smaller than the bbox.
    for (const line of opts.near) {
      const pts = line.map(([la, ln]) => `${la.toFixed(5)},${ln.toFixed(5)}`).join(',');
      parts.push(`way[highway](around:20,${pts});`);
      parts.push(`node[highway~"^(crossing|traffic_signals)$"](around:25,${pts});`);
    }
  } else {
    if (opts.lit) parts.push(`way[highway][lit]${box};`);
    if (opts.roads) parts.push(`way[highway~"${ROAD_RE}"]${box};`);
  }
  return `[out:json][timeout:${opts.timeoutSec ?? 25}];(${parts.join('')});out geom;`;
}

/** OSM lit values: yes, 24/7, automatic, sunset-sunrise, limited, interval… → lit; no/disused → unlit. */
export function isLitValue(v: string): boolean {
  return !['no', 'disused', 'unknown'].includes(v.trim().toLowerCase());
}

interface OverpassElement {
  type: 'way' | 'relation' | 'node';
  id?: number;
  nodes?: number[];
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
}

function isWater(tags: Record<string, string> = {}): boolean {
  return tags.natural === 'water' || tags.waterway === 'riverbank';
}

const toRing = (g: { lat: number; lon: number }[]): Ring => g.map((p) => [p.lat, p.lon]);

/** Zebra / marked / signals → marked. Explicitly unmarked → not. Mapped crossing without detail → marked. */
export function isMarkedCrossing(tags: Record<string, string>): boolean {
  if (tags.highway === 'traffic_signals') return true;
  const c = (tags.crossing ?? '').toLowerCase();
  const m = (tags['crossing:markings'] ?? '').toLowerCase();
  if (['unmarked', 'no', 'informal'].includes(c) || m === 'no') return false;
  return true;
}

/** Converts Overpass `out geom` JSON into rings. Multipolygon relations: outer rings only. */
export function parseOverpass(json: { elements?: OverpassElement[] }): MapAreas {
  const areas: MapAreas = { green: [], water: [], lit: [], roads: [], crossings: [] };
  for (const el of json.elements ?? []) {
    if (el.type === 'node') {
      if (el.lat !== undefined && el.lon !== undefined && el.tags?.highway) {
        areas.crossings!.push({ id: el.id, lat: el.lat, lng: el.lon, marked: isMarkedCrossing(el.tags) });
      }
      continue;
    }
    if (el.type === 'way' && el.tags?.footway === 'crossing' && el.geometry) {
      const marked = isMarkedCrossing(el.tags);
      el.geometry.forEach((g, i) => areas.crossings!.push({ id: el.nodes?.[i], lat: g.lat, lng: g.lon, marked }));
    }
    if (el.type === 'way' && el.tags?.highway) {
      if (el.geometry && el.geometry.length >= 2) {
        const coords = toRing(el.geometry);
        if (el.tags.lit) areas.lit!.push({ lit: isLitValue(el.tags.lit), coords });
        const road: Road = { kind: roadKind(el.tags.highway), coords, walk: walkClass(el.tags), highway: el.tags.highway };
        if (el.nodes && el.nodes.length === coords.length) road.nodes = el.nodes;
        if (el.tags.lit) road.lit = isLitValue(el.tags.lit);
        areas.roads!.push(road);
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
