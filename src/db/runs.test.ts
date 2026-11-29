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
