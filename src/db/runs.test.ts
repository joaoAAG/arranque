import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { logManualPlanRun, planCompletions } from './runs';
import { deleteWorkout } from './gym';
import { nextSession } from '../domain/plan';
import { C25K_PLAN } from '../data/c25k';

let db: ArranqueDB;
beforeEach(() => {
  db = new ArranqueDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

describe('plan runs', () => {
  it('manual completion counts as a run workout and advances the plan', async () => {
    await logManualPlanRun(db, 'w1d1', '2026-11-27');
    const w = await db.workouts.toArray();
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ type: 'run', date: '2026-11-27', durationSec: 30 * 60 });

    const done = await planCompletions(db);
    expect(done.get('w1d1')?.[0]).toMatchObject({ date: '2026-11-27', manual: true });
    expect(nextSession(C25K_PLAN, new Set(done.keys()))?.id).toBe('w1d2');
  });

  it('repeating a session keeps every completion, newest first', async () => {
    await logManualPlanRun(db, 'w1d1', '2026-11-20');
    await logManualPlanRun(db, 'w1d1', '2026-11-24');
    expect((await planCompletions(db)).get('w1d1')?.map((c) => c.date)).toEqual(['2026-11-24', '2026-11-20']);
  });

  it('deleting the workout un-completes the session', async () => {
    const id = await logManualPlanRun(db, 'w1d1', '2026-11-20');
    await deleteWorkout(db, id);
    expect((await planCompletions(db)).size).toBe(0);
  });

  it('rejects unknown sessions', async () => {
    await expect(logManualPlanRun(db, 'w99d1', '2026-11-20')).rejects.toThrow();
  });
});

import { discardActiveRun, finishActiveRun, getActiveRun, startActiveRun, updateActiveRun } from './runs';

describe('guided run lifecycle', () => {
  const T0 = new Date(2026, 10, 29, 19, 0).getTime();

  it('persists the active run so it can be recovered after a reload', async () => {
    const a = await startActiveRun(db, 'w1d1', T0);
    expect(await getActiveRun(db)).toEqual(a);
    await updateActiveRun(db, { pausedAt: T0 + 1000, lastCueIndex: 3 });
    expect(await getActiveRun(db)).toMatchObject({ pausedAt: T0 + 1000, lastCueIndex: 3 });
    await updateActiveRun(db, { pausedAt: undefined, pausedTotalMs: 5000 });
    const r = await getActiveRun(db);
    expect(r?.pausedAt).toBeUndefined();
    expect(r?.pausedTotalMs).toBe(5000);
  });

  it('finishing a full session saves a workout and completes the plan session', async () => {
    const a = await startActiveRun(db, 'w1d1', T0);
    const id = await finishActiveRun(db, { completed: true, activeSec: 1800, endedAt: T0 + 1_810_000 });
    expect(id).toBe(a.workoutId);
    expect(await getActiveRun(db)).toBeUndefined();
    expect(await db.workouts.get(id!)).toMatchObject({ type: 'run', date: '2026-11-29', durationSec: 1800 });
    const done = await planCompletions(db);
    expect(done.get('w1d1')?.[0]).toMatchObject({ manual: false });
  });

  it('stopping early keeps the workout but does not advance the plan', async () => {
    await startActiveRun(db, 'w1d1', T0);
    const id = await finishActiveRun(db, { completed: false, activeSec: 900, endedAt: T0 + 900_000 });
    expect(await db.workouts.get(id!)).toBeDefined();
    expect((await planCompletions(db)).size).toBe(0);
  });

  it('discard leaves no trace', async () => {
    await startActiveRun(db, 'w1d1', T0);
    await discardActiveRun(db);
    expect(await getActiveRun(db)).toBeUndefined();
    expect(await finishActiveRun(db, { completed: true, activeSec: 1, endedAt: T0 })).toBeNull();
    expect(await db.workouts.count()).toBe(0);
  });
});

import { loadTrackPoints, saveTrackPoints } from './runs';

describe('GPS track persistence', () => {
  const T0 = new Date(2026, 10, 29, 19, 0).getTime();
  const pts = (n: number, seg = 0, t0 = T0) =>
    Array.from({ length: n }, (_, i) => ({ t: t0 + i * 4000, lat: 38.72 + (i * 10) / 111_195, lng: -9.14, acc: 5, seg }));

  it('finishing computes distance, pace and quality from stored points', async () => {
    const a = await startActiveRun(db, undefined, T0, 'walk');
    await saveTrackPoints(db, a.workoutId, pts(101)); // 100 × 10 m = 1 km in 400 s
    const id = await finishActiveRun(db, { completed: false, activeSec: 400, endedAt: T0 + 400_000 });
    expect(await db.workouts.get(id!)).toMatchObject({ type: 'walk' });
    const run = await db.runs.get(id!);
    expect(run).toMatchObject({ kind: 'free', gpsQuality: 'good' });
    expect(run!.distanceM).toBeGreaterThan(990);
    expect(run!.distanceM).toBeLessThan(1010);
    expect(run!.avgPaceSecPerKm).toBeCloseTo(400, -1);
    expect(await loadTrackPoints(db, id!)).toHaveLength(101);
  });

  it('no GPS → distance 0 and quality none', async () => {
    await startActiveRun(db, 'w1d1', T0);
    const id = await finishActiveRun(db, { completed: true, activeSec: 1800, endedAt: T0 + 1_800_000 });
    expect(await db.runs.get(id!)).toMatchObject({ distanceM: 0, gpsQuality: 'none' });
  });

  it('discarding also deletes recorded points', async () => {
    const a = await startActiveRun(db, undefined, T0);
    await saveTrackPoints(db, a.workoutId, pts(5));
    await discardActiveRun(db);
    expect(await db.trackPoints.count()).toBe(0);
  });
});

import { loadPaceFactor } from './runs';
import { estimateDistanceM } from '../domain/estimate';

describe('loadPaceFactor', () => {
  it('uses completed plan runs with good GPS only', async () => {
    const est = estimateDistanceM(C25K_PLAN[0]!.segments);
    const add = async (i: number, distanceM: number, gps: 'good' | 'partial') => {
      const id = `w${i}`;
      await db.workouts.add({ id, type: 'run', date: '2026-11-2' + i, startedAt: i, createdAt: i, updatedAt: i });
      await db.runs.add({ workoutId: id, kind: 'plan', planSessionId: 'w1d1', planCompleted: true, distanceM, movingSec: 1800, gpsQuality: gps });
    };
    expect(await loadPaceFactor(db)).toBeNull();
    await add(1, est * 0.8, 'good');
    await add(2, est * 0.8, 'good');
    await add(3, est * 3, 'partial'); // ignored
    expect(await loadPaceFactor(db)).toBeCloseTo(0.8);
  });
});
