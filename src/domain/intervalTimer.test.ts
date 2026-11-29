import { describe, expect, it } from 'vitest';
import { dueCue, elapsedMs, formatClock, pauseTimer, resumeTimer, snapshot, startTimer } from './intervalTimer';
import { buildCues } from './plan';
import type { Segment } from '../data/c25k';

const SEGS: Segment[] = [
  { kind: 'warmup', sec: 300 },
  { kind: 'run', sec: 60 },
  { kind: 'walk', sec: 90 },
  { kind: 'run', sec: 60 },
  { kind: 'cooldown', sec: 300 },
];
const T0 = 1_700_000_000_000;

describe('timer state', () => {
  it('measures elapsed time from timestamps', () => {
    const s = startTimer(T0);
    expect(elapsedMs(s, T0 + 12_345)).toBe(12_345);
  });

  it('pause freezes time; resume excludes the paused span', () => {
    let s = startTimer(T0);
    s = pauseTimer(s, T0 + 10_000);
    expect(elapsedMs(s, T0 + 60_000)).toBe(10_000);
    s = resumeTimer(s, T0 + 60_000);
    expect(elapsedMs(s, T0 + 65_000)).toBe(15_000);
    s = pauseTimer(pauseTimer(s, T0 + 70_000), T0 + 80_000); // double pause is a no-op
    s = resumeTimer(s, T0 + 100_000);
    expect(elapsedMs(s, T0 + 100_000)).toBe(20_000);
  });

  it('recovers after a long background gap (no drift, no setInterval)', () => {
    const s = startTimer(T0);
    // phone locked for 7 minutes — on return the snapshot is exactly where it should be
    const snap = snapshot(SEGS, elapsedMs(s, T0 + 7 * 60_000) / 1000);
    expect(snap.segmentIndex).toBe(2); // walking
    expect(snap.segmentElapsedSec).toBe(60);
    expect(snap.segmentRemainingSec).toBe(30);
  });

  it('never goes negative if the clock moves backwards', () => {
    expect(elapsedMs(startTimer(T0), T0 - 5000)).toBe(0);
  });
});

describe('snapshot', () => {
  it('finds the right segment at boundaries', () => {
    expect(snapshot(SEGS, 0)).toMatchObject({ segmentIndex: 0, segmentRemainingSec: 300 });
    expect(snapshot(SEGS, 299.9).segmentIndex).toBe(0);
    expect(snapshot(SEGS, 300)).toMatchObject({ segmentIndex: 1, segment: { kind: 'run' } });
    expect(snapshot(SEGS, 810 - 0.1).segmentIndex).toBe(4);
  });

  it('is finished at or after the end', () => {
    expect(snapshot(SEGS, 810)).toMatchObject({ finished: true, segmentIndex: -1, progress: 1, totalRemainingSec: 0 });
    expect(snapshot(SEGS, 5000).elapsedSec).toBe(810);
  });

  it('reports progress', () => {
    expect(snapshot(SEGS, 405).progress).toBeCloseTo(0.5);
  });
});

describe('dueCue', () => {
  const cues = buildCues(SEGS);

  it('fires the first cue at 0', () => {
    const r = dueCue(cues, -1, 0);
    expect(r.cue?.kind).toBe('warmup');
    expect(r.lastCueIndex).toBe(0);
  });

  it('does not repeat a cue', () => {
    expect(dueCue(cues, 0, 100).cue).toBeNull();
  });

  it('after a background gap, only announces the most recent missed cue', () => {
    // last cue spoken: warm-up. App comes back at 7:00, during the walk.
    const r = dueCue(cues, 0, 420);
    expect(r.cue?.kind).toBe('walk');
    // every missed cue (incl. "A meio") is consumed so nothing is spoken late
    expect(cues[r.lastCueIndex]?.kind).toBe('halfway');
  });

  it('announces finish at the end', () => {
    const r = dueCue(cues, cues.length - 2, 810);
    expect(r.cue?.kind).toBe('finish');
  });
});

describe('formatClock', () => {
  it('formats mm:ss rounding up partial seconds', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(59.2)).toBe('01:00');
    expect(formatClock(605)).toBe('10:05');
  });
});

describe('dueCue edge cases', () => {
  const cues = buildCues(SEGS);
  it('speaks "A meio" when it is the only new cue', () => {
    const halfIdx = cues.findIndex((c) => c.kind === 'halfway');
    const r = dueCue(cues, halfIdx - 1, cues[halfIdx]!.atSec);
    expect(r.cue?.kind).toBe('halfway');
  });
});
