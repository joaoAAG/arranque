import { useMemo, useState } from 'react';
import type { Exercise, MuscleGroup } from '../../db/schema';
import { GROUP_LABELS } from '../../data/exercises';
import { Chip } from '../../ui/Chip';

const GROUPS = Object.keys(GROUP_LABELS) as MuscleGroup[];

/** Case- and accent-insensitive normalisation for search. */
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function useExerciseFilter(exercises: Exercise[] | undefined) {
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return (exercises ?? []).filter(
      (e) =>
        (!group || e.group === group) &&
        (!q || normalize(e.name).includes(q) || e.muscles.some((m) => normalize(m).includes(q))),
    );
  }, [exercises, group, query]);

  const bar = (
    <>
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
    </>
  );

  return { filtered, bar };
}
