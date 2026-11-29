import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { seedDatabase } from './seed';
import {
  STARTER_TEMPLATES,
  deleteTemplate,
  deleteWorkout,
  lastDoneByTemplate,
  logGymSession,
  saveTemplate,
  seedStarterTemplates,
} from './gym';
import { SEED_EXERCISES } from '../data/exercises';

let db: ArranqueDB;
beforeEach(() => {
  db = new ArranqueDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

describe('starter templates', () => {
  it('only reference exercises that exist in the seed', () => {
    const ids = new Set(SEED_EXERCISES.map((e) => e.id));
    for (const t of STARTER_TEMPLATES) for (const id of t.exerciseIds) expect(ids.has(id), id).toBe(true);
  });

  it('are created once and not recreated after the user deletes them', async () => {
    await seedStarterTemplates(db);
    const created = await db.templates.toArray();
    expect(created.map((t) => t.name).sort()).toEqual(['Treino A', 'Treino B']);

    for (const t of created) await deleteTemplate(db, t.id);
    await seedStarterTemplates(db);
    expect(await db.templates.count()).toBe(0);
  });
});

describe('saveTemplate', () => {
  it('creates and updates', async () => {
    const id = await saveTemplate(db, { name: '  Pernas ', items: [{ exerciseId: 'leg-press' }] }, 1);
    expect((await db.templates.get(id))?.name).toBe('Pernas');

    await saveTemplate(db, { id, name: 'Pernas 2', items: [{ exerciseId: 'leg-curl' }] }, 2);
    const t = await db.templates.get(id);
    expect(t?.name).toBe('Pernas 2');
    expect(t?.items).toEqual([{ exerciseId: 'leg-curl' }]);
    expect(t?.createdAt).toBe(1);
    expect(t?.updatedAt).toBe(2);
  });

  it('rejects empty name or no exercises', async () => {
    await expect(saveTemplate(db, { name: ' ', items: [{ exerciseId: 'x' }] })).rejects.toThrow();
    await expect(saveTemplate(db, { name: 'X', items: [] })).rejects.toThrow();
  });
});

describe('logGymSession', () => {
  it('stores a workout + session with local date and duration', async () => {
    await seedDatabase(db);
    const start = new Date(2026, 10, 29, 18, 0).getTime();
    const id = await logGymSession(db, {
      templateId: 't1',
      templateName: 'Treino A',
      exercises: [
        { exerciseId: 'leg-press', done: true },
        { exerciseId: 'plank', done: false },
      ],
      startedAt: start,
      endedAt: start + 45 * 60_000,
    });

    const w = await db.workouts.get(id);
    expect(w).toMatchObject({ type: 'gym', date: '2026-11-29', durationSec: 2700 });
    expect((await db.gymSessions.get(id))?.exercises).toHaveLength(2);
  });

  it('accepts a past date without duration (forgot to log)', async () => {
    const id = await logGymSession(db, {
      templateName: 'Livre',
      exercises: [],
      date: '2026-11-27',
      startedAt: new Date(2026, 10, 29).getTime(),
    });
    const w = await db.workouts.get(id);
    expect(w?.date).toBe('2026-11-27');
    expect(w?.durationSec).toBeUndefined();
  });

  it('deleteWorkout removes both records', async () => {
    const id = await logGymSession(db, { templateName: 'X', exercises: [], startedAt: Date.now() });
    await deleteWorkout(db, id);
    expect(await db.workouts.count()).toBe(0);
    expect(await db.gymSessions.count()).toBe(0);
  });

  it('lastDoneByTemplate returns the latest date per template', async () => {
    await logGymSession(db, { templateId: 'a', templateName: 'A', exercises: [], date: '2026-11-20', startedAt: 1 });
    await logGymSession(db, { templateId: 'a', templateName: 'A', exercises: [], date: '2026-11-27', startedAt: 2 });
    await logGymSession(db, { templateId: 'b', templateName: 'B', exercises: [], date: '2026-11-25', startedAt: 3 });
    const map = await lastDoneByTemplate(db);
    expect(map.get('a')).toBe('2026-11-27');
    expect(map.get('b')).toBe('2026-11-25');
  });
});
