import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { EQUIPMENT_LABELS } from '../../data/exercises';
import { useExerciseFilter } from './useExerciseFilter';

export function ExerciseLibrary() {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []);
  const { filtered, bar } = useExerciseFilter(exercises);

  return (
    <main>
      {bar}
      <ul className="mt-4 divide-y divide-line px-5">
        {exercises === undefined && <li className="py-6 text-muted">A carregar…</li>}
        {exercises && filtered.length === 0 && <li className="py-6 text-muted">Nenhum exercício encontrado.</li>}
        {filtered.map((e) => (
          <li key={e.id}>
            <Link to={`/gym/exercises/${e.id}`} className="flex min-h-16 items-center justify-between gap-3 py-3 active:opacity-70">
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{e.name}</p>
                <p className="truncate text-sm text-muted">{e.muscles.join(' · ')}</p>
              </div>
              <span className="shrink-0 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-muted">
                {EQUIPMENT_LABELS[e.equipment]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
