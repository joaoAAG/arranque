import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArranqueDB } from './db';
import { setFeeling } from './feelings';
import { logGymSession } from './gym';
import { finishActiveRun, startActiveRun } from './runs';

let db: ArranqueDB;
beforeEach(() => {
  db = new ArranqueDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await db.delete();
});

describe('feelings persistence', () => {
  it('gym: before is saved with the session, after added later, note trimmed', async () => {
    const id = await logGymSession(db, {
      templateName: 'A',
      exercises: [],
      startedAt: 1,
      feelingBefore: { energy: 2, mood: 3 },
    });
    await setFeeling(db, id, 'after', { energy: 4, mood: 5, note: '  soube bem  ' });
    const w = await db.workouts.get(id);
    expect(w?.feelingBefore).toEqual({ energy: 2, mood: 3 });
    expect(w?.feelingAfter).toEqual({ energy: 4, mood: 5, note: 'soube bem' });
    await setFeeling(db, id, 'after', undefined);
    expect((await db.workouts.get(id))?.feelingAfter).toBeUndefined();
  });

  it('runs: before is kept on the active run and copied to the workout', async () => {
    await startActiveRun(db, 'w1d1', 1000, 'run', { energy: 3, mood: 2 });
    const id = await finishActiveRun(db, { completed: true, activeSec: 1800, endedAt: 1_801_000 });
    expect((await db.workouts.get(id!))?.feelingBefore).toEqual({ energy: 3, mood: 2 });
  });
});
