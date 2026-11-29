import type { Segment } from '../data/c25k';

/** Typical beginner speeds (m/s): jog ~7:30/km, brisk walk ~11:00/km. */
export const DEFAULT_RUN_MS = 1000 / 450;
export const DEFAULT_WALK_MS = 1000 / 660;

/** Expected distance of a session in metres; `factor` personalises it (1 = default speeds). */
export function estimateDistanceM(segments: Segment[], factor = 1): number {
  let m = 0;
  for (const s of segments) m += s.sec * (s.kind === 'run' ? DEFAULT_RUN_MS : DEFAULT_WALK_MS);
  return m * factor;
}

export interface FactorSample {
  segments: Segment[];
  distanceM: number;
}

/**
 * Personal factor from recent sessions measured with good GPS: mean of actual/estimated,
 * clamped to a sane range. Null until there are at least 2 samples.
 */
export function personalFactor(samples: FactorSample[]): number | null {
  const ratios = samples
    .map((s) => {
      const est = estimateDistanceM(s.segments);
      return est > 0 && s.distanceM > 0 ? s.distanceM / est : null;
    })
    .filter((r): r is number => r !== null);
  if (ratios.length < 2) return null;
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  return Math.min(1.6, Math.max(0.6, mean));
}

/** "≈ 3,4 km" */
export function formatKmApprox(m: number): string {
  return `≈ ${(m / 1000).toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}
