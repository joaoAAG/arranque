import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteWorkout } from '../../db/gym';
import { formatDayLabel, formatMinutes } from '../../domain/date';
import { PageHeader } from '../../ui/PageHeader';
import { BigButton } from '../../ui/BigButton';
import { Card } from '../../ui/Card';
import { FeelingsEditor } from '../../ui/FeelingsEditor';

export function GymHistoryDetail() {
  const { workoutId = '' } = useParams();
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const [w, s, exercises] = await Promise.all([
      db.workouts.get(workoutId),
      db.gymSessions.get(workoutId),
      db.exercises.toArray(),
    ]);
    return { w, s, names: new Map(exercises.map((e) => [e.id, e.name])) };
  }, [workoutId]);

  if (!data) return null;
  const { w, s, names } = data;
  if (!w) {
    return <PageHeader back title="Registo apagado" />;
  }

  const remove = async () => {
    if (!window.confirm('Apagar este registo? Deixa de contar para a meta semanal.')) return;
    await deleteWorkout(db, w.id);
    navigate('/gym/history', { replace: true });
  };

  return (
    <>
      <PageHeader back subtitle={formatDayLabel(w.date)} title={s?.templateName ?? 'Ginásio'} />
      <main className="space-y-4 px-5">
        {w.durationSec !== undefined && (
          <Card>
            <p className="text-sm font-semibold uppercase tracking-widest text-muted">Duração</p>
            <p className="font-display text-5xl font-extrabold">{formatMinutes(w.durationSec)}</p>
          </Card>
        )}
        {s && s.exercises.length > 0 && (
          <Card>
            <p className="text-sm font-semibold uppercase tracking-widest text-muted">Exercícios</p>
            <ul className="mt-2 space-y-2">
              {s.exercises.map((e) => (
                <li key={e.exerciseId} className="flex items-center gap-3 text-lg">
                  <span className={e.done ? 'text-accent' : 'text-muted'}>{e.done ? '✓' : '–'}</span>
                  <span className={e.done ? '' : 'text-muted'}>{names.get(e.exerciseId) ?? e.exerciseId}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <FeelingsEditor workout={w} />
        <BigButton variant="ghost" onClick={remove} className="text-danger">
          Apagar registo
        </BigButton>
      </main>
    </>
  );
}
