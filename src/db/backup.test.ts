import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { exportBackup, importBackup } from './backup';
import { backupFileName, needsBackupReminder, validateBackup } from '../domain/backup';
import { seedDatabase } from './seed';
import { logGymSession, seedStarterTemplates } from './gym';
import { finishActiveRun, saveTrackPoints, startActiveRun } from './runs';


let a: ArranqueDB;
let b: ArranqueDB;
beforeEach(() => {
  a = new ArranqueDB(`a-${crypto.randomUUID()}`);
  b = new ArranqueDB(`b-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await a.delete();
  await b.delete();
});

async function fill(db: ArranqueDB) {
  await seedDatabase(db);
  await seedStarterTemplates(db);
  await logGymSession(db, { templateName: 'Treino A', exercises: [{ exerciseId: 'leg-press', done: true }], startedAt: Date.UTC(2026, 10, 27, 18), feelingBefore: { energy: 2, mood: 3 } });
  const run = await startActiveRun(db, 'w1d1', Date.UTC(2026, 10, 28, 18));
  await saveTrackPoints(db, run.workoutId, Array.from({ length: 20 }, (_, i) => ({ t: Date.UTC(2026, 10, 28, 18) + i * 4000, lat: 38.72 + i * 0.0001, lng: -9.14, acc: 5 })));
  await finishActiveRun(db, { completed: true, activeSec: 1800, endedAt: Date.UTC(2026, 10, 28, 18, 31) });
  await db.achievements.put({ id: 'first-workout', unlockedAt: 1, seen: true });
  await db.savedRoutes.add({ id: 'r1', name: 'Parque', createdAt: 1, distanceM: 3000, coords: [[38.7, -9.1]], green: 0.5, lit: 0.5, unlit: 0 });
  await db.settings.put({ key: 'home', value: { lat: 38.7, lng: -9.1 } });
  await db.settings.put({ key: 'orsKey', value: 'SECRET' });
}

describe('backup', () => {
  it('round-trips every table except secrets', async () => {
    await fill(a);
    const file = JSON.parse(JSON.stringify(await exportBackup(a, '1.0.0', new Date('2026-11-29T20:00:00Z'))));
    expect(JSON.stringify(file)).not.toContain('SECRET');

    const v = validateBackup(file);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.summary).toMatchObject({ workouts: 2, gym: 1, runs: 1, gpsPoints: 20, favourites: 1 });

    await b.settings.put({ key: 'orsKey', value: 'B-KEY' });
    await logGymSession(b, { templateName: 'Lixo', exercises: [], startedAt: 1 }); // will be replaced
    await importBackup(b, v.backup);

    expect(await b.workouts.count()).toBe(2);
    expect((await b.workouts.toArray()).some((w) => w.feelingBefore?.energy === 2)).toBe(true);
    expect(await b.runs.count()).toBe(1);
    expect(await b.trackPoints.count()).toBe(20);
    expect(await b.templates.count()).toBe(await a.templates.count());
    expect(await b.savedRoutes.count()).toBe(1);
    expect((await b.settings.get('home'))?.value).toEqual({ lat: 38.7, lng: -9.1 });
    expect((await b.settings.get('orsKey'))?.value).toBe('B-KEY'); // device secret kept
    expect(await b.exercises.count()).toBeGreaterThan(20); // seed re-applied
  });

  it('drops an in-progress session on import', async () => {
    await fill(a);
    const v = validateBackup(JSON.parse(JSON.stringify(await exportBackup(a, '1'))));
    await startActiveRun(b, 'w1d2');
    if (v.ok) await importBackup(b, v.backup);
    expect(await b.activeRun.count()).toBe(0);
  });
});

describe('validateBackup', () => {
  it('rejects non-backups and newer formats', () => {
    expect(validateBackup(null).ok).toBe(false);
    expect(validateBackup({ hello: 1 }).ok).toBe(false);
    expect(validateBackup({ app: 'arranque', format: 99, tables: {} })).toMatchObject({ ok: false, error: expect.stringMatching(/versão mais recente/) });
    expect(validateBackup({ app: 'arranque', format: 1, tables: { workouts: 'x' } }).ok).toBe(false);
    expect(validateBackup({ app: 'arranque', format: 1, tables: { workouts: [{ id: 1 }] } }).ok).toBe(false);
  });
  it('accepts a minimal valid backup', () => {
    expect(validateBackup({ app: 'arranque', format: 1, exportedAt: '2026-11-29T00:00:00Z', tables: {} }).ok).toBe(true);
  });
});

describe('helpers', () => {
  it('file name and reminder', () => {
    expect(backupFileName(new Date(2026, 10, 29))).toBe('arranque-copia-2026-11-29.json');
    const now = Date.UTC(2026, 11, 20);
    expect(needsBackupReminder(undefined, 2, now)).toBe(false);
    expect(needsBackupReminder(undefined, 3, now)).toBe(true);
    expect(needsBackupReminder(now - 10 * 86_400_000, 10, now)).toBe(false);
    expect(needsBackupReminder(now - 15 * 86_400_000, 10, now)).toBe(true);
  });
});
