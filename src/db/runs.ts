import type { ArranqueDB } from './db';
import { newId } from './db';
import { C25K_PLAN } from '../data/c25k';
import { sessionStats } from '../domain/plan';
import { fromDateKey } from '../domain/date';

export interface PlanCompletion {
  workoutId: string;
  date: string;
  manual: boolean;
}

/** All completions per plan session id, newest first. */
export async function planCompletions(db: ArranqueDB): Promise<Map<string, PlanCompletion[]>> {
  const runs = await db.runs.where('kind').equals('plan').filter((r) => r.planCompleted === true).toArray();
  const workouts = await db.workouts.bulkGet(runs.map((r) => r.workoutId));
  const map = new Map<string, PlanCompletion[]>();
  runs.forEach((r, i) => {
    const w = workouts[i];
    if (!w || !r.planSessionId) return;
    const list = map.get(r.planSessionId) ?? [];
    list.push({ workoutId: w.id, date: w.date, manual: r.gpsQuality === 'none' && r.distanceM === 0 });
    map.set(r.planSessionId, list);
  });
  for (const list of map.values()) list.sort((a, b) => b.date.localeCompare(a.date));
  return map;
}

/** "Já fiz esta sessão sem a app" — counts for the plan and the weekly goal, no GPS data. */
export async function logManualPlanRun(db: ArranqueDB, planSessionId: string, date: string, now = Date.now()): Promise<string> {
  const session = C25K_PLAN.find((s) => s.id === planSessionId);
  if (!session) throw new Error(`Unknown plan session ${planSessionId}`);
  const stats = sessionStats(session.segments);
  const startedAt = fromDateKey(date).getTime() + 12 * 3600_000; // midday placeholder
  const id = newId();
  await db.transaction('rw', db.workouts, db.runs, async () => {
    await db.workouts.add({
      id,
      type: 'run',
      date,
      startedAt,
      endedAt: startedAt + stats.totalSec * 1000,
      durationSec: stats.totalSec,
      createdAt: now,
      updatedAt: now,
    });
    await db.runs.add({
      workoutId: id,
      kind: 'plan',
      planSessionId,
      planCompleted: true,
      distanceM: 0,
      movingSec: stats.totalSec,
      gpsQuality: 'none',
    });
  });
  return id;
}
