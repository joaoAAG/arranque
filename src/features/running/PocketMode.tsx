import { useRef, useState } from 'react';
import type { SegmentKind } from '../../data/c25k';
import { formatClock } from '../../domain/intervalTimer';

const WORD: Record<SegmentKind, string> = { warmup: 'Aquece', run: 'Corre', walk: 'Anda', cooldown: 'Arrefece' };
const GLOW: Record<SegmentKind, string> = {
  warmup: 'text-walk/60',
  run: 'text-run/70',
  walk: 'text-walk/70',
  cooldown: 'text-walk/60',
};

interface Props {
  kind: SegmentKind;
  segmentIndex: number;
  segmentElapsedSec: number;
  segmentRemainingSec: number;
  onUnlock: () => void;
}

/**
 * "Modo bolso": near-black screen (OLED pixels off ≈ almost no battery), all taps blocked.
 * The phase glows for a few seconds after each change, then fades to a dim grey.
 */
export function PocketMode({ kind, segmentIndex, segmentElapsedSec, segmentRemainingSec, onUnlock }: Props) {
  const glowing = segmentElapsedSec < 4;
  return (
    <div
      className="fixed inset-0 z-30 flex touch-none flex-col items-center justify-between bg-black px-8 pt-[30vh] pb-[max(env(safe-area-inset-bottom),2rem)] select-none"
      role="dialog"
      aria-label="Modo bolso: ecrã bloqueado"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div key={segmentIndex} className="text-center">
        <p
          className={`font-display text-6xl font-extrabold uppercase transition-colors duration-[1500ms] ${
            glowing ? GLOW[kind] : 'text-[#2a2a2a]'
          }`}
        >
          {WORD[kind]}
        </p>
        <p className="mt-1 font-display text-5xl font-extrabold tabular-nums text-[#2a2a2a]">{formatClock(segmentRemainingSec)}</p>
      </div>
      <SlideToUnlock onUnlock={onUnlock} />
    </div>
  );
}

function SlideToUnlock({ onUnlock }: { onUnlock: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const origin = useRef<number | null>(null);
  const [x, setX] = useState(0);
  const KNOB = 64;

  const max = () => (track.current?.clientWidth ?? 300) - KNOB - 8;

  return (
    <div ref={track} className="relative h-[72px] w-full max-w-sm rounded-full border border-[#1f1f1f] bg-[#0b0b0b] p-1">
      <span className="absolute inset-0 flex items-center justify-center pl-16 text-sm font-semibold tracking-wider text-[#3a3a3a] uppercase">
        Desliza para desbloquear
      </span>
      <button
        type="button"
        aria-label="Desbloquear (desliza para a direita)"
        className={`relative flex size-16 items-center justify-center rounded-full bg-[#1c1c1c] text-2xl text-[#5a5a5a] ${
          origin.current === null ? 'transition-transform duration-300' : ''
        }`}
        style={{ transform: `translateX(${x}px)` }}
        onPointerDown={(e) => {
          origin.current = e.clientX - x;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (origin.current === null) return;
          setX(Math.min(max(), Math.max(0, e.clientX - origin.current)));
        }}
        onPointerUp={() => {
          origin.current = null;
          if (x >= max() * 0.85) onUnlock();
          setX(0);
        }}
        onPointerCancel={() => {
          origin.current = null;
          setX(0);
        }}
        onKeyDown={(e) => e.key === 'Enter' && onUnlock()}
      >
        ➜
      </button>
    </div>
  );
}
