import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { ensureStartedOn, loadProgressInput, logQuickWorkout, markCelebrated, pendingCelebrations } from './progress';

let db: ArranqueDB;
beforeEach(() => {
  db = new ArranqueDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

const NOW = new Date(2026, 11, 3, 18).getTime(); // Thu 3 Dec 2026

describe('progress persistence', () => {
  it('startedOn = earliest of today and existing workouts, set once', async () => {
    await logQuickWorkout(db, { type: 'gym', date: '2026-11-27', minutes: 40 }, NOW);
    expect(await ensureStartedOn(db, NOW)).toBe('2026-11-27');
    await logQuickWorkout(db, { type: 'gym', date: '2026-11-20', minutes: 40 }, NOW);
    expect(await ensureStartedOn(db, NOW)).toBe('2026-11-27');
    // …but a workout logged before it still widens the history window (read-only resolve).
    expect((await loadProgressInput(db, NOW)).startedOn).toBe('2026-11-20');
  });

  it('quick log of a walk counts for the goal only if ≥ 10 min', async () => {
    await logQuickWorkout(db, { type: 'walk', date: '2026-12-03', minutes: 5 }, NOW);
    await logQuickWorkout(db, { type: 'run', date: '2026-12-03', minutes: 25 }, NOW);
    const input = await loadProgressInput(db, NOW);
    expect(input.workouts).toHaveLength(2);
    expect(input.workouts.find((w) => w.type === 'walk')?.durationSec).toBe(300);
    expect(await db.runs.count()).toBe(2);
  });

  it('celebrations show once', async () => {
    await logQuickWorkout(db, { type: 'gym', date: '2026-12-03', minutes: 40 }, NOW);
    const c1 = await pendingCelebrations(db, await loadProgressInput(db, NOW), NOW);
    expect(c1.achievements.map((a) => a.id)).toEqual(['first-workout']);
    await markCelebrated(db, c1);
    const c2 = await pendingCelebrations(db, await loadProgressInput(db, NOW), NOW);
    expect(c2.achievements).toHaveLength(0);
    expect(c2.levelUp).toBeNull();
  });

  it('level-up is reported when XP crosses a threshold', async () => {
    // Started Thu → first week goal 2. Two days + week met + streak + 2 achievements = 20+50+10+50 = 130 XP → level 2.
    await logQuickWorkout(db, { type: 'gym', date: '2026-12-03', minutes: 40 }, NOW);
    await ensureStartedOn(db, NOW);
    await logQuickWorkout(db, { type: 'run', date: '2026-12-04', minutes: 30 }, NOW);
    const c = await pendingCelebrations(db, await loadProgressInput(db, new Date(2026, 11, 4, 20).getTime()), NOW);
    expect(c.levelUp).toEqual({ level: 2, name: 'Em Movimento' });
  });
});
