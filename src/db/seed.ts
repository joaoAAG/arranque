import type { ArranqueDB } from './db';
import { SEED_EXERCISES, SEED_VERSION } from '../data/exercises';

const SEED_KEY = 'seedVersion';

/**
 * Upserts seed exercises when SEED_VERSION increases.
 * Custom exercises (source 'custom') are never touched.
 */
export async function seedDatabase(db: ArranqueDB): Promise<void> {
  await db.transaction('rw', db.exercises, db.settings, async () => {
    const current = (await db.settings.get(SEED_KEY))?.value;
    if (typeof current === 'number' && current >= SEED_VERSION) return;

    await db.exercises.bulkPut(SEED_EXERCISES.map((e) => ({ ...e, source: 'seed' as const })));
    await db.settings.put({ key: SEED_KEY, value: SEED_VERSION });
  });
}
