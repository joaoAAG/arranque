/**
 * XP, levels and achievements. XP rewards CONSISTENCY (showing up, weeks met, streaks,
 * coming back) — never intensity: a 20-minute walk and a 60-minute session are worth the same.
 */
import { C25K_PLAN } from '../data/c25k';
import { sessionStats } from './plan';
import { countsTowardGoal, weeklySummaries, type HabitWorkout, type WeekSummary } from './habit';

export const XP = {
  trainingDay: 10,
  weekMet: 50,
  streakPerWeek: 10,
  streakCap: 100,
  comeback: 20,
  feelings: 2,
  achievement: 25,
} as const;

export interface ProgressWorkout extends HabitWorkout {
  /** Logged both "before" and "after" feelings. */
  feelings?: boolean;
}

export interface ProgressInput {
  workouts: ProgressWorkout[];
  /** Plan session ids completed at least once. */
  planDone: ReadonlySet<string>;
  totalDistanceM: number;
  startedOn: string;
  today: string;
  goal?: number;
}

export interface ProgressStats {
  weeks: WeekSummary[];
  workouts: number;
  gym: number;
  runs: number;
  trainingDays: number;
  weeksMet: number;
  bestStreak: number;
  comebacks: number;
  feelings: number;
  longestPlanRunSec: number;
  distanceKm: number;
  planDone: ReadonlySet<string>;
}

export function computeStats(input: ProgressInput): ProgressStats {
  const counting = input.workouts.filter(countsTowardGoal);
  const weeks = weeklySummaries(input.workouts, input.startedOn, input.today, input.goal);
  let best = 0;
  let run = 0;
  let comebacks = 0;
  let seenAny = false;
  weeks.forEach((w, i) => {
    run = w.met ? run + 1 : 0;
    best = Math.max(best, run);
    // Coming back after a week with nothing (and having trained before).
    if (w.count > 0 && i > 0 && weeks[i - 1]!.count === 0 && seenAny) comebacks++;
    if (w.count > 0) seenAny = true;
  });
  let longest = 0;
  for (const id of input.planDone) {
    const s = C25K_PLAN.find((p) => p.id === id);
    if (s) longest = Math.max(longest, sessionStats(s.segments).longestRunSec);
  }
  return {
    weeks,
    workouts: counting.length,
    gym: counting.filter((w) => w.type === 'gym').length,
    runs: counting.filter((w) => w.type === 'run').length,
    trainingDays: new Set(counting.map((w) => w.date)).size,
    weeksMet: weeks.filter((w) => w.met).length,
    bestStreak: best,
    comebacks,
    feelings: input.workouts.filter((w) => w.feelings).length,
    longestPlanRunSec: longest,
    distanceKm: input.totalDistanceM / 1000,
    planDone: input.planDone,
  };
}

// ── Achievements ──────────────────────────────────────────────────────────

export interface AchievementDef {
  id: string;
  emoji: string;
  title: string;
  hint: string;
  test: (s: ProgressStats) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-workout', emoji: '🏁', title: 'Primeiro treino', hint: 'Regista o teu primeiro treino.', test: (s) => s.workouts >= 1 },
  { id: 'first-run', emoji: '👟', title: 'Primeira corrida', hint: 'Faz uma sessão de corrida.', test: (s) => s.runs >= 1 },
  { id: 'first-week', emoji: '📅', title: 'Primeira semana completa', hint: 'Cumpre a meta semanal.', test: (s) => s.weeksMet >= 1 },
  { id: 'run-5min', emoji: '⏱️', title: 'Primeiros 5 min a correr seguidos', hint: 'Completa uma sessão com 5 minutos a correr.', test: (s) => s.longestPlanRunSec >= 300 },
  { id: 'comeback', emoji: '💪', title: 'Voltei!', hint: 'Volta a treinar depois de uma semana parado.', test: (s) => s.comebacks >= 1 },
  { id: 'gym-10', emoji: '🏋️', title: '10 idas ao ginásio', hint: 'Vai 10 vezes ao ginásio.', test: (s) => s.gym >= 10 },
  { id: 'streak-4', emoji: '🔥', title: '4 semanas seguidas', hint: 'Cumpre a meta 4 semanas seguidas.', test: (s) => s.bestStreak >= 4 },
  { id: 'run-20min', emoji: '🚀', title: '20 minutos a correr', hint: 'Completa a Semana 5 · Sessão 3.', test: (s) => s.longestPlanRunSec >= 1200 },
  { id: 'workouts-25', emoji: '⭐', title: '25 treinos', hint: 'Chega aos 25 treinos.', test: (s) => s.workouts >= 25 },
  { id: 'km-25', emoji: '🛣️', title: '25 km percorridos', hint: 'Soma 25 km com GPS.', test: (s) => s.distanceKm >= 25 },
  { id: 'streak-8', emoji: '🔥', title: '8 semanas seguidas', hint: 'Cumpre a meta 8 semanas seguidas.', test: (s) => s.bestStreak >= 8 },
  { id: 'gym-25', emoji: '🦾', title: '25 idas ao ginásio', hint: 'Vai 25 vezes ao ginásio.', test: (s) => s.gym >= 25 },
  { id: 'workouts-50', emoji: '🌟', title: '50 treinos', hint: 'Chega aos 50 treinos.', test: (s) => s.workouts >= 50 },
  { id: 'c25k', emoji: '🏆', title: 'Couch to 5K concluído', hint: 'Completa a Semana 9 · Sessão 3.', test: (s) => s.planDone.has('w9d3') },
  { id: 'streak-12', emoji: '👑', title: '12 semanas seguidas', hint: 'Cumpre a meta 12 semanas seguidas.', test: (s) => s.bestStreak >= 12 },
  { id: 'km-100', emoji: '🌍', title: '100 km percorridos', hint: 'Soma 100 km com GPS.', test: (s) => s.distanceKm >= 100 },
  { id: 'workouts-100', emoji: '💯', title: '100 treinos', hint: 'Chega aos 100 treinos.', test: (s) => s.workouts >= 100 },
];

export function unlockedAchievements(s: ProgressStats): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => a.test(s));
}

// ── XP & levels ───────────────────────────────────────────────────────────

export interface XpBreakdown {
  trainingDays: number;
  weeksMet: number;
  streaks: number;
  comebacks: number;
  feelings: number;
  achievements: number;
  total: number;
}

export function computeXp(s: ProgressStats): XpBreakdown {
  let streaks = 0;
  let run = 0;
  for (const w of s.weeks) {
    run = w.met ? run + 1 : 0;
    if (w.met) streaks += Math.min(XP.streakCap, run * XP.streakPerWeek);
  }
  const parts = {
    trainingDays: s.trainingDays * XP.trainingDay,
    weeksMet: s.weeksMet * XP.weekMet,
    streaks,
    comebacks: s.comebacks * XP.comeback,
    feelings: s.feelings * XP.feelings,
    achievements: unlockedAchievements(s).length * XP.achievement,
  };
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

const LEVEL_NAMES = ['Arranque', 'Em Movimento', 'Ritmo', 'Constância', 'Hábito', 'Imparável', 'Lenda do Bairro', 'Maratonista de Sofá Reformado'];

/** XP needed to reach level n: 0, 100, 300, 600, 1000, … (100·n(n−1)/2). */
export const levelThreshold = (n: number) => (100 * n * (n - 1)) / 2;

export interface LevelInfo {
  level: number;
  name: string;
  xpIntoLevel: number;
  xpForNext: number;
  progress: number;
}

export function levelFor(xp: number): LevelInfo {
  let level = 1;
  while (xp >= levelThreshold(level + 1)) level++;
  const base = levelThreshold(level);
  const next = levelThreshold(level + 1);
  return {
    level,
    name: LEVEL_NAMES[level - 1] ?? `Nível ${level}`,
    xpIntoLevel: xp - base,
    xpForNext: next - base,
    progress: (xp - base) / (next - base),
  };
}
