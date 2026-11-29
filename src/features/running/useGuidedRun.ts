import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../db/db';
import type { ActiveRun } from '../../db/schema';
import {
  discardActiveRun,
  finishActiveRun,
  getActiveRun,
  startActiveRun,
  updateActiveRun,
} from '../../db/runs';
import type { PlanSession } from '../../data/c25k';
import { buildCues } from '../../domain/plan';
import { dueCue, elapsedMs, pauseTimer, resumeTimer, snapshot, type TimerState } from '../../domain/intervalTimer';
import { initSpeech, speak, stopSpeech, unlockSpeech } from '../../services/speech';
import { countdownBeep, phaseBeep, unlockAudio } from '../../services/sound';
import { keepScreenOn, releaseScreen, type WakeLockStatus } from '../../services/wakeLock';

export type RunStatus =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'conflict'; other: ActiveRun }
  /** Recovered after a reload: the clock kept going, but audio needs a tap to come back. */
  | { kind: 'recovered' }
  | { kind: 'running' }
  | { kind: 'paused' }
  | { kind: 'finished'; completed: boolean; activeSec: number };

const VOICE_KEY = 'arranque.voice';
const readVoicePref = () => {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
};

/** Everything the guided session screen needs. Time is derived from timestamps on every frame. */
export function useGuidedRun(session: PlanSession) {
  const cues = useMemo(() => buildCues(session.segments), [session]);
  const [status, setStatus] = useState<RunStatus>({ kind: 'loading' });
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [voiceOn, setVoiceOn] = useState(readVoicePref);
  const [wakeLock, setWakeLock] = useState<WakeLockStatus>('off');

  const lastCueRef = useRef(-1);
  const lastBeepRef = useRef('');
  const voiceRef = useRef(voiceOn);
  voiceRef.current = voiceOn;
  const finishingRef = useRef(false);

  // ── Load / recover ────────────────────────────────────────────────────────
  useEffect(() => {
    initSpeech();
    let cancelled = false;
    void getActiveRun(db).then((active) => {
      if (cancelled) return;
      if (!active) return setStatus({ kind: 'ready' });
      if (active.planSessionId !== session.id) return setStatus({ kind: 'conflict', other: active });
      setTimer({ startedAt: active.startedAt, pausedAt: active.pausedAt, pausedTotalMs: active.pausedTotalMs });
      lastCueRef.current = active.lastCueIndex;
      setStatus(active.pausedAt !== undefined ? { kind: 'paused' } : { kind: 'recovered' });
    });
    return () => {
      cancelled = true;
    };
  }, [session.id]);

  // ── Finish ────────────────────────────────────────────────────────────────
  const finish = useCallback(
    async (completed: boolean, t: TimerState) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      const end = Date.now();
      const activeSec = elapsedMs(t, end) / 1000;
      if (!completed && activeSec < 60) {
        await discardActiveRun(db);
      } else {
        await finishActiveRun(db, { completed, activeSec, endedAt: end });
      }
      if (completed && voiceRef.current) speak('Sessão concluída. Muito bem!');
      void releaseScreen();
      setStatus({ kind: 'finished', completed, activeSec });
    },
    [],
  );

  // ── Frame loop (only while running) ───────────────────────────────────────
  const running = status.kind === 'running' || status.kind === 'recovered';
  useEffect(() => {
    if (!running || !timer || timer.pausedAt !== undefined) return;
    let raf = 0;
    let lastPaint = 0;
    const loop = () => {
      const t = Date.now();
      const elapsed = elapsedMs(timer, t) / 1000;
      const snap = snapshot(session.segments, elapsed);

      if (snap.finished) {
        void finish(true, timer);
        return;
      }

      if (status.kind === 'running') {
        // Voice cue (catches up after background: only the most relevant one is spoken).
        const { cue, lastCueIndex } = dueCue(cues, lastCueRef.current, elapsed);
        if (lastCueIndex !== lastCueRef.current) {
          lastCueRef.current = lastCueIndex;
          void updateActiveRun(db, { lastCueIndex });
        }
        if (cue && cue.kind !== 'finish') {
          if (cue.kind !== 'halfway') phaseBeep();
          if (voiceRef.current) speak(cue.text);
        }
        // 3-2-1 beeps before each segment change.
        const left = Math.ceil(snap.segmentRemainingSec);
        if (left <= 3 && left >= 1) {
          const key = `${snap.segmentIndex}:${left}`;
          if (key !== lastBeepRef.current) {
            lastBeepRef.current = key;
            countdownBeep();
          }
        }
      }

      if (t - lastPaint > 200) {
        lastPaint = t;
        setNow(t);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, timer, status.kind, session.segments, cues, finish]);

  // Repaint immediately when coming back from background.
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Release resources if the screen unmounts mid-session (the active run stays saved).
  useEffect(
    () => () => {
      stopSpeech();
      void releaseScreen();
    },
    [],
  );

  // ── Actions (all called from taps, so audio can be unlocked) ──────────────
  const unlock = (phrase: string) => {
    unlockAudio();
    if (voiceRef.current) unlockSpeech(phrase);
    void keepScreenOn(setWakeLock);
  };

  const start = async () => {
    const t0 = Date.now();
    unlock('Vamos a isso!');
    const active = await startActiveRun(db, session.id, t0);
    lastCueRef.current = -1;
    // Let "Vamos a isso" finish before the first instruction.
    setTimer({ startedAt: active.startedAt + 1500, pausedTotalMs: 0 });
    await updateActiveRun(db, { startedAt: active.startedAt + 1500 });
    setNow(Date.now());
    setStatus({ kind: 'running' });
  };

  const continueRecovered = () => {
    unlock('Estamos de volta.');
    // Re-announce the current phase on the next frame.
    lastCueRef.current = Math.max(-1, lastCueRef.current - 1);
    setStatus({ kind: 'running' });
  };

  const pause = async () => {
    if (!timer) return;
    const next = pauseTimer(timer, Date.now());
    setTimer(next);
    setStatus({ kind: 'paused' });
    stopSpeech();
    if (voiceRef.current) speak('Pausa.');
    await updateActiveRun(db, { pausedAt: next.pausedAt });
  };

  const resume = async () => {
    if (!timer) return;
    unlock('Continuamos!');
    const next = resumeTimer(timer, Date.now());
    setTimer(next);
    setStatus({ kind: 'running' });
    await updateActiveRun(db, { pausedAt: undefined, pausedTotalMs: next.pausedTotalMs });
  };

  const stopEarly = async () => {
    if (timer) await finish(false, timer);
  };

  const discardOther = async () => {
    await discardActiveRun(db);
    setStatus({ kind: 'ready' });
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    try {
      localStorage.setItem(VOICE_KEY, next ? 'on' : 'off');
    } catch {
      /* ignore */
    }
    if (!next) stopSpeech();
  };

  const snap = timer ? snapshot(session.segments, elapsedMs(timer, now) / 1000) : null;

  return {
    status,
    snap,
    voiceOn,
    wakeLock,
    actions: { start, continueRecovered, pause, resume, stopEarly, discardOther, toggleVoice },
  };
}
