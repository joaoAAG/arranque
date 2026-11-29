import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { resetActivity } from './reset';
import { logGymSession, seedStarterTemplates } from './gym';
import { saveTrackPoints, startActiveRun, finishActiveRun } from './runs';
import { seedDatabase } from './seed';

let db: ArranqueDB;
beforeEach(() => {
  db = new ArranqueDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

describe('resetActivity', () => {
  it('clears workouts and progress but keeps the setup', async () => {
    await seedDatabase(db);
    await seedStarterTemplates(db);
    await logGymSession(db, { templateName: 'A', exercises: [], startedAt: 1 });
    const r = await startActiveRun(db, 'w1d1', 1000);
    await saveTrackPoints(db, r.workoutId, [{ t: 1, lat: 1, lng: 1, acc: 5 }]);
    await finishActiveRun(db, { completed: true, activeSec: 1800, endedAt: 2000 });
    await startActiveRun(db, 'w1d2', 3000);
    await db.achievements.put({ id: 'first-workout', unlockedAt: 1, seen: true });
    await db.savedRoutes.add({ id: 'r', name: 'x', createdAt: 1, distanceM: 1, coords: [], green: 0, lit: 0, unlit: 0 });
    for (const [key, value] of [['home', { lat: 1, lng: 1 }], ['orsKey', 'K'], ['seenLevel', 3], ['startedOn', '2026-01-01'], ['lastBackupAt', 5]] as const) {
      await db.settings.put({ key, value });
    }

    await resetActivity(db, new Date(2026, 10, 30, 9).getTime());

    for (const t of [db.workouts, db.gymSessions, db.runs, db.trackPoints, db.achievements, db.activeRun]) expect(await t.count()).toBe(0);
    expect(await db.templates.count()).toBe(2);
    expect(await db.savedRoutes.count()).toBe(1);
    expect(await db.exercises.count()).toBeGreaterThan(20);
    expect((await db.settings.get('home'))?.value).toEqual({ lat: 1, lng: 1 });
    expect((await db.settings.get('orsKey'))?.value).toBe('K');
    expect(await db.settings.get('seenLevel')).toBeUndefined();
    expect(await db.settings.get('lastBackupAt')).toBeUndefined();
    expect((await db.settings.get('startedOn'))?.value).toBe('2026-11-30');
  });
});
