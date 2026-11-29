import { describe, expect, it } from 'vitest';
import { addDays, bestStreak, countsTowardGoal, goalForWeek, weekDays, weekStart, weekStreak, weeklySummaries, type HabitWorkout } from './habit';
import { ACHIEVEMENTS, computeStats, computeXp, levelFor, levelThreshold, unlockedAchievements, XP } from './progress';

let n = 0;
const w = (date: string, type: HabitWorkout['type'] = 'gym', durationSec = 1800): HabitWorkout => ({ id: `w${n++}`, date, type, durationSec });

describe('weeks', () => {
  it('weeks start on Monday (local)', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // Sunday → previous Monday
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(weekStart('2026-12-03')).toBe('2026-11-30');
    expect(weekDays('2026-11-30')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  });

  it('crosses month and year boundaries', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  });
});

describe('what counts', () => {
  it('walks need 10 minutes; gym and runs always count', () => {
    expect(countsTowardGoal(w('2026-11-30', 'walk', 9 * 60))).toBe(false);
    expect(countsTowardGoal(w('2026-11-30', 'walk', 10 * 60))).toBe(true);
    expect(countsTowardGoal(w('2026-11-30', 'run', 120))).toBe(true);
    expect(countsTowardGoal(w('2026-11-30', 'gym', 0))).toBe(true);
  });
});

describe('weekly goal', () => {
  it('first week is prorated (Thursday start → 2), later weeks use the full goal', () => {
    expect(goalForWeek('2026-11-30', '2026-12-03')).toBe(2);
    expect(goalForWeek('2026-11-30', '2026-11-30')).toBe(4); // Monday start: full
    expect(goalForWeek('2026-11-23', '2026-11-29')).toBe(1); // Sunday start: at least 1
    expect(goalForWeek('2026-12-07', '2026-12-03')).toBe(4);
  });

  it('any day counts; missing days does not matter, only the week total', () => {
    const weeks = weeklySummaries(
      [w('2026-11-30'), w('2026-11-30', 'run'), w('2026-12-06', 'walk', 900), w('2026-12-06')],
      '2026-11-30',
      '2026-12-06',
    );
    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ count: 4, goal: 4, met: true, byType: { gym: 2, run: 1, walk: 1 } });
  });

  it('short walks are ignored for the goal', () => {
    const [week] = weeklySummaries([w('2026-11-30', 'walk', 300)], '2026-11-30', '2026-11-30');
    expect(week!.count).toBe(0);
  });
});

describe('week streak', () => {
  const four = (monday: string) => [0, 1, 2, 3].map((d) => w(addDays(monday, d)));

  it('counts consecutive met weeks; the current week in progress never breaks it', () => {
    const ws = [...four('2026-11-30'), ...four('2026-12-07'), w('2026-12-14')];
    const weeks = weeklySummaries(ws, '2026-11-30', '2026-12-15');
    expect(weekStreak(weeks)).toBe(2); // current week (1/4) still in progress
  });

  it('includes the current week once met', () => {
    const ws = [...four('2026-11-30'), ...four('2026-12-07')];
    expect(weekStreak(weeklySummaries(ws, '2026-11-30', '2026-12-10'))).toBe(2);
  });

  it('a missed past week resets it', () => {
    const ws = [...four('2026-11-30'), w('2026-12-07'), ...four('2026-12-14')];
    const weeks = weeklySummaries(ws, '2026-11-30', '2026-12-20');
    expect(weekStreak(weeks)).toBe(1);
    expect(bestStreak(weeks)).toBe(1);
  });

  it('empty history', () => {
    expect(weekStreak(weeklySummaries([], '2026-11-30', '2026-12-01'))).toBe(0);
  });
});

describe('XP rewards consistency', () => {
  const base = { planDone: new Set<string>(), totalDistanceM: 0, startedOn: '2026-11-30', today: '2026-12-06' };

  it('one point-source per training day: two workouts the same day = one day', () => {
    const s = computeStats({ ...base, workouts: [w('2026-11-30'), w('2026-11-30', 'run')] });
    expect(s.trainingDays).toBe(1);
  });

  it('a 20-min walk and a 90-min session are worth the same', () => {
    const a = computeXp(computeStats({ ...base, workouts: [w('2026-11-30', 'walk', 20 * 60)] }));
    const b = computeXp(computeStats({ ...base, workouts: [w('2026-11-30', 'gym', 90 * 60)] }));
    expect(a.trainingDays).toBe(b.trainingDays);
  });

  it('a full first week: 4 days + week + streak + achievements', () => {
    const s = computeStats({ ...base, workouts: [0, 1, 2, 3].map((d) => w(addDays('2026-11-30', d))) });
    const xp = computeXp(s);
    expect(xp.trainingDays).toBe(4 * XP.trainingDay);
    expect(xp.weeksMet).toBe(XP.weekMet);
    expect(xp.streaks).toBe(XP.streakPerWeek);
    expect(unlockedAchievements(s).map((a) => a.id)).toEqual(['first-workout', 'first-week']);
    expect(xp.total).toBe(40 + 50 + 10 + 2 * XP.achievement);
  });

  it('streak bonus grows per week and is capped', () => {
    const ws = Array.from({ length: 12 }, (_, k) => [0, 1, 2, 3].map((d) => w(addDays(addDays('2026-11-30', 7 * k), d)))).flat();
    const s = computeStats({ ...base, workouts: ws, today: '2027-02-21' });
    expect(s.bestStreak).toBe(12);
    // 10+20+…+100 (weeks 1-10) + 100 + 100 (capped)
    expect(computeXp(s).streaks).toBe(550 + 200);
  });

  it('coming back after a missed week is rewarded, not punished', () => {
    const s = computeStats({ ...base, workouts: [w('2026-11-30'), w('2026-12-14')], today: '2026-12-15' });
    expect(s.comebacks).toBe(1);
    expect(computeXp(s).comebacks).toBe(XP.comeback);
    expect(unlockedAchievements(s).some((a) => a.id === 'comeback')).toBe(true);
  });

  it('feelings before + after give a small bonus', () => {
    const s = computeStats({ ...base, workouts: [{ ...w('2026-11-30'), feelings: true }] });
    expect(computeXp(s).feelings).toBe(XP.feelings);
  });
});

describe('achievements from the plan', () => {
  const base = { workouts: [w('2026-11-30', 'run')], totalDistanceM: 0, startedOn: '2026-11-30', today: '2026-11-30' };
  it('5 minutes running unlocks with week 4, 20 minutes with w5d3, C25K with w9d3', () => {
    const ids = (done: string[]) => unlockedAchievements(computeStats({ ...base, planDone: new Set(done) })).map((a) => a.id);
    expect(ids(['w3d3'])).not.toContain('run-5min');
    expect(ids(['w4d1'])).toContain('run-5min');
    expect(ids(['w5d3'])).toContain('run-20min');
    expect(ids(['w9d3'])).toContain('c25k');
  });
  it('ids are unique', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});

describe('levels', () => {
  it('thresholds 0, 100, 300, 600, 1000', () => {
    expect([1, 2, 3, 4, 5].map(levelThreshold)).toEqual([0, 100, 300, 600, 1000]);
  });
  it('levelFor', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, name: 'Arranque', xpIntoLevel: 0, xpForNext: 100 });
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100)).toMatchObject({ level: 2, name: 'Em Movimento', xpIntoLevel: 0, xpForNext: 200 });
    expect(levelFor(450)).toMatchObject({ level: 3, progress: 0.5 });
    expect(levelFor(1_000_000).name).toMatch(/Nível|Maratonista/);
  });
});
