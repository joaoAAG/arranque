/** Local calendar day as 'YYYY-MM-DD' (not UTC — a 23:30 workout belongs to that day). */
export function toDateKey(d: Date | number): string {
  const date = typeof d === 'number' ? new Date(d) : d;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parses 'YYYY-MM-DD' as local midnight. */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

const longFmt = new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });

/** "hoje", "ontem" or e.g. "sexta-feira, 27 de novembro". */
export function formatDayLabel(key: string, now: Date = new Date()): string {
  const today = toDateKey(now);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (key === today) return 'Hoje';
  if (key === toDateKey(y)) return 'Ontem';
  const s = longFmt.format(fromDateKey(key));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Whole minutes, at least 1, e.g. "45 min". */
export function formatMinutes(sec: number): string {
  return `${Math.max(1, Math.round(sec / 60))} min`;
}
