import { useRef, useState } from 'react';

interface Props {
  /** Big word, e.g. "Corre" or "2,35 km". */
  label: string;
  /** Secondary value, e.g. the countdown. */
  value: string;
  /** Glow the label in colour (e.g. a few seconds after a phase change). */
  glow: boolean;
  glowClass: string;
  /** Changes when the phase changes (restarts the glow animation). */
  glowKey: string | number;
  onUnlock: () => void;
}

/**
 * "Modo bolso": near-black screen (OLED pixels off ≈ almost no battery), all taps blocked.
 * Unlock by sliding the knob to the end.
 */
export function PocketMode({ label, value, glow, glowClass, glowKey, onUnlock }: Props) {
  return (
    <div
      className="fixed inset-0 z-30 flex touch-none flex-col items-center justify-between bg-black px-8 pt-[30vh] pb-[max(env(safe-area-inset-bottom),2rem)] select-none"
      role="dialog"
      aria-label="Modo bolso: ecrã bloqueado"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div key={glowKey} className="text-center">
        <p
          className={`font-display text-6xl font-extrabold uppercase transition-colors duration-[1500ms] ${
            glow ? glowClass : 'text-[#2a2a2a]'
          }`}
        >
          {label}
        </p>
        <p className="mt-1 font-display text-5xl font-extrabold tabular-nums text-[#2a2a2a]">{value}</p>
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
