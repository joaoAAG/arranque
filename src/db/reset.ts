import type { ArranqueDB } from './db';
import { toDateKey } from '../domain/date';

/** Progress-related settings cleared on reset (setup like home/API key is kept). */
const PROGRESS_SETTINGS = ['startedOn', 'seenLevel', 'lastBackupAt'];

/**
 * Deletes all workout/progress data (workouts, gym sessions, runs, GPS tracks, feelings,
 * achievements, active session, per-run map cache) and restarts the habit today.
 * Keeps setup: home, API key, neighbourhood map, workout templates, favourite routes, exercises.
 */
export async function resetActivity(db: ArranqueDB, now = Date.now()): Promise<void> {
  await db.transaction(
    'rw',
    [db.workouts, db.gymSessions, db.runs, db.trackPoints, db.achievements, db.activeRun, db.runAreas, db.settings],
    async () => {
      await Promise.all([
        db.workouts.clear(),
        db.gymSessions.clear(),
        db.runs.clear(),
        db.trackPoints.clear(),
        db.achievements.clear(),
        db.activeRun.clear(),
        db.runAreas.clear(),
      ]);
      await db.settings.bulkDelete(PROGRESS_SETTINGS);
      await db.settings.put({ key: 'startedOn', value: toDateKey(now) });
    },
  );
  try {
    localStorage.removeItem('arranque.gymDraft');
  } catch {
    /* ignore */
  }
}
