import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { formatDayLabel, formatMinutes } from '../../domain/date';

export function GymHistory() {
  const rows = useLiveQuery(async () => {
    const workouts = await db.workouts.where('type').equals('gym').reverse().sortBy('date');
    const sessions = new Map((await db.gymSessions.toArray()).map((s) => [s.workoutId, s]));
    return workouts.map((w) => ({ w, s: sessions.get(w.id) }));
  }, []);

  if (rows === undefined) return null;

  if (rows.length === 0) {
    return (
      <main className="px-5">
        <p className="rounded-3xl bg-surface p-5 text-muted">
          Ainda sem treinos registados. Quando terminares o primeiro, aparece aqui. 🏁
        </p>
      </main>
    );
  }

  return (
    <main className="px-5">
      <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-muted">
        {rows.length} {rows.length === 1 ? 'ida' : 'idas'} ao ginásio
      </p>
      <ul className="divide-y divide-line">
        {rows.map(({ w, s }) => {
          const total = s?.exercises.length ?? 0;
          const done = s?.exercises.filter((e) => e.done).length ?? 0;
          return (
            <li key={w.id}>
              <Link to={`/gym/history/${w.id}`} className="flex min-h-16 items-center gap-4 py-3 active:opacity-70">
                <span className="size-3 shrink-0 rounded-full bg-gym" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-semibold">{s?.templateName ?? 'Ginásio'}</span>
                  <span className="block truncate text-sm text-muted">
                    {formatDayLabel(w.date)}
                    {w.durationSec ? ` · ${formatMinutes(w.durationSec)}` : ''}
                  </span>
                </span>
                {total > 0 && done > 0 && (
                  <span className="shrink-0 text-sm font-semibold text-muted">
                    {done}/{total}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
