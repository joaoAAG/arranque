import { describe, expect, it } from 'vitest';
import { C25K_PLAN, PLAN_WEEKS, WEEK_TAGLINES } from '../data/c25k';
import { buildCues, nextSession, sessionStats, shortDuration, speakDuration } from './plan';

const byId = (id: string) => C25K_PLAN.find((s) => s.id === id)!;

describe('C25K plan data', () => {
  it('has 9 weeks × 3 sessions with unique ids', () => {
    expect(C25K_PLAN).toHaveLength(27);
    expect(new Set(C25K_PLAN.map((s) => s.id)).size).toBe(27);
    expect(WEEK_TAGLINES).toHaveLength(PLAN_WEEKS);
  });

  it('always starts with a 5 min warm-up and ends with a 5 min cool-down', () => {
    for (const s of C25K_PLAN) {
      expect(s.segments[0]).toEqual({ kind: 'warmup', sec: 300 });
      expect(s.segments.at(-1)).toEqual({ kind: 'cooldown', sec: 300 });
    }
  });

  it('progresses from 8×1 min to 30 min continuous', () => {
    expect(sessionStats(byId('w1d1').segments)).toMatchObject({ runIntervals: 8, longestRunSec: 60, runSec: 480 });
    expect(sessionStats(byId('w5d3').segments)).toMatchObject({ runIntervals: 1, longestRunSec: 1200 });
    expect(sessionStats(byId('w9d3').segments)).toMatchObject({ runIntervals: 1, longestRunSec: 1800, totalSec: 2400 });
  });

  it('never decreases the longest run from one week to the next', () => {
    const longestPerWeek = Array.from({ length: PLAN_WEEKS }, (_, w) =>
      Math.max(...C25K_PLAN.filter((s) => s.week === w + 1).map((s) => sessionStats(s.segments).longestRunSec)),
    );
    for (let i = 1; i < longestPerWeek.length; i++) expect(longestPerWeek[i]).toBeGreaterThanOrEqual(longestPerWeek[i - 1]!);
  });
});

describe('nextSession', () => {
  it('starts at w1d1', () => {
    expect(nextSession(C25K_PLAN, new Set())?.id).toBe('w1d1');
  });
  it('proposes the first not-yet-completed session (repeats do not move you forward)', () => {
    expect(nextSession(C25K_PLAN, new Set(['w1d1', 'w1d2']))?.id).toBe('w1d3');
  });
  it('fills gaps if a session was skipped', () => {
    expect(nextSession(C25K_PLAN, new Set(['w1d1', 'w1d3']))?.id).toBe('w1d2');
  });
  it('returns null when everything is done', () => {
    expect(nextSession(C25K_PLAN, new Set(C25K_PLAN.map((s) => s.id)))).toBeNull();
  });
});

describe('durations', () => {
  it('speaks pt-PT', () => {
    expect(speakDuration(60)).toBe('1 minuto');
    expect(speakDuration(90)).toBe('1 minuto e meio');
    expect(speakDuration(150)).toBe('2 minutos e meio');
    expect(speakDuration(1200)).toBe('20 minutos');
    expect(speakDuration(45)).toBe('45 segundos');
  });
  it('short labels use a decimal comma', () => {
    expect(shortDuration(90)).toBe('1,5 min');
    expect(shortDuration(300)).toBe('5 min');
  });
});

describe('buildCues', () => {
  it('w1d1: warm-up, 8 runs (last one flagged), walks, cool-down, finish', () => {
    const cues = buildCues(byId('w1d1').segments);
    expect(cues[0]).toMatchObject({ atSec: 0, kind: 'warmup' });
    expect(cues.filter((c) => c.kind === 'run')).toHaveLength(7);
    expect(cues.filter((c) => c.kind === 'last')).toHaveLength(1);
    expect(cues.find((c) => c.kind === 'last')!.text).toMatch(/^Último intervalo/);
    expect(cues.at(-1)).toMatchObject({ kind: 'finish', atSec: 30 * 60, text: 'Sessão concluída. Muito bem!' });
    expect(cues.find((c) => c.kind === 'run')!.text).toBe('Corre agora. 1 minuto.');
  });

  it('single continuous run has no "último intervalo"', () => {
    const cues = buildCues(byId('w9d1').segments);
    expect(cues.some((c) => c.kind === 'last')).toBe(false);
    expect(cues.filter((c) => c.kind === 'run')).toHaveLength(1);
  });

  it('includes "A meio" at half time unless it clashes with another cue', () => {
    const w9 = buildCues(byId('w9d1').segments);
    expect(w9.find((c) => c.kind === 'halfway')?.atSec).toBe(1200);

    for (const s of C25K_PLAN) {
      const cues = buildCues(s.segments);
      const half = cues.find((c) => c.kind === 'halfway');
      if (half) for (const c of cues) if (c !== half) expect(Math.abs(c.atSec - half.atSec)).toBeGreaterThanOrEqual(15);
    }
  });

  it('cues are sorted by time', () => {
    for (const s of C25K_PLAN) {
      const t = buildCues(s.segments).map((c) => c.atSec);
      expect(t).toEqual([...t].sort((a, b) => a - b));
    }
  });
});

import { describeMain } from './plan';

describe('describeMain', () => {
  const seg = (id: string) => C25K_PLAN.find((s) => s.id === id)!.segments;
  it('detects repeats', () => {
    expect(describeMain(seg('w1d1'))).toBe('8× (corre 1 min + anda 1,5 min)');
    expect(describeMain(seg('w3d1'))).toBe('2× (corre 1,5 min + anda 1,5 min + corre 3 min + anda 3 min)');
  });
  it('lists irregular sessions and single runs', () => {
    expect(describeMain(seg('w5d2'))).toBe('corre 8 min · anda 5 min · corre 8 min');
    expect(describeMain(seg('w9d1'))).toBe('corre 30 min');
  });
});
