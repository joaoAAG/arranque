import { describe, expect, it } from 'vitest';
import { bboxOf, greenShare, overpassQuery, parseOverpass, pointInRing, type Ring } from './osmAreas';

const square = (lat: number, lng: number, d: number): Ring => [
  [lat, lng],
  [lat + d, lng],
  [lat + d, lng + d],
  [lat, lng + d],
  [lat, lng],
];

describe('osm areas', () => {
  it('parses ways and multipolygon outers, separating water', () => {
    const g = (lat: number) => [
      { lat, lon: 0 },
      { lat: lat + 1, lon: 0 },
      { lat: lat + 1, lon: 1 },
      { lat, lon: 0 },
    ];
    const areas = parseOverpass({
      elements: [
        { type: 'way', tags: { leisure: 'park' }, geometry: g(0) },
        { type: 'way', tags: { natural: 'water' }, geometry: g(5) },
        {
          type: 'relation',
          tags: { landuse: 'forest' },
          members: [
            { type: 'way', role: 'outer', geometry: g(10) },
            { type: 'way', role: 'inner', geometry: g(10.2) },
          ],
        },
        { type: 'node' },
      ],
    });
    expect(areas.green).toHaveLength(2);
    expect(areas.water).toHaveLength(1);
    expect(areas.green[0]![0]).toEqual([0, 0]);
  });

  it('point in polygon', () => {
    const sq = square(38.7, -9.15, 0.01);
    expect(pointInRing(38.705, -9.145, sq)).toBe(true);
    expect(pointInRing(38.72, -9.145, sq)).toBe(false);
  });

  it('green share of a route half inside a park', () => {
    const park = square(38.7, -9.15, 0.01);
    const route = [
      { lat: 38.705, lng: -9.145 },
      { lat: 38.706, lng: -9.145 },
      { lat: 38.75, lng: -9.145 },
      { lat: 38.76, lng: -9.145 },
    ];
    expect(greenShare(route, [park])).toBe(0.5);
    expect(greenShare(route, [])).toBe(0);
  });

  it('bbox is padded and the query is well-formed', () => {
    const b = bboxOf([{ lat: 38.7, lng: -9.1 }, { lat: 38.71, lng: -9.09 }], 300);
    expect(b.south).toBeLessThan(38.7);
    expect(b.east).toBeGreaterThan(-9.09);
    const q = overpassQuery(b);
    expect(q).toMatch(/^\[out:json\]/);
    expect(q).toContain('leisure~"^(park|garden');
    expect(q).toContain('out geom;');
  });
});

import { roadKind } from './osmAreas';

describe('roads for the clean basemap', () => {
  it('classifies and parses roads; query includes them on request', () => {
    expect(roadKind('primary')).toBe('major');
    expect(roadKind('residential')).toBe('minor');
    expect(roadKind('footway')).toBe('path');
    const a = parseOverpass({
      elements: [{ type: 'way', tags: { highway: 'footway' }, geometry: [{ lat: 1, lon: 1 }, { lat: 2, lon: 2 }] }],
    });
    expect(a.roads).toEqual([{ kind: 'path', coords: [[1, 1], [2, 2]], walk: 'path', highway: 'footway' }]);
    expect(a.lit).toEqual([]);
    expect(overpassQuery({ south: 0, west: 0, north: 1, east: 1 }, { roads: true })).toContain('way[highway~"^(motorway');
  });
});

import { walkClass } from './osmAreas';

describe('walkClass', () => {
  it('pedestrian ways are paths', () => {
    expect(walkClass({ highway: 'footway' })).toBe('path');
    expect(walkClass({ highway: 'pedestrian' })).toBe('path');
    expect(walkClass({ highway: 'living_street' })).toBe('path');
  });
  it('reads sidewalk tags', () => {
    expect(walkClass({ highway: 'residential', sidewalk: 'both' })).toBe('sidewalk');
    expect(walkClass({ highway: 'primary', 'sidewalk:right': 'yes' })).toBe('sidewalk');
    expect(walkClass({ highway: 'secondary', sidewalk: 'separate' })).toBe('sidewalk');
    expect(walkClass({ highway: 'tertiary', sidewalk: 'no' })).toBe('none');
    expect(walkClass({ highway: 'residential', 'sidewalk:left': 'no', 'sidewalk:right': 'none' })).toBe('none');
  });
  it('motorways and foot=no are never walkable', () => {
    expect(walkClass({ highway: 'trunk' })).toBe('none');
    expect(walkClass({ highway: 'residential', foot: 'no' })).toBe('none');
  });
  it('untagged: main roads are risky-unknown, small streets unknown', () => {
    expect(walkClass({ highway: 'primary' })).toBe('unknown-major');
    expect(walkClass({ highway: 'residential' })).toBe('unknown');
  });
  it('query fetches streets around candidate routes', () => {
    const q = overpassQuery({ south: 0, west: 0, north: 1, east: 1 }, { near: [[[38.7, -9.1], [38.71, -9.1]]] });
    expect(q).toContain('way[highway](around:20,38.70000,-9.10000,38.71000,-9.10000);');
    expect(q).not.toContain('way[highway][lit]');
    expect(q).toContain('node[highway~"^(crossing|traffic_signals)$"](around:25,');
  });
  it('private access', () => {
    expect(walkClass({ highway: 'service', access: 'private' })).toBe('private');
    expect(walkClass({ highway: 'footway', access: 'no' })).toBe('private');
    expect(walkClass({ highway: 'footway', access: 'private', foot: 'yes' })).toBe('path');
    expect(walkClass({ highway: 'path', foot: 'private' })).toBe('private');
  });
});

import { isMarkedCrossing } from './osmAreas';

describe('crossings', () => {
  it('marked vs unmarked', () => {
    expect(isMarkedCrossing({ highway: 'crossing', crossing: 'zebra' })).toBe(true);
    expect(isMarkedCrossing({ highway: 'crossing', crossing: 'traffic_signals' })).toBe(true);
    expect(isMarkedCrossing({ highway: 'traffic_signals' })).toBe(true);
    expect(isMarkedCrossing({ highway: 'crossing' })).toBe(true);
    expect(isMarkedCrossing({ highway: 'crossing', crossing: 'unmarked' })).toBe(false);
    expect(isMarkedCrossing({ highway: 'crossing', 'crossing:markings': 'no' })).toBe(false);
  });
  it('parses crossing nodes and footway=crossing ways', () => {
    const a = parseOverpass({
      elements: [
        { type: 'node', lat: 1, lon: 2, tags: { highway: 'crossing', crossing: 'unmarked' } },
        { type: 'way', tags: { highway: 'footway', footway: 'crossing', crossing: 'marked' }, geometry: [{ lat: 3, lon: 4 }, { lat: 3.0001, lon: 4 }] },
      ],
    });
    expect(a.crossings).toEqual([
      { lat: 1, lng: 2, marked: false },
      { lat: 3, lng: 4, marked: true },
      { lat: 3.0001, lng: 4, marked: true },
    ]);
  });
});
