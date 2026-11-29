import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteWorkout } from '../../db/gym';
import { loadTrackPoints } from '../../db/runs';
import { formatDayLabel } from '../../domain/date';
import { formatDistance, formatPace } from '../../domain/geo';
import { formatClock } from '../../domain/intervalTimer';
import { PageHeader } from '../../ui/PageHeader';
import { BigButton } from '../../ui/BigButton';
import { RouteMap } from './RouteMap';
import { describeRun } from './runHistoryData';

export function RunDetail() {
  const { workoutId = '' } = useParams();
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const [w, r, points] = await Promise.all([db.workouts.get(workoutId), db.runs.get(workoutId), loadTrackPoints(db, workoutId)]);
    return { w, r, points };
  }, [workoutId]);

  if (!data) return null;
  const { w, r, points } = data;
  if (!w) return <PageHeader back title="Registo apagado" />;
  const { title } = describeRun(w, r);
  const started = new Date(w.startedAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });

  const remove = async () => {
    if (!window.confirm('Apagar este registo e o percurso? Deixa de contar para a meta e para o plano.')) return;
    await deleteWorkout(db, w.id);
    navigate('/running/history', { replace: true });
  };

  return (
    <>
      <PageHeader back subtitle={`${formatDayLabel(w.date)}${r?.manual ? '' : ` · ${started}`}`} title={title} />
      <main className="space-y-4 px-5">
        {!r?.manual && <RouteMap points={points} className="h-72" />}

        <div className="grid grid-cols-3 gap-2">
          <Stat label="Distância" value={r && r.distanceM > 0 ? formatDistance(r.distanceM) : '—'} />
          <Stat label="Tempo" value={w.durationSec ? formatClock(w.durationSec) : '—'} />
          <Stat label="Ritmo /km" value={formatPace(r?.avgPaceSecPerKm)} />
        </div>

        {r?.manual && <p className="rounded-2xl bg-surface p-4 text-muted">Marcada como feita sem a app: não há tempo real nem percurso.</p>}
        {r?.gpsQuality === 'partial' && (
          <p className="rounded-2xl bg-walk/10 p-4 text-sm text-walk">
            ⚠️ O GPS teve falhas (ecrã bloqueado ou sinal fraco). A distância pode estar abaixo da real.
          </p>
        )}
        {r && !r.manual && r.gpsQuality === 'none' && (
          <p className="rounded-2xl bg-surface p-4 text-sm text-muted">Sem dados de GPS nesta sessão.</p>
        )}

        <BigButton variant="ghost" onClick={remove} className="text-danger">
          Apagar registo
        </BigButton>
      </main>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface px-3 py-3">
      <p className="font-display text-2xl font-extrabold whitespace-nowrap tabular-nums">{value}</p>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
    </div>
  );
}
