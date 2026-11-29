import type { Segment } from '../data/c25k';
import type { Cue } from './plan';

/**
 * Timestamp-based timer: the truth is (startedAt, pausedAt, pausedTotalMs) + the wall clock.
 * Nothing accumulates in setInterval, so returning from background / a reload recovers exactly.
 */
export interface TimerState {
  startedAt: number;
  pausedAt?: number;
  pausedTotalMs: number;
}

export function startTimer(now: number): TimerState {
  return { startedAt: now, pausedTotalMs: 0 };
}

export function pauseTimer(s: TimerState, now: number): TimerState {
  return s.pausedAt !== undefined ? s : { ...s, pausedAt: now };
}

export function resumeTimer(s: TimerState, now: number): TimerState {
  if (s.pausedAt === undefined) return s;
  return { startedAt: s.startedAt, pausedTotalMs: s.pausedTotalMs + (now - s.pausedAt) };
}

export function elapsedMs(s: TimerState, now: number): number {
  const end = s.pausedAt ?? now;
  return Math.max(0, end - s.startedAt - s.pausedTotalMs);
}

export interface TimerSnapshot {
  elapsedSec: number;
  totalSec: number;
  /** -1 once finished. */
  segmentIndex: number;
  segment: Segment | null;
  segmentElapsedSec: number;
  segmentRemainingSec: number;
  totalRemainingSec: number;
  progress: number;
  finished: boolean;
}

export function snapshot(segments: Segment[], elapsed: number): TimerSnapshot {
  const totalSec = segments.reduce((a, s) => a + s.sec, 0);
  const elapsedSec = Math.min(elapsed, totalSec);
  let t = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    if (elapsedSec < t + seg.sec) {
      return {
        elapsedSec,
        totalSec,
        segmentIndex: i,
        segment: seg,
        segmentElapsedSec: elapsedSec - t,
        segmentRemainingSec: t + seg.sec - elapsedSec,
        totalRemainingSec: totalSec - elapsedSec,
        progress: totalSec ? elapsedSec / totalSec : 1,
        finished: false,
      };
    }
    t += seg.sec;
  }
  return {
    elapsedSec,
    totalSec,
    segmentIndex: -1,
    segment: null,
    segmentElapsedSec: 0,
    segmentRemainingSec: 0,
    totalRemainingSec: 0,
    progress: 1,
    finished: true,
  };
}

/**
 * Which cue to announce now. If several were missed (app was in background), only the most
 * recent phase instruction is spoken — no machine-gun of stale instructions.
 */
export function dueCue(cues: Cue[], lastCueIndex: number, elapsedSec: number): { cue: Cue | null; lastCueIndex: number } {
  let idx = lastCueIndex;
  while (idx + 1 < cues.length && cues[idx + 1]!.atSec <= elapsedSec) idx++;
  if (idx === lastCueIndex) return { cue: null, lastCueIndex };
  // Several missed: the current phase matters more than a stale "A meio".
  let pick = idx;
  if (idx - lastCueIndex > 1) {
    for (let i = idx; i > lastCueIndex; i--) {
      if (cues[i]!.kind !== 'halfway') {
        pick = i;
        break;
      }
    }
  }
  return { cue: cues[pick]!, lastCueIndex: idx };
}

/** "mm:ss" */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
