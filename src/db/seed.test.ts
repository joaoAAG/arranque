import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { seedDatabase } from './seed';
import { SEED_EXERCISES, SEED_VERSION } from '../data/exercises';

let db: ArranqueDB;

beforeEach(() => {
  db = new ArranqueDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

describe('seedDatabase', () => {
  it('loads every seed exercise on first run', async () => {
    await seedDatabase(db);
    expect(await db.exercises.count()).toBe(SEED_EXERCISES.length);
    expect((await db.settings.get('seedVersion'))?.value).toBe(SEED_VERSION);
  });

  it('is idempotent', async () => {
    await seedDatabase(db);
    await seedDatabase(db);
    expect(await db.exercises.count()).toBe(SEED_EXERCISES.length);
  });

  it('keeps custom exercises and refreshes seed ones on a version bump', async () => {
    await seedDatabase(db);
    await db.exercises.put({
      id: 'my-own',
      name: 'Meu exercício',
      group: 'core',
      equipment: 'bodyweight',
      description: '',
      muscles: [],
      commonMistakes: [],
      source: 'custom',
    });
    await db.exercises.update('leg-press', { name: 'stale' });
    await db.settings.put({ key: 'seedVersion', value: SEED_VERSION - 1 });

    await seedDatabase(db);

    expect(await db.exercises.get('my-own')).toBeDefined();
    expect((await db.exercises.get('leg-press'))?.name).toBe('Leg press');
  });
});

describe('seed data', () => {
  it('has unique ids and complete pt-PT content', () => {
    const ids = SEED_EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of SEED_EXERCISES) {
      expect(e.name.length).toBeGreaterThan(2);
      expect(e.description.length).toBeGreaterThan(20);
      expect(e.muscles.length).toBeGreaterThan(0);
      expect(e.commonMistakes.length).toBeGreaterThan(0);
    }
  });
});
