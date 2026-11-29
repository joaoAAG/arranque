import { useMemo } from 'react';

const PIECES = ['🎉', '✨', '🏃', '💚', '⭐', '🔥', '🎊'];

/** Lightweight emoji confetti burst (pure CSS, no canvas). */
export function Confetti({ count = 36 }: { count?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        char: PIECES[i % PIECES.length],
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        duration: 2.2 + Math.random() * 1.6,
        size: 18 + Math.random() * 18,
        drift: (Math.random() - 0.5) * 120,
      })),
    [count],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {bits.map((b) => (
        <span
          key={b.id}
          className="absolute -top-10 animate-[confetti_var(--d)_ease-in_var(--delay)_forwards] opacity-0"
          style={
            {
              left: `${b.left}%`,
              fontSize: b.size,
              '--d': `${b.duration}s`,
              '--delay': `${b.delay}s`,
              '--drift': `${b.drift}px`,
            } as React.CSSProperties
          }
        >
          {b.char}
        </span>
      ))}
    </div>
  );
}
