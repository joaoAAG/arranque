import type { PlanSession, Segment } from '../data/c25k';

export interface SessionStats {
  totalSec: number;
  runSec: number;
  walkSec: number;
  runIntervals: number;
  longestRunSec: number;
}

export function sessionStats(segments: Segment[]): SessionStats {
  let totalSec = 0;
  let runSec = 0;
  let runIntervals = 0;
  let longestRunSec = 0;
  for (const s of segments) {
    totalSec += s.sec;
    if (s.kind === 'run') {
      runSec += s.sec;
      runIntervals++;
      longestRunSec = Math.max(longestRunSec, s.sec);
    }
  }
  return { totalSec, runSec, walkSec: totalSec - runSec, runIntervals, longestRunSec };
}

/** First session in plan order that has never been completed; null when the plan is finished. */
export function nextSession(plan: PlanSession[], completedIds: ReadonlySet<string>): PlanSession | null {
  return plan.find((s) => !completedIds.has(s.id)) ?? null;
}

/** Index of each segment's start, in seconds from session start. */
export function segmentStarts(segments: Segment[]): number[] {
  const starts: number[] = [];
  let t = 0;
  for (const s of segments) {
    starts.push(t);
    t += s.sec;
  }
  return starts;
}

/** Spoken duration in pt-PT: "1 minuto", "1 minuto e meio", "90 segundos" style kept to minutes. */
export function speakDuration(sec: number): string {
  if (sec < 60) return `${sec} segundos`;
  const whole = Math.floor(sec / 60);
  const rest = sec % 60;
  const minutes = whole === 1 ? '1 minuto' : `${whole} minutos`;
  if (rest === 0) return minutes;
  if (rest === 30) return `${minutes} e meio`;
  return `${minutes} e ${rest} segundos`;
}

/** Short visual duration: "1 min", "1,5 min", "20 min". */
export function shortDuration(sec: number): string {
  const min = sec / 60;
  return `${Number.isInteger(min) ? min : min.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} min`;
}

export type CueKind = 'warmup' | 'run' | 'walk' | 'last' | 'halfway' | 'cooldown' | 'finish';
export interface Cue {
  atSec: number;
  kind: CueKind;
  text: string;
}

/** Voice cues for a session, sorted by time. "A meio" is dropped if it would clash with another cue. */
export function buildCues(segments: Segment[]): Cue[] {
  const starts = segmentStarts(segments);
  const { totalSec } = sessionStats(segments);
  const lastRunIndex = segments.map((s) => s.kind).lastIndexOf('run');
  const cues: Cue[] = [];

  segments.forEach((s, i) => {
    const at = starts[i]!;
    switch (s.kind) {
      case 'warmup':
        cues.push({ atSec: at, kind: 'warmup', text: `Aquecimento. Anda a passo rápido durante ${speakDuration(s.sec)}.` });
        break;
      case 'run':
        cues.push(
          i === lastRunIndex && segments.filter((x) => x.kind === 'run').length > 1
            ? { atSec: at, kind: 'last', text: `Último intervalo! Corre ${speakDuration(s.sec)}.` }
            : { atSec: at, kind: 'run', text: `Corre agora. ${capitalize(speakDuration(s.sec))}.` },
        );
        break;
      case 'walk':
        cues.push({ atSec: at, kind: 'walk', text: `Anda agora. ${capitalize(speakDuration(s.sec))}.` });
        break;
      case 'cooldown':
        cues.push({ atSec: at, kind: 'cooldown', text: 'Arrefecimento. Anda devagar e respira.' });
        break;
    }
  });

  const half = Math.round(totalSec / 2);
  if (!cues.some((c) => Math.abs(c.atSec - half) < 15)) {
    cues.push({ atSec: half, kind: 'halfway', text: 'A meio! Estás a ir muito bem.' });
  }
  cues.push({ atSec: totalSec, kind: 'finish', text: 'Sessão concluída. Muito bem!' });
  return cues.sort((a, b) => a.atSec - b.atSec);
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const KIND_VERB: Record<'run' | 'walk', string> = { run: 'corre', walk: 'anda' };

/**
 * Compact pt-PT description of the main part (no warm-up/cool-down), detecting repeats:
 * "8× (corre 1 min + anda 1,5 min)", "corre 20 min", "corre 8 min · anda 5 min · corre 8 min".
 */
export function describeMain(segments: Segment[]): string {
  const main = segments.filter((s) => s.kind === 'run' || s.kind === 'walk');
  const label = (s: Segment) => `${KIND_VERB[s.kind as 'run' | 'walk']} ${shortDuration(s.sec)}`;
  const n = main.length;
  for (let unit = 1; unit <= n / 2; unit++) {
    if (n % unit !== 0) continue;
    const reps = n / unit;
    const ok = main.every((s, i) => s.kind === main[i % unit]!.kind && s.sec === main[i % unit]!.sec);
    if (ok && reps > 1) return `${reps}× (${main.slice(0, unit).map(label).join(' + ')})`;
  }
  return main.map(label).join(' · ');
}
