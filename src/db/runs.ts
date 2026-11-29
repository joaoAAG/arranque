import type { ArranqueDB } from './db';
import { newId } from './db';
import { C25K_PLAN } from '../data/c25k';
import { sessionStats } from '../domain/plan';
import { personalFactor } from '../domain/estimate';
import { fromDateKey, toDateKey } from '../domain/date';
import type { ActiveRun, Feeling } from './schema';
import { averagePace, gpsQuality, trackFromPoints, type GeoPoint } from '../domain/geo';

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
    list.push({ workoutId: w.id, date: w.date, manual: r.manual === true });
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
      manual: true,
    });
  });
  return id;
}

// ── Guided session lifecycle ────────────────────────────────────────────────

/** Starts (or replaces) the in-progress guided run. Persisted so it survives the app being killed. */
export async function startActiveRun(
  db: ArranqueDB,
  planSessionId: string | undefined,
  now = Date.now(),
  activity: 'run' | 'walk' = 'run',
  feelingBefore?: Feeling,
): Promise<ActiveRun> {
  const active: ActiveRun = {
    id: 'current',
    workoutId: newId(),
    planSessionId,
    ...(feelingBefore ? { feelingBefore } : {}),
    activity: planSessionId ? 'run' : activity,
    gpsSeg: 0,
    startedAt: now,
    pausedTotalMs: 0,
    lastCueIndex: -1,
  };
  await db.activeRun.put(active);
  return active;
}

export async function getActiveRun(db: ArranqueDB): Promise<ActiveRun | undefined> {
  return db.activeRun.get('current');
}

export async function updateActiveRun(db: ArranqueDB, patch: Partial<Omit<ActiveRun, 'id'>>): Promise<void> {
  const current = await db.activeRun.get('current');
  if (!current) return;
  // Dexie update() can't unset fields, so write the whole row (pausedAt may become undefined).
  await db.activeRun.put({ ...current, ...patch });
}

export async function discardActiveRun(db: ArranqueDB): Promise<void> {
  await db.transaction('rw', db.activeRun, db.trackPoints, async () => {
    const active = await db.activeRun.get('current');
    if (active) await db.trackPoints.where('runId').equals(active.workoutId).delete();
    await db.activeRun.delete('current');
  });
}

export async function saveTrackPoints(db: ArranqueDB, runId: string, points: GeoPoint[]): Promise<void> {
  if (points.length === 0) return;
  await db.trackPoints.bulkAdd(points.map((p) => ({ runId, t: p.t, lat: p.lat, lng: p.lng, acc: p.acc, alt: p.alt, seg: p.seg })));
}

export async function loadTrackPoints(db: ArranqueDB, runId: string): Promise<GeoPoint[]> {
  return db.trackPoints.where('[runId+t]').between([runId, -Infinity], [runId, Infinity]).toArray();
}

/**
 * Persists the finished guided run as a Workout + Run and clears the active row.
 * `completed` = reached the end of the plan session (advances the plan).
 */
export async function finishActiveRun(
  db: ArranqueDB,
  opts: { completed: boolean; activeSec: number; endedAt: number },
): Promise<string | null> {
  return db.transaction('rw', [db.activeRun, db.workouts, db.runs, db.trackPoints], async () => {
    const active = await db.activeRun.get('current');
    if (!active) return null;
    const activeSec = Math.max(0, Math.round(opts.activeSec));
    const track = trackFromPoints(await loadTrackPoints(db, active.workoutId));
    const quality = gpsQuality(track, activeSec);
    const distanceM = quality === 'none' ? 0 : Math.round(track.distanceM);
    await db.workouts.add({
      id: active.workoutId,
      type: active.activity === 'walk' ? 'walk' : 'run',
      date: toDateKey(active.startedAt),
      startedAt: active.startedAt,
      endedAt: opts.endedAt,
      durationSec: activeSec,
      ...(active.feelingBefore ? { feelingBefore: active.feelingBefore } : {}),
      createdAt: opts.endedAt,
      updatedAt: opts.endedAt,
    });
    await db.runs.add({
      workoutId: active.workoutId,
      kind: active.planSessionId ? 'plan' : 'free',
      planSessionId: active.planSessionId,
      planCompleted: active.planSessionId ? opts.completed : undefined,
      distanceM,
      movingSec: activeSec,
      avgPaceSecPerKm: averagePace(distanceM, activeSec),
      gpsQuality: quality,
    });
    await db.activeRun.delete('current');
    return active.workoutId;
  });
}

/** Personal pace factor from the last 5 completed plan sessions with good GPS. */
export async function loadPaceFactor(db: ArranqueDB): Promise<number | null> {
  const runs = await db.runs
    .where('kind')
    .equals('plan')
    .filter((r) => r.planCompleted === true && r.gpsQuality === 'good' && r.distanceM > 0)
    .toArray();
  const workouts = await db.workouts.bulkGet(runs.map((r) => r.workoutId));
  const samples = runs
    .map((r, i) => ({ r, w: workouts[i] }))
    .filter((x) => x.w)
    .sort((a, b) => b.w!.startedAt - a.w!.startedAt)
    .slice(0, 5)
    .flatMap(({ r }) => {
      const s = C25K_PLAN.find((p) => p.id === r.planSessionId);
      return s ? [{ segments: s.segments, distanceM: r.distanceM }] : [];
    });
  return personalFactor(samples);
}
