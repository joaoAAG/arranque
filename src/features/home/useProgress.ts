import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { loadProgressInput } from '../../db/progress';
import { computeStats, computeXp, levelFor, unlockedAchievements } from '../../domain/progress';
import { weekStreak } from '../../domain/habit';

/** Everything the dashboard needs, recomputed live whenever data changes. */
export function useProgress() {
  const input = useLiveQuery(async () => {
    const [p, workouts] = await Promise.all([loadProgressInput(db), db.workouts.toArray()]);
    return { p, workouts };
  }, []);
  return useMemo(() => {
    if (!input) return null;
    const stats = computeStats(input.p);
    const xp = computeXp(stats);
    return {
      input: input.p,
      workouts: input.workouts,
      stats,
      xp,
      level: levelFor(xp.total),
      streak: weekStreak(stats.weeks),
      unlocked: new Set(unlockedAchievements(stats).map((a) => a.id)),
      currentWeek: stats.weeks.at(-1)!,
    };
  }, [input]);
}
