import type { ArranqueDB } from '../../db/db';
import type { Run, Workout } from '../../db/schema';
import { C25K_PLAN } from '../../data/c25k';

export interface RunRow {
  w: Workout;
  r?: Run;
  title: string;
  emoji: string;
}

export function describeRun(w: Workout, r?: Run): { title: string; emoji: string } {
  if (r?.kind === 'plan') {
    const s = C25K_PLAN.find((p) => p.id === r.planSessionId);
    const name = s ? `Semana ${s.week} · Sessão ${s.day}` : 'Sessão do plano';
    return { title: r.planCompleted ? name : `${name} (incompleta)`, emoji: '🏃' };
  }
  return w.type === 'walk' ? { title: 'Caminhada', emoji: '🚶' } : { title: 'Corrida livre', emoji: '🏃' };
}

export async function loadRunHistory(db: ArranqueDB): Promise<RunRow[]> {
  const workouts = (await db.workouts.where('type').anyOf('run', 'walk').toArray()).sort(
    (a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt,
  );
  const runs = await db.runs.bulkGet(workouts.map((w) => w.id));
  return workouts.map((w, i) => {
    const r = runs[i] ?? undefined;
    return { w, r, ...describeRun(w, r) };
  });
}
