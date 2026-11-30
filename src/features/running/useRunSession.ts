import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../db/db';
import type { ActiveRun, Feeling } from '../../db/schema';
import { discardActiveRun, finishActiveRun, getActiveRun, startActiveRun, updateActiveRun } from '../../db/runs';
import type { PlanSession } from '../../data/c25k';
import { buildCues } from '../../domain/plan';
import { dueCue, elapsedMs, pauseTimer, resumeTimer, snapshot, type TimerState } from '../../domain/intervalTimer';
import { averagePace, speakPace } from '../../domain/geo';
import { initSpeech, speak, stopSpeech, unlockSpeech } from '../../services/speech';
import { countdownBeep, phaseBeep, unlockAudio } from '../../services/sound';
import { applyAudioMode } from '../../services/audioSession';
import { keepScreenOn, releaseScreen, type WakeLockStatus } from '../../services/wakeLock';
import { useGpsTracker } from './useGpsTracker';

export type RunStatus =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'conflict'; other: ActiveRun }
  /** Recovered after a reload: the clock kept going, but audio needs a tap to come back. */
  | { kind: 'recovered' }
  | { kind: 'running' }
  | { kind: 'paused' }
  | { kind: 'finished'; completed: boolean; activeSec: number; workoutId: string | null; hasBefore: boolean };

const VOICE_KEY = 'arranque.voice';
const readVoicePref = () => {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
};

interface Options {
  /** Guided Couch to 5K session; omit for a free run/walk. */
  session?: PlanSession;
  activity: 'run' | 'walk';
}

/**
 * State machine for a run/walk session. Time is derived from timestamps on every frame,
 * GPS is recorded while running, and everything is persisted so iOS killing the app loses nothing.
 */
export function useRunSession({ session, activity }: Options) {
  const segments = session?.segments;
  const cues = useMemo(() => (segments ? buildCues(segments) : []), [segments]);
  const [status, setStatus] = useState<RunStatus>({ kind: 'loading' });
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [seg, setSeg] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [voiceOn, setVoiceOn] = useState(readVoicePref);
  const [wakeLock, setWakeLock] = useState<WakeLockStatus>('off');

  const lastCueRef = useRef(-1);
  const lastBeepRef = useRef('');
  const lastKmRef = useRef(0);
  const voiceRef = useRef(voiceOn);
  voiceRef.current = voiceOn;
  const finishingRef = useRef(false);

  const tracking = status.kind === 'running' || status.kind === 'recovered';
  const gps = useGpsTracker(runId, tracking, seg);

  const matches = useCallback(
    (a: ActiveRun) => (session ? a.planSessionId === session.id : !a.planSessionId && (a.activity ?? 'run') === activity),
    [session, activity],
  );

  // ── Load / recover ────────────────────────────────────────────────────────
  useEffect(() => {
    initSpeech();
    let cancelled = false;
    void getActiveRun(db).then((active) => {
      if (cancelled) return;
      if (!active) return setStatus({ kind: 'ready' });
      if (!matches(active)) return setStatus({ kind: 'conflict', other: active });
      setTimer({ startedAt: active.startedAt, pausedAt: active.pausedAt, pausedTotalMs: active.pausedTotalMs });
      setRunId(active.workoutId);
      setSeg(active.gpsSeg ?? 0);
      lastCueRef.current = active.lastCueIndex;
      setStatus(active.pausedAt !== undefined ? { kind: 'paused' } : { kind: 'recovered' });
    });
    return () => {
      cancelled = true;
    };
  }, [matches]);

  // ── Finish ────────────────────────────────────────────────────────────────
  const flushRef = useRef(gps.flush);
  flushRef.current = gps.flush;
  const finish = useCallback(async (completed: boolean, t: TimerState) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const end = Date.now();
    const activeSec = elapsedMs(t, end) / 1000;
    let workoutId: string | null = null;
    const hasBefore = !!(await getActiveRun(db))?.feelingBefore;
    // Stop GPS first so the last buffered points get written.
    setStatus({ kind: 'loading' });
    await flushRef.current();
    if (activeSec < 60) {
      await discardActiveRun(db);
    } else {
      workoutId = await finishActiveRun(db, { completed, activeSec, endedAt: end });
    }
    if (completed && voiceRef.current) speak('Sessão concluída. Muito bem!');
    void releaseScreen();
    setStatus({ kind: 'finished', completed, activeSec, workoutId, hasBefore });
  }, []);

  // ── Frame loop ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!tracking || !timer || timer.pausedAt !== undefined) return;
    let raf = 0;
    let lastPaint = 0;
    const loop = () => {
      const t = Date.now();
      const elapsed = elapsedMs(timer, t) / 1000;

      if (segments) {
        const snap = snapshot(segments, elapsed);
        if (snap.finished) {
          void finish(true, timer);
          return;
        }
        if (status.kind === 'running') {
          const { cue, lastCueIndex } = dueCue(cues, lastCueRef.current, elapsed);
          if (lastCueIndex !== lastCueRef.current) {
            lastCueRef.current = lastCueIndex;
            void updateActiveRun(db, { lastCueIndex });
          }
          if (cue && cue.kind !== 'finish') {
            if (cue.kind !== 'halfway') phaseBeep();
            if (voiceRef.current) speak(cue.text);
          }
          const left = Math.ceil(snap.segmentRemainingSec);
          if (left <= 3 && left >= 1) {
            const key = `${snap.segmentIndex}:${left}`;
            if (key !== lastBeepRef.current) {
              lastBeepRef.current = key;
              countdownBeep();
            }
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
  }, [tracking, timer, status.kind, segments, cues, finish]);

  // Free sessions: announce every kilometre with the average pace.
  useEffect(() => {
    if (segments || !timer) return;
    const km = Math.floor(gps.distanceM / 1000);
    if (status.kind !== 'running') {
      // Recovering/paused: never announce kilometres already done.
      lastKmRef.current = Math.max(lastKmRef.current, km);
      return;
    }
    if (km > lastKmRef.current) {
      lastKmRef.current = km;
      const pace = averagePace(gps.distanceM, elapsedMs(timer, Date.now()) / 1000);
      phaseBeep();
      if (voiceRef.current) {
        speak(`${km === 1 ? '1 quilómetro' : `${km} quilómetros`}. ${pace ? `Ritmo médio: ${speakPace(pace)}.` : ''}`);
      }
    }
  }, [gps.distanceM, segments, status.kind, timer]);

  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(
    () => () => {
      stopSpeech();
      void releaseScreen();
    },
    [],
  );

  // ── Actions (called from taps so iOS lets audio start) ────────────────────
  const unlock = (phrase: string) => {
    applyAudioMode(); // mix with / duck / pause Spotify, as chosen
    unlockAudio();
    if (voiceRef.current) unlockSpeech(phrase);
    void keepScreenOn(setWakeLock);
  };

  const start = async (feelingBefore?: Feeling) => {
    const t0 = Date.now();
    unlock(segments ? 'Vamos a isso!' : activity === 'walk' ? 'Boa caminhada!' : 'Boa corrida!');
    const lead = segments ? 1500 : 0; // let the first phrase finish before the first cue
    const active = await startActiveRun(db, session?.id, t0 + lead, activity, feelingBefore);
    lastCueRef.current = -1;
    lastKmRef.current = 0;
    setRunId(active.workoutId);
    setSeg(0);
    setTimer({ startedAt: active.startedAt, pausedTotalMs: 0 });
    setNow(Date.now());
    setStatus({ kind: 'running' });
  };

  const continueRecovered = () => {
    unlock('Estamos de volta.');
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
    const nextSeg = seg + 1; // don't count distance moved while paused
    setTimer(next);
    setSeg(nextSeg);
    setStatus({ kind: 'running' });
    await updateActiveRun(db, { pausedAt: undefined, pausedTotalMs: next.pausedTotalMs, gpsSeg: nextSeg });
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

  const elapsedSec = timer ? elapsedMs(timer, now) / 1000 : 0;
  const snap = timer && segments ? snapshot(segments, elapsedSec) : null;

  return {
    status,
    snap,
    elapsedSec,
    gps,
    voiceOn,
    wakeLock,
    actions: { start, continueRecovered, pause, resume, stopEarly, discardOther, toggleVoice },
  };
}
