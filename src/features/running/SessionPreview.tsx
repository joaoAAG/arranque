import { useEffect, useRef, useState } from 'react';
import type { Segment } from '../../data/c25k';
import { snapshot } from '../../domain/intervalTimer';
import { IntervalBar } from './IntervalBar';
import { PHASE } from './phase';

const PREVIEW_MS = 9000;

/** Fast-forward animation of a session: the whole thing in ~9 s, playhead + phase label. */
export function SessionPreview({ segments }: { segments: Segment[] }) {
  const [progress, setProgress] = useState<number | null>(null);
  const raf = useRef(0);

  const play = () => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / PREVIEW_MS);
      setProgress(p);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const total = segments.reduce((a, s) => a + s.sec, 0);
  const snap = progress === null ? null : snapshot(segments, progress * total);
  const phase = snap?.segment ? PHASE[snap.segment.kind] : null;

  return (
    <div>
      <div className="mb-3 flex h-10 items-center justify-between">
        {phase ? (
          <span key={snap!.segmentIndex} className={`animate-[fade_200ms] font-display text-3xl font-extrabold uppercase ${phase.text}`}>
            <span className="inline-block animate-[wiggle_300ms_ease-in-out_infinite]">{phase.emoji}</span> {phase.label}
          </span>
        ) : snap?.finished ? (
          <span className="animate-[fade_200ms] font-display text-3xl font-extrabold uppercase text-accent">🎉 Concluída!</span>
        ) : (
          <span className="text-sm text-muted">Vê a sessão em 9 segundos</span>
        )}
        <button
          type="button"
          onClick={play}
          className="h-10 rounded-full bg-surface-2 px-4 text-sm font-semibold active:bg-line"
        >
          {progress === null ? '▶ Pré-visualizar' : '↻ Outra vez'}
        </button>
      </div>
      <IntervalBar segments={segments} size="lg" progress={progress ?? undefined} />
    </div>
  );
}
