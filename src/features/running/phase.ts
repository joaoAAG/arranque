import type { SegmentKind } from '../../data/c25k';

/** Visual identity of each phase. Tailwind classes must stay literal for the scanner. */
export const PHASE: Record<SegmentKind, { label: string; emoji: string; bg: string; text: string }> = {
  warmup: { label: 'Aquecer', emoji: '🚶', bg: 'bg-walk/50', text: 'text-walk' },
  run: { label: 'Corre', emoji: '🏃', bg: 'bg-run', text: 'text-run' },
  walk: { label: 'Anda', emoji: '🚶', bg: 'bg-walk', text: 'text-walk' },
  cooldown: { label: 'Arrefecer', emoji: '🧘', bg: 'bg-walk/50', text: 'text-walk' },
};
