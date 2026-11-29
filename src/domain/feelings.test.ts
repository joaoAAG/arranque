import { describe, expect, it } from 'vitest';
import { averageLift, formatLift, weeklyFeeling, type FeelingWorkout } from './feelings';
import type { Scale } from '../db/schema';

const f = (energy: number, mood: number) => ({ energy: energy as Scale, mood: mood as Scale });

const ws: FeelingWorkout[] = [
  { date: '2026-11-30', feelingBefore: f(2, 3), feelingAfter: f(4, 5) },
  { date: '2026-12-02', feelingBefore: f(3, 3), feelingAfter: f(3, 4) },
  { date: '2026-12-08', feelingAfter: f(5, 5) }, // after only
  { date: '2026-12-09' },
];

describe('feelings', () => {
  it('lift uses only workouts with both before and after', () => {
    expect(averageLift(ws)).toEqual({ n: 2, energy: 1, mood: 1.5 });
    expect(averageLift([])).toEqual({ n: 0, energy: null, mood: null });
  });

  it('weekly averages, nulls for empty weeks', () => {
    const pts = weeklyFeeling(ws, ['2026-11-30', '2026-12-07', '2026-12-14'], 'mood');
    expect(pts[0]).toEqual({ monday: '2026-11-30', before: 3, after: 4.5 });
    expect(pts[1]).toEqual({ monday: '2026-12-07', before: null, after: 5 });
    expect(pts[2]).toEqual({ monday: '2026-12-14', before: null, after: null });
  });

  it('formats the lift', () => {
    expect(formatLift(1.24)).toBe('+1,2');
    expect(formatLift(-0.3)).toBe('−0,3');
    expect(formatLift(0.02)).toBe('0');
  });
});
