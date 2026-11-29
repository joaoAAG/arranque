import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { deleteRoute, saveRoute } from './routes';

let db: ArranqueDB;
beforeEach(() => {
  db = new ArranqueDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

describe('saved routes', () => {
  it('saves and deletes a favourite', async () => {
    const id = await saveRoute(
      db,
      { coords: [[38.7, -9.1], [38.71, -9.1]], distanceM: 3123.4, green: 0.4, light: { lit: 0.7, unlit: 0.1, unknown: 0.2 }, walk: { safe: 0.8, risky: 0.05, unknown: 0.15 }, hazards: [], crossings: { unsafe: [], safe: 0 }, score: 1 },
      '  Parque ',
    );
    expect(await db.savedRoutes.get(id)).toMatchObject({ name: 'Parque', distanceM: 3123, green: 0.4, lit: 0.7, unlit: 0.1, walkSafe: 0.8, walkRisky: 0.05 });
    await deleteRoute(db, id);
    expect(await db.savedRoutes.count()).toBe(0);
  });
});
