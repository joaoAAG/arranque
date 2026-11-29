import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { formatDayLabel, formatMinutes } from '../../domain/date';
import { formatDistance, formatPace } from '../../domain/geo';
import { loadRunHistory } from './runHistoryData';

export function RunHistory() {
  const rows = useLiveQuery(() => loadRunHistory(db), []);
  if (!rows) return null;

  if (rows.length === 0) {
    return (
      <main className="px-5">
        <p className="rounded-3xl bg-surface p-5 text-muted">Ainda sem corridas. A primeira é a mais difícil (e a mais importante). 👟</p>
      </main>
    );
  }

  const totalM = rows.reduce((a, { r }) => a + (r?.distanceM ?? 0), 0);

  return (
    <main className="px-5">
      <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-muted">
        {rows.length} {rows.length === 1 ? 'sessão' : 'sessões'}
        {totalM > 0 && ` · ${formatDistance(totalM)} no total`}
      </p>
      <ul className="divide-y divide-line">
        {rows.map(({ w, r, title, emoji }) => (
          <li key={w.id}>
            <Link to={`/running/history/${w.id}`} className="flex min-h-16 items-center gap-4 py-3 active:opacity-70">
              <span className="text-2xl" aria-hidden>
                {emoji}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-semibold">{title}</span>
                <span className="block truncate text-sm text-muted">
                  {formatDayLabel(w.date)}
                  {w.durationSec ? ` · ${formatMinutes(w.durationSec)}` : ''}
                  {r?.manual ? ' · sem app' : ''}
                </span>
              </span>
              {r && r.distanceM > 0 && (
                <span className="shrink-0 text-right">
                  <span className="block font-display text-2xl font-extrabold">{formatDistance(r.distanceM)}</span>
                  <span className="block text-xs text-muted">{formatPace(r.avgPaceSecPerKm)} /km</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
