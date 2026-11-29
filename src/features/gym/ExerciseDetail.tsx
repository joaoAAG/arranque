import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { EQUIPMENT_LABELS, GROUP_LABELS } from '../../data/exercises';
import { PageHeader } from '../../ui/PageHeader';
import { Card } from '../../ui/Card';

export function ExerciseDetail() {
  const { id } = useParams();
  const exercise = useLiveQuery(() => (id ? db.exercises.get(id) : undefined), [id]);

  if (exercise === undefined) {
    return <PageHeader back title="…" />;
  }

  return (
    <>
      <PageHeader back subtitle={`${GROUP_LABELS[exercise.group]} · ${EQUIPMENT_LABELS[exercise.equipment]}`} title={exercise.name} />
      <main className="space-y-4 px-5">
        <Card>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Como fazer</h2>
          <p className="mt-2 text-lg leading-relaxed">{exercise.description}</p>
        </Card>
        <Card>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Músculos trabalhados</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {exercise.muscles.map((m) => (
              <span key={m} className="rounded-full bg-gym/15 px-3 py-1 text-sm font-semibold text-gym">
                {m}
              </span>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Erros comuns</h2>
          <ul className="mt-2 space-y-2">
            {exercise.commonMistakes.map((m) => (
              <li key={m} className="flex gap-3 text-base">
                <span aria-hidden className="text-danger">✕</span>
                {m}
              </li>
            ))}
          </ul>
        </Card>
      </main>
    </>
  );
}
