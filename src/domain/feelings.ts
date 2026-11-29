/** "Como me senti": scales, averages and the before→after lift. Pure. */
import type { Feeling } from '../db/schema';
import { weekStart } from './habit';

export const ENERGY = [
  { v: 1, emoji: '🪫', label: 'Sem energia' },
  { v: 2, emoji: '😴', label: 'Cansado' },
  { v: 3, emoji: '😐', label: 'Normal' },
  { v: 4, emoji: '🙂', label: 'Com energia' },
  { v: 5, emoji: '⚡', label: 'A mil' },
] as const;

export const MOOD = [
  { v: 1, emoji: '😞', label: 'Em baixo' },
  { v: 2, emoji: '🙁', label: 'Meh' },
  { v: 3, emoji: '😐', label: 'Normal' },
  { v: 4, emoji: '🙂', label: 'Bem' },
  { v: 5, emoji: '😄', label: 'Ótimo' },
] as const;

export interface FeelingWorkout {
  date: string;
  feelingBefore?: Feeling;
  feelingAfter?: Feeling;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export interface Lift {
  /** Workouts with both before and after. */
  n: number;
  energy: number | null;
  mood: number | null;
}

/** Average change after − before, only over workouts with both. */
export function averageLift(ws: FeelingWorkout[]): Lift {
  const both = ws.filter((w) => w.feelingBefore && w.feelingAfter);
  return {
    n: both.length,
    energy: mean(both.map((w) => w.feelingAfter!.energy - w.feelingBefore!.energy)),
    mood: mean(both.map((w) => w.feelingAfter!.mood - w.feelingBefore!.mood)),
  };
}

export interface FeelingPoint {
  monday: string;
  before: number | null;
  after: number | null;
}

/** Weekly averages of one dimension (energy or mood), before and after, for the given weeks. */
export function weeklyFeeling(ws: FeelingWorkout[], mondays: string[], key: 'energy' | 'mood'): FeelingPoint[] {
  return mondays.map((m) => {
    const inWeek = ws.filter((w) => weekStart(w.date) === m);
    return {
      monday: m,
      before: mean(inWeek.flatMap((w) => (w.feelingBefore ? [w.feelingBefore[key]] : []))),
      after: mean(inWeek.flatMap((w) => (w.feelingAfter ? [w.feelingAfter[key]] : []))),
    };
  });
}

/** "+1,2" / "−0,3" / "0" with a pt-PT decimal comma. */
export function formatLift(x: number): string {
  const r = Math.round(x * 10) / 10;
  if (r === 0) return '0';
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toLocaleString('pt-PT', { maximumFractionDigits: 1 })}`;
}
