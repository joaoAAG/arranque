import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { MuscleGroup } from '../../db/schema';
import { EQUIPMENT_LABELS, GROUP_LABELS } from '../../data/exercises';
import { Chip } from '../../ui/Chip';

const GROUPS = Object.keys(GROUP_LABELS) as MuscleGroup[];

/** Case- and accent-insensitive normalisation for search. */
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function ExerciseLibrary() {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []);
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = norm(query.trim());
    return (exercises ?? []).filter(
      (e) =>
        (!group || e.group === group) &&
        (!q || norm(e.name).includes(q) || e.muscles.some((m) => norm(m).includes(q))),
    );
  }, [exercises, group, query]);

  return (
    <main>
      <div className="px-5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Procurar exercício ou músculo"
          className="h-12 w-full rounded-2xl bg-surface px-4 text-base text-fg placeholder:text-muted focus:outline-2 focus:outline-accent"
        />
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <Chip active={group === null} onClick={() => setGroup(null)}>
          Todos
        </Chip>
        {GROUPS.map((g) => (
          <Chip key={g} active={group === g} onClick={() => setGroup(group === g ? null : g)}>
            {GROUP_LABELS[g]}
          </Chip>
        ))}
      </div>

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
