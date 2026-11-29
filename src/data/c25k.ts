/**
 * Couch to 5K — 9 weeks × 3 sessions, from couch to 30 min of continuous running.
 * Every session: 5 min brisk-walk warm-up + main part + 5 min walk cool-down.
 * Edit freely; keep session ids stable ('w<week>d<day>') because history references them.
 */
export type SegmentKind = 'warmup' | 'run' | 'walk' | 'cooldown';
export interface Segment {
  kind: SegmentKind;
  sec: number;
}
export interface PlanSession {
  id: string;
  week: number;
  day: 1 | 2 | 3;
  title: string;
  segments: Segment[];
}

const m = (min: number) => Math.round(min * 60);
const run = (min: number): Segment => ({ kind: 'run', sec: m(min) });
const walk = (min: number): Segment => ({ kind: 'walk', sec: m(min) });
const WARMUP: Segment = { kind: 'warmup', sec: m(5) };
const COOLDOWN: Segment = { kind: 'cooldown', sec: m(5) };
const times = (n: number, ...s: Segment[]): Segment[] => Array.from({ length: n }, () => s).flat();
const same3 = (main: Segment[]): Segment[][] => [main, main, main];

/** Main part of each session (between warm-up and cool-down), [day1, day2, day3]. */
const WEEKS: Segment[][][] = [
  /* W1 */ same3(times(8, run(1), walk(1.5))),
  /* W2 */ same3(times(6, run(1.5), walk(2))),
  /* W3 */ same3(times(2, run(1.5), walk(1.5), run(3), walk(3))),
  /* W4 */ same3([run(3), walk(1.5), run(5), walk(2.5), run(3), walk(1.5), run(5)]),
  /* W5 */ [
    [run(5), walk(3), run(5), walk(3), run(5)],
    [run(8), walk(5), run(8)],
    [run(20)],
  ],
  /* W6 */ [
    [run(5), walk(3), run(8), walk(3), run(5)],
    [run(10), walk(3), run(10)],
    [run(25)],
  ],
  /* W7 */ same3([run(25)]),
  /* W8 */ same3([run(28)]),
  /* W9 */ same3([run(30)]),
];

/** Fun, encouraging one-liners per week (pt-PT). */
export const WEEK_TAGLINES: string[] = [
  'Do sofá para a rua',
  'O corpo começa a perceber',
  'Já não é sorte, é treino',
  'Blocos de 5 minutos? Bora.',
  'A semana do salto: 20 minutos!',
  'Mais tempo, mais calma',
  '25 minutos e a sorrir',
  'Já cheira a 5K',
  'Reta final: 30 minutos!',
];

export const C25K_PLAN: PlanSession[] = WEEKS.flatMap((days, wi) =>
  days.map((main, di) => ({
    id: `w${wi + 1}d${di + 1}`,
    week: wi + 1,
    day: (di + 1) as 1 | 2 | 3,
    title: `Semana ${wi + 1} · Sessão ${di + 1}`,
    segments: [WARMUP, ...main, COOLDOWN],
  })),
);

export const PLAN_WEEKS = WEEKS.length;
