import type { ArranqueDB } from './db';
import { newId } from './db';
import { planCompletions } from './runs';
import { logGymSession } from './gym';
import { toDateKey, fromDateKey } from '../domain/date';
import { DEFAULT_WEEKLY_GOAL } from '../domain/habit';
import { computeStats, computeXp, levelFor, unlockedAchievements, type AchievementDef, type ProgressInput } from '../domain/progress';

/** Read-only: stored `startedOn`, or the earliest of today and any existing workout. */
export async function resolveStartedOn(db: ArranqueDB, now = Date.now()): Promise<string> {
  const existing = (await db.settings.get('startedOn'))?.value as string | undefined;
  const first = await db.workouts.orderBy('date').first();
  const today = toDateKey(now);
  const candidates = [existing ?? today, first?.date ?? today, today];
  return candidates.reduce((a, b) => (b < a ? b : a));
}

/** Stores `startedOn` once (call outside live queries, e.g. at startup). */
export async function ensureStartedOn(db: ArranqueDB, now = Date.now()): Promise<string> {
  const existing = (await db.settings.get('startedOn'))?.value as string | undefined;
  if (existing) return existing;
  const startedOn = await resolveStartedOn(db, now);
  await db.settings.put({ key: 'startedOn', value: startedOn });
  return startedOn;
}

export async function loadProgressInput(db: ArranqueDB, now = Date.now()): Promise<ProgressInput> {
  const [workouts, runs, done, startedOn, goal] = await Promise.all([
    db.workouts.toArray(),
    db.runs.toArray(),
    planCompletions(db),
    resolveStartedOn(db, now),
    db.settings.get('weeklyGoal'),
  ]);
  return {
    workouts: workouts.map((w) => ({
      id: w.id,
      type: w.type,
      date: w.date,
      durationSec: w.durationSec,
      feelings: !!(w.feelingBefore && w.feelingAfter),
    })),
    planDone: new Set(done.keys()),
    totalDistanceM: runs.reduce((a, r) => a + (r.distanceM ?? 0), 0),
    startedOn,
    today: toDateKey(now),
    goal: (goal?.value as number | undefined) ?? DEFAULT_WEEKLY_GOAL,
  };
}

export interface Celebrations {
  achievements: AchievementDef[];
  levelUp: { level: number; name: string } | null;
}

/**
 * Records newly unlocked achievements and returns what hasn't been celebrated yet.
 * Call `markCelebrated` after showing them.
 */
export async function pendingCelebrations(db: ArranqueDB, input: ProgressInput, now = Date.now()): Promise<Celebrations> {
  const stats = computeStats(input);
  const unlocked = unlockedAchievements(stats);
  const stored = new Map((await db.achievements.toArray()).map((a) => [a.id, a]));
  const fresh = unlocked.filter((a) => !stored.has(a.id));
  if (fresh.length) await db.achievements.bulkPut(fresh.map((a) => ({ id: a.id, unlockedAt: now, seen: false })));
  const unseen = unlocked.filter((a) => !(stored.get(a.id)?.seen ?? false));

  const level = levelFor(computeXp(stats).total);
  const seenLevel = ((await db.settings.get('seenLevel'))?.value as number | undefined) ?? 1;
  return {
    achievements: unseen,
    levelUp: level.level > seenLevel ? { level: level.level, name: level.name } : null,
  };
}

export async function markCelebrated(db: ArranqueDB, c: Celebrations): Promise<void> {
  await db.transaction('rw', db.achievements, db.settings, async () => {
    for (const a of c.achievements) await db.achievements.update(a.id, { seen: true });
    if (c.levelUp) await db.settings.put({ key: 'seenLevel', value: c.levelUp.level });
  });
}

/** "Já treinei" — quick log of a workout done without the app. */
export async function logQuickWorkout(
  db: ArranqueDB,
  input: { type: 'gym' | 'run' | 'walk'; date: string; minutes: number },
  now = Date.now(),
): Promise<string> {
  const startedAt = fromDateKey(input.date).getTime() + 12 * 3600_000;
  const durationSec = Math.max(1, Math.round(input.minutes)) * 60;
  if (input.type === 'gym') {
    return logGymSession(db, { templateName: 'Registo rápido', exercises: [], date: input.date, startedAt, endedAt: startedAt + durationSec * 1000 }, now);
  }
  const id = newId();
  await db.transaction('rw', db.workouts, db.runs, async () => {
    await db.workouts.add({ id, type: input.type, date: input.date, startedAt, endedAt: startedAt + durationSec * 1000, durationSec, createdAt: now, updatedAt: now });
    await db.runs.add({ workoutId: id, kind: 'free', distanceM: 0, movingSec: durationSec, gpsQuality: 'none', manual: true });
  });
  return id;
}
