import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteWorkout } from '../../db/gym';
import { loadTrackPoints } from '../../db/runs';
import { getRunAreas } from '../../db/areas';
import type { RunAreas } from '../../db/schema';
import { formatDayLabel } from '../../domain/date';
import { formatDistance, formatPace } from '../../domain/geo';
import { formatClock } from '../../domain/intervalTimer';
import { PageHeader } from '../../ui/PageHeader';
import { BigButton } from '../../ui/BigButton';
import { FeelingsEditor } from '../../ui/FeelingsEditor';
import { buildGpx } from '../../domain/gpx';
import { saveFile } from '../../services/share';
import { RouteMap } from './RouteMap';
import { describeRun } from './runHistoryData';

export function RunDetail() {
  const { workoutId = '' } = useParams();
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const [w, r, points] = await Promise.all([db.workouts.get(workoutId), db.runs.get(workoutId), loadTrackPoints(db, workoutId)]);
    return { w, r, points };
  }, [workoutId]);

  const areas = useRunAreas(workoutId, data?.points);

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
        {!r?.manual && <RouteMap points={points} areas={areas.data?.areas} className="h-80" />}
        {points.length >= 2 && (
          <div className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3">
            <span className="flex items-center gap-2 text-sm text-muted">
              <span className="size-3 rounded-sm bg-[#2f9e44]" /> Zonas verdes
            </span>
            <span className="font-display text-2xl font-extrabold">
              {areas.data
                ? `🌳 ${Math.round(areas.data.greenShare * 100)}%`
                : areas.state === 'error'
                  ? '—'
                  : '…'}
              <span className="ml-1 text-sm font-semibold text-muted">
                {areas.data ? 'do percurso' : areas.state === 'error' ? 'sem ligação' : 'a carregar'}
              </span>
            </span>
          </div>
        )}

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

        {points.length >= 2 && (
          <BigButton
            variant="secondary"
            onClick={() => void saveFile(`arranque-${w.date}-${title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.gpx`, buildGpx(`${title} · ${w.date}`, points), 'application/gpx+xml')}
          >
            Exportar GPX
          </BigButton>
        )}
        <FeelingsEditor workout={w} />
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

/** Loads (cached) green/water areas for this run; fetches once from OpenStreetMap if needed. */
function useRunAreas(workoutId: string, points: import('../../domain/geo').GeoPoint[] | undefined) {
  const [data, setData] = useState<RunAreas | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  useEffect(() => {
    if (!points || points.length < 2) return;
    const ctrl = new AbortController();
    setState('loading');
    getRunAreas(db, workoutId, points, ctrl.signal)
      .then((d) => {
        setData(d);
        setState('idle');
      })
      .catch(() => !ctrl.signal.aborted && setState('error'));
    return () => ctrl.abort();
  }, [workoutId, points]);
  return { data, state };
}
