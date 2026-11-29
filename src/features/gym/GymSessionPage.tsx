import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { logGymSession } from '../../db/gym';
import { formatDayLabel, formatMinutes, toDateKey } from '../../domain/date';
import { PageHeader } from '../../ui/PageHeader';
import { BigButton } from '../../ui/BigButton';
import { PlusIcon } from '../../ui/icons';
import { ExercisePicker } from './ExercisePicker';
import { FeelingPicker } from '../../ui/FeelingPicker';
import { AfterFeeling } from '../../ui/AfterFeeling';
import type { Feeling } from '../../db/schema';

const FREE = 'free';
const DRAFT_KEY = 'arranque.gymDraft';

/** In-progress session survives iOS killing the app between sets. */
interface Draft {
  templateId: string;
  startedAt: number;
  exerciseIds: string[];
  checked: string[];
  feelingBefore?: Feeling;
}

function loadDraft(templateId: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null;
    // Stale after 12h — treat as a new session.
    return d && d.templateId === templateId && Date.now() - d.startedAt < 12 * 3600_000 ? d : null;
  } catch {
    return null;
  }
}
function saveDraft(d: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}
function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

function lastDays(n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return toDateKey(d);
  });
}

export function GymSessionPage() {
  const { templateId = FREE } = useParams();
  const navigate = useNavigate();
  const isFree = templateId === FREE;

  const template = useLiveQuery(() => (isFree ? null : db.templates.get(templateId).then((t) => t ?? null)), [templateId]);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const byId = new Map((exercises ?? []).map((e) => [e.id, e]));

  const [draft, setDraft] = useState<Draft | null>(() => loadDraft(templateId));
  const [date, setDate] = useState(() => toDateKey(Date.now()));
  const [picking, setPicking] = useState(false);
  const [done, setDone] = useState<{ minutes?: string; count: number; total: number; workoutId: string; hasBefore: boolean } | null>(null);

  // Initialise the draft once the template has loaded.
  useEffect(() => {
    if (draft || template === undefined) return;
    const d: Draft = {
      templateId,
      startedAt: Date.now(),
      exerciseIds: template ? template.items.map((i) => i.exerciseId) : [],
      checked: [],
    };
    setDraft(d);
    saveDraft(d);
  }, [draft, template, templateId]);

  const update = (patch: Partial<Draft>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    saveDraft(next);
  };

  const toggleCheck = (id: string) =>
    update({ checked: draft!.checked.includes(id) ? draft!.checked.filter((c) => c !== id) : [...draft!.checked, id] });

  const toggleExercise = (id: string) =>
    update(
      draft!.exerciseIds.includes(id)
        ? { exerciseIds: draft!.exerciseIds.filter((e) => e !== id), checked: draft!.checked.filter((c) => c !== id) }
        : { exerciseIds: [...draft!.exerciseIds, id] },
    );

  const name = isFree ? 'Treino livre' : (template?.name ?? '…');

  const finish = async () => {
    if (!draft) return;
    const now = Date.now();
    const isToday = date === toDateKey(now);
    const workoutId = await logGymSession(db, {
      feelingBefore: draft.feelingBefore,
      templateId: isFree ? undefined : templateId,
      templateName: name,
      exercises: draft.exerciseIds.map((exerciseId) => ({ exerciseId, done: draft.checked.includes(exerciseId) })),
      date,
      startedAt: isToday ? draft.startedAt : now,
      endedAt: isToday ? now : undefined,
    });
    clearDraft();
    setDone({
      minutes: isToday ? formatMinutes((now - draft.startedAt) / 1000) : undefined,
      count: draft.checked.length,
      total: draft.exerciseIds.length,
      workoutId,
      hasBefore: !!draft.feelingBefore,
    });
  };

  const cancel = () => {
    if (draft && draft.checked.length > 0 && !window.confirm('Sair sem registar este treino?')) return;
    clearDraft();
    navigate('/gym', { replace: true });
  };

  if (done) {
    return (
      <main className="pt-safe flex min-h-[80vh] flex-col items-center justify-center px-5 pb-6 text-center">
        <div className="animate-[pop_400ms_ease-out] flex size-32 items-center justify-center rounded-full bg-accent text-7xl text-accent-ink">
          ✓
        </div>
        <h1 className="mt-6 font-display text-6xl font-extrabold uppercase">Feito!</h1>
        <p className="mt-2 text-lg text-muted">
          {name}
          {done.minutes && ` · ${done.minutes}`}
          {done.total > 0 && done.count > 0 && ` · ${done.count}/${done.total} exercícios`}
        </p>
        <p className="mt-4 text-xl">Mais um passo para o hábito. 💪</p>
        <div className="mt-6 w-full">
          <AfterFeeling workoutId={done.workoutId} hasBefore={done.hasBefore} />
        </div>
        <div className="mt-6 w-full space-y-3">
          <BigButton onClick={() => navigate('/', { replace: true })}>Ver a minha semana</BigButton>
          <BigButton variant="ghost" onClick={() => navigate('/gym/history', { replace: true })}>
            Histórico
          </BigButton>
        </div>
      </main>
    );
  }

  if (template === null && !isFree) {
    return (
      <>
        <PageHeader back title="Treino não encontrado" />
        <p className="px-5 text-muted">Este treino foi apagado.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader back subtitle="A treinar" title={name} />
      <main className="space-y-5 px-5">
        <FeelingPicker
          title="Antes de começar"
          value={draft?.feelingBefore}
          onChange={(f) => update({ feelingBefore: f })}
          withNote={false}
        />
        <p className="text-muted">
          Marcar os exercícios é opcional. O que conta é teres vindo. 😉
        </p>

        <ul className="space-y-2">
          {draft?.exerciseIds.map((id) => {
            const ex = byId.get(id);
            const on = draft.checked.includes(id);
            return (
              <li key={id} className="flex items-stretch overflow-hidden rounded-2xl bg-surface">
                <button
                  type="button"
                  onClick={() => toggleCheck(id)}
                  aria-pressed={on}
                  className="flex min-h-18 min-w-0 flex-1 items-center gap-4 px-4 py-3 text-left active:bg-surface-2"
                >
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl border-2 text-xl font-bold transition ${
                      on ? 'border-accent bg-accent text-accent-ink' : 'border-line'
                    }`}
                  >
                    {on ? '✓' : ''}
                  </span>
                  <span className="min-w-0">
                    <span className={`block truncate text-lg font-semibold ${on ? 'text-muted line-through' : ''}`}>
                      {ex?.name ?? id}
                    </span>
                    <span className="block truncate text-sm text-muted">{ex?.muscles.join(' · ')}</span>
                  </span>
                </button>
                <Link
                  to={`/gym/exercises/${id}`}
                  aria-label={`Como fazer: ${ex?.name ?? id}`}
                  className="flex w-14 shrink-0 items-center justify-center border-l border-line text-xl text-muted active:bg-surface-2"
                >
                  ⓘ
                </Link>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={() => setPicking(true)}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line font-semibold text-muted active:bg-surface"
        >
          <PlusIcon /> {isFree ? 'Adicionar exercícios (opcional)' : 'Adicionar ou tirar exercícios'}
        </button>

        <label className="block">
          <span className="text-sm font-semibold uppercase tracking-widest text-muted">Quando</span>
          <select
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-2 h-14 w-full appearance-none rounded-2xl bg-surface px-4 text-lg text-fg"
          >
            {lastDays(7).map((d) => (
              <option key={d} value={d}>
                {formatDayLabel(d)}
              </option>
            ))}
          </select>
        </label>

        <BigButton onClick={finish} disabled={!draft}>
          Fiz o treino ✓
        </BigButton>
        <BigButton variant="ghost" onClick={cancel}>
          Não fiz · sair
        </BigButton>
      </main>

      {picking && draft && (
        <ExercisePicker selected={draft.exerciseIds} onToggle={toggleExercise} onClose={() => setPicking(false)} />
      )}
    </>
  );
}
