import type { Segment } from '../../data/c25k';
import { PHASE } from './phase';

interface Props {
  segments: Segment[];
  /** 0..1 — draws a playhead when set. */
  progress?: number;
  size?: 'sm' | 'lg';
}

/** Horizontal timeline: each block's width is proportional to its duration. */
export function IntervalBar({ segments, progress, size = 'sm' }: Props) {
  const total = segments.reduce((a, s) => a + s.sec, 0);
  return (
    <div className={`relative flex w-full gap-[2px] ${size === 'lg' ? 'h-12' : 'h-4'}`} aria-hidden>
      {segments.map((s, i) => (
        <div
          key={i}
          className={`${PHASE[s.kind].bg} ${s.kind === 'run' ? 'stripes' : ''} first:rounded-l-full last:rounded-r-full`}
          style={{ flexGrow: s.sec / total, flexBasis: 0 }}
        />
      ))}
      {progress !== undefined && (
        <div
          className="absolute -top-2 -bottom-2 w-1 -translate-x-1/2 rounded-full bg-fg shadow-[0_0_12px_rgba(255,255,255,0.8)]"
          style={{ left: `${Math.min(100, progress * 100)}%` }}
        />
      )}
    </div>
  );
}

export function IntervalLegend() {
  return (
    <div className="flex gap-4 text-xs font-semibold uppercase tracking-wider text-muted">
      <span className="flex items-center gap-1.5">
        <span className="stripes size-3 rounded-sm bg-run" /> Correr
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-walk" /> Andar
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-walk/50" /> Aquecer / arrefecer
      </span>
    </div>
  );
}
