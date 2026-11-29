import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteWorkout } from '../../db/gym';
import { getActiveRun, logManualPlanRun, planCompletions } from '../../db/runs';
import { C25K_PLAN, PLAN_WEEKS, WEEK_TAGLINES, type PlanSession } from '../../data/c25k';
import { describeMain, nextSession, sessionStats } from '../../domain/plan';
import { PageHeader } from '../../ui/PageHeader';
import { useToast } from '../../ui/Toast';
import { IntervalBar } from './IntervalBar';
import { SessionSheet } from './SessionSheet';
import { TrailMap } from './TrailMap';

const PEP_TALKS = [
  'Devagar também é correr. 🐢',
  'O objetivo hoje é só acabar. O ritmo vem depois.',
  'Se conseguires falar enquanto corres, estás no ritmo certo.',
  'Ninguém se arrepende de um treino feito.',
  'Uma sessão de cada vez. O sofá aguenta-se sem ti.',
  'Cansado? Repete a sessão. Não há pressa nenhuma.',
  'Hoje és mais rápido do que quem ficou em casa. 😎',
];

export function RunningPage() {
  const completions = useLiveQuery(() => planCompletions(db), []);
  const [selected, setSelected] = useState<PlanSession | null>(null);
  const toast = useToast();
  const navigate = useNavigate();
  const active = useLiveQuery(() => getActiveRun(db), []);

  const completed = useMemo(() => new Set(completions?.keys() ?? []), [completions]);
  const next = nextSession(C25K_PLAN, completed);
  const runMinutes = useMemo(() => {
    let sec = 0;
    for (const [id, list] of completions ?? []) {
      const s = C25K_PLAN.find((p) => p.id === id);
      if (s) sec += sessionStats(s.segments).runSec * list.length;
    }
    return Math.round(sec / 60);
  }, [completions]);
  const pep = PEP_TALKS[new Date().getDate() % PEP_TALKS.length]!;

  const start = (s: PlanSession) => {
    setSelected(null);
    navigate(`/running/session/${s.id}`);
  };
  const activeSession = active?.planSessionId ? C25K_PLAN.find((s) => s.id === active.planSessionId) : undefined;

  if (!completions) return <PageHeader subtitle="Couch to 5K" title="Running" />;

  return (
    <>
      <PageHeader subtitle="Couch to 5K" title="Running" />
      <main className="space-y-5 px-5">
        {activeSession && (
          <button
            type="button"
            onClick={() => navigate(`/running/session/${activeSession.id}`)}
            className="flex w-full items-center gap-3 rounded-2xl border-2 border-accent bg-accent/10 p-4 text-left active:scale-[0.99]"
          >
            <span className="size-3 shrink-0 animate-[pulse-ring_1.2s_ease-out_infinite] rounded-full bg-accent" />
            <span className="flex-1">
              <span className="block font-display text-2xl font-extrabold uppercase">Sessão a decorrer</span>
              <span className="block text-sm text-muted">{activeSession.title} · toca para voltar</span>
            </span>
            <span className="text-2xl text-accent">→</span>
          </button>
        )}
        {next ? (
          <button
            type="button"
            onClick={() => setSelected(next)}
            className="relative block w-full overflow-hidden rounded-[2rem] bg-accent p-5 text-left text-accent-ink active:scale-[0.99]"
          >
            <span aria-hidden className="pointer-events-none absolute -top-6 -right-4 rotate-12 text-[120px] opacity-15">
              🏃
            </span>
            <span className="text-sm font-bold uppercase tracking-widest opacity-70">
              {completed.size === 0 ? 'Primeira sessão' : 'Próxima sessão'}
            </span>
            <span className="mt-1 block font-display text-6xl font-extrabold uppercase leading-[0.9]">
              Semana {next.week}
              <br />
              Sessão {next.day}
            </span>
            <span className="mt-2 block font-semibold">{WEEK_TAGLINES[next.week - 1]}</span>
            <span className="mt-4 block rounded-2xl bg-accent-ink/90 p-3">
              <IntervalBar segments={next.segments} />
              <span className="mt-2 block text-sm font-semibold text-fg">{describeMain(next.segments)}</span>
            </span>
            <span className="mt-4 flex min-h-16 items-center justify-center rounded-2xl bg-accent-ink font-display text-2xl font-extrabold uppercase tracking-wide text-accent">
              Bora correr →
            </span>
          </button>
        ) : (
          <div className="rounded-[2rem] bg-accent p-6 text-center text-accent-ink">
            <p className="text-6xl">🏆</p>
            <p className="mt-2 font-display text-5xl font-extrabold uppercase leading-none">Couch to 5K concluído!</p>
            <p className="mt-2 font-semibold">30 minutos a correr sem parar. Do sofá até aqui. Que orgulho!</p>
          </div>
        )}

        <p className="px-1 text-center text-muted italic">{pep}</p>

        <div className="grid grid-cols-3 gap-2">
          <Stat value={`${completed.size}`} unit="/27" label="Sessões" />
          <Stat value={`${runMinutes}`} unit="min" label="A correr" />
          <Stat value={`${next?.week ?? PLAN_WEEKS}`} unit={`/${PLAN_WEEKS}`} label="Semana" />
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-surface" aria-hidden>
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-700"
            style={{ width: `${(completed.size / C25K_PLAN.length) * 100}%` }}
          />
        </div>

        <section className="rounded-[2rem] bg-surface/60 pt-2 pb-4">
          <TrailMap completed={completed} currentId={next?.id ?? null} onSelect={setSelected} />
        </section>

        <div className="rounded-3xl border border-dashed border-line p-5 text-center text-muted">
          <p className="font-display text-2xl font-extrabold uppercase text-fg">Corrida ou caminhada livre</p>
          <p className="mt-1 text-sm">Com GPS, distância e ritmo. Chega no passo 6. 🛰️</p>
        </div>
      </main>

      {selected && (
        <SessionSheet
          session={selected}
          isNext={selected.id === next?.id}
          completions={completions.get(selected.id) ?? []}
          onStart={() => start(selected)}
          onLogManual={async (date) => {
            await logManualPlanRun(db, selected.id, date);
            setSelected(null);
            toast.show(`✓ ${selected.title} marcada. Boa! 🎉`);
          }}
          onUndo={async (workoutId) => {
            await deleteWorkout(db, workoutId);
            setSelected(null);
          }}
          onClose={() => setSelected(null)}
        />
      )}
      {toast.node}
    </>
  );
}

function Stat({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <div className="rounded-2xl bg-surface px-3 py-3">
      <p className="font-display text-4xl font-extrabold leading-none">
        {value}
        <span className="text-lg text-muted">{unit}</span>
      </p>
      <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
    </div>
  );
}
