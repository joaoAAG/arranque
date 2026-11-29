import type { Workout } from '../../db/schema';
import { countsTowardGoal, weekDays, type WeekSummary } from '../../domain/habit';
import { toDateKey } from '../../domain/date';

const DAY_LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const TYPE_BG = { gym: 'bg-gym', run: 'bg-run', walk: 'bg-walk' } as const;

/** Big ring with the week's progress and a dot per day coloured by workout type. */
export function WeekGoalCard({ week, workouts }: { week: WeekSummary; workouts: Workout[] }) {
  const days = weekDays(week.monday);
  const today = toDateKey(Date.now());
  const left = Math.max(0, week.goal - week.count);
  const p = Math.min(1, week.count / week.goal);
  const R = 52;
  const C = 2 * Math.PI * R;
  const message = week.met
    ? week.count > week.goal
      ? 'Meta batida e ainda mais. Que máquina! 🔥'
      : 'Meta cumprida! A semana é tua. 🎉'
    : left === 1
      ? 'Falta só 1. Qualquer dia serve.'
      : `Faltam ${left}. Qualquer dia serve.`;

  return (
    <section className="rounded-[2rem] bg-surface p-5" aria-label="Meta semanal">
      <div className="flex items-center gap-5">
        <div className="relative size-32 shrink-0">
          <svg viewBox="0 0 128 128" className="size-full -rotate-90">
            <circle cx="64" cy="64" r={R} fill="none" stroke="var(--color-line)" strokeWidth="12" />
            <circle
              cx="64"
              cy="64"
              r={R}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - p)}
              className="transition-[stroke-dashoffset] duration-700"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-5xl font-extrabold leading-none">
              {week.count}
              <span className="text-2xl text-muted">/{week.goal}</span>
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">treinos</span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-widest text-muted">Esta semana</p>
          <p className="mt-1 text-lg font-semibold leading-snug">{message}</p>
          {week.goal < 4 && <p className="mt-1 text-xs text-muted">Primeira semana: meta ajustada aos dias que faltavam.</p>}
        </div>
      </div>
      <ol className="mt-5 grid grid-cols-7 gap-1 text-center">
        {days.map((d, i) => {
          const ws = workouts.filter((w) => w.date === d && countsTowardGoal(w));
          const types = [...new Set(ws.map((w) => w.type))];
          const isToday = d === today;
          return (
            <li key={d} className="flex flex-col items-center gap-1.5">
              <span className={`text-xs font-bold ${isToday ? 'text-fg' : 'text-muted'}`}>{DAY_LETTERS[i]}</span>
              <span
                className={`flex size-9 items-center justify-center overflow-hidden rounded-full ${
                  types.length ? '' : 'bg-surface-2'
                } ${isToday ? 'ring-2 ring-fg ring-offset-2 ring-offset-surface' : ''}`}
                aria-label={`${d}: ${types.length ? types.join(', ') : 'sem treino'}`}
              >
                {types.length > 0 && (
                  <span className="flex size-full">
                    {types.map((t) => (
                      <span key={t} className={`h-full flex-1 ${TYPE_BG[t]}`} />
                    ))}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
