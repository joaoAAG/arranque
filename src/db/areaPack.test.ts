import { describe, expect, it } from 'vitest';
import { packCovers, packIsFresh, packRadiusFor } from './areaPack';
import type { AreaPack } from './schema';

const pack: AreaPack = { id: 'home', version: 2, lat: 38.72, lng: -9.14, radiusM: 2000, fetchedAt: 1_000_000, areas: { green: [], water: [] } };

describe('neighbourhood pack', () => {
  it('is fresh for 30 days and the same home', () => {
    expect(packIsFresh(pack, { lat: 38.72, lng: -9.14 }, 1_000_000 + 29 * 86_400_000)).toBe(true);
    expect(packIsFresh(pack, { lat: 38.72, lng: -9.14 }, 1_000_000 + 31 * 86_400_000)).toBe(false);
    expect(packIsFresh(pack, { lat: 38.73, lng: -9.14 }, 1_000_000)).toBe(false); // moved ~1 km
    expect(packIsFresh(undefined, { lat: 38.72, lng: -9.14 })).toBe(false);
    expect(packIsFresh({ ...pack, version: undefined }, { lat: 38.72, lng: -9.14 }, 1_000_000)).toBe(false); // old format
  });

  it('covers routes inside the radius only', () => {
    expect(packCovers(pack, [[[38.72, -9.14], [38.73, -9.14]]])).toBe(true); // 1.1 km
    expect(packCovers(pack, [[[38.72, -9.14], [38.74, -9.14]]])).toBe(false); // 2.2 km
  });
});

describe('pack radius', () => {
  it('scales with the loop length, 1–2 km', () => {
    expect(packRadiusFor(2000)).toBe(1000);
    expect(packRadiusFor(3100)).toBe(1300);
    expect(packRadiusFor(5000)).toBe(1900);
    expect(packRadiusFor(9000)).toBe(2000);
  });
  it('a smaller cached pack is not enough for a longer loop', () => {
    expect(packIsFresh(pack, { lat: 38.72, lng: -9.14 }, 1_000_000, 2500)).toBe(false);
  });
});
