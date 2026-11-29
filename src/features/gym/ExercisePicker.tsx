import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { useExerciseFilter } from './useExerciseFilter';
import { BigButton } from '../../ui/BigButton';

interface Props {
  selected: string[];
  onToggle: (exerciseId: string) => void;
  onClose: () => void;
}

/** Full-screen sheet to pick exercises from the library. */
export function ExercisePicker({ selected, onToggle, onClose }: Props) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []);
  const { filtered, bar } = useExerciseFilter(exercises);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-bg" role="dialog" aria-label="Escolher exercícios">
      <div className="pt-safe px-5 pb-3">
        <h2 className="font-display text-4xl font-extrabold uppercase">Exercícios</h2>
        <p className="text-muted">{selected.length} selecionados</p>
      </div>
      {bar}
      <ul className="mt-3 flex-1 divide-y divide-line overflow-y-auto px-5">
        {filtered.map((e) => {
          const on = selected.includes(e.id);
          return (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => onToggle(e.id)}
                aria-pressed={on}
                className="flex min-h-16 w-full items-center gap-4 py-3 text-left active:opacity-70"
              >
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg border-2 text-lg font-bold ${
                    on ? 'border-accent bg-accent text-accent-ink' : 'border-line'
                  }`}
                >
                  {on ? '✓' : ''}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-lg font-semibold">{e.name}</span>
                  <span className="block truncate text-sm text-muted">{e.muscles.join(' · ')}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="pb-safe border-t border-line px-5 pt-3">
        <BigButton onClick={onClose} className="mb-3">
          Feito
        </BigButton>
      </div>
    </div>
  );
}
