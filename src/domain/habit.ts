/**
 * Habit maths: weeks (Mon–Sun, local), what counts as a workout, weekly goal and week streak.
 * Pure functions over plain records.
 */
import { fromDateKey, toDateKey } from './date';

export const DEFAULT_WEEKLY_GOAL = 4;
/** Walks shorter than this are kept in history but don't count for the goal. */
export const MIN_WALK_SEC = 10 * 60;

export interface HabitWorkout {
  id: string;
  type: 'gym' | 'run' | 'walk';
  date: string; // YYYY-MM-DD
  durationSec?: number;
}

export function countsTowardGoal(w: HabitWorkout): boolean {
  if (w.type === 'walk') return (w.durationSec ?? 0) >= MIN_WALK_SEC;
  return true;
}

/** Monday (YYYY-MM-DD) of the week containing `date`. */
export function weekStart(date: string): string {
  const d = fromDateKey(date);
  const dow = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  d.setDate(d.getDate() - dow);
  return toDateKey(d);
}

export function addDays(date: string, days: number): string {
  const d = fromDateKey(date);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** The 7 dates of the week starting at `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * Goal for a given week. In the very first week (user started mid-week) it is prorated:
 * e.g. starting on a Thursday (4 days left) → round(4 × 4/7) = 2. Never below 1.
 */
export function goalForWeek(monday: string, startedOn: string, goal = DEFAULT_WEEKLY_GOAL): number {
  if (weekStart(startedOn) !== monday) return goal;
  const daysLeft = 7 - ((fromDateKey(startedOn).getDay() + 6) % 7);
  return Math.max(1, Math.round((goal * daysLeft) / 7));
}

export interface WeekSummary {
  monday: string;
  count: number;
  goal: number;
  met: boolean;
  byType: Record<HabitWorkout['type'], number>;
}

/** Summaries for every week from the start week to the week of `today`, oldest first. */
export function weeklySummaries(workouts: HabitWorkout[], startedOn: string, today: string, goal = DEFAULT_WEEKLY_GOAL): WeekSummary[] {
  const first = weekStart(startedOn);
  const last = weekStart(today);
  const map = new Map<string, WeekSummary>();
  for (let m = first; m <= last; m = addDays(m, 7)) {
    const g = goalForWeek(m, startedOn, goal);
    map.set(m, { monday: m, count: 0, goal: g, met: false, byType: { gym: 0, run: 0, walk: 0 } });
  }
  for (const w of workouts) {
    if (!countsTowardGoal(w)) continue;
    const s = map.get(weekStart(w.date));
    if (!s) continue;
    s.count++;
    s.byType[w.type]++;
  }
  for (const s of map.values()) s.met = s.count >= s.goal;
  return [...map.values()];
}

/**
 * Consecutive weeks with the goal met. The current week only adds once it is met; while it
 * is still in progress it never breaks the streak.
 */
export function weekStreak(weeks: WeekSummary[]): number {
  if (weeks.length === 0) return 0;
  const current = weeks.at(-1)!;
  let streak = current.met ? 1 : 0;
  for (let i = weeks.length - 2; i >= 0; i--) {
    if (!weeks[i]!.met) break;
    streak++;
  }
  return streak;
}

export function bestStreak(weeks: WeekSummary[]): number {
  let best = 0;
  let run = 0;
  for (const w of weeks) {
    run = w.met ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}
