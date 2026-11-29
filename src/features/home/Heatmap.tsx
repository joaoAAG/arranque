import { useState } from 'react';
import type { Workout } from '../../db/schema';
import { addDays, countsTowardGoal, weekStart } from '../../domain/habit';
import { formatDayLabel, toDateKey } from '../../domain/date';

const WEEKS = 16;
const TYPE_FILL = { gym: 'var(--color-gym)', run: 'var(--color-run)', walk: 'var(--color-walk)' } as const;
const TYPE_LABEL = { gym: 'ginásio', run: 'corrida', walk: 'caminhada' } as const;
const ROWS = ['S', '', 'Q', '', 'S', '', 'D'];

/** GitHub-style calendar: 16 weeks × 7 days, coloured by workout type. */
export function Heatmap({ workouts }: { workouts: Workout[] }) {
  const today = toDateKey(Date.now());
  const first = addDays(weekStart(today), -7 * (WEEKS - 1));
  const byDay = new Map<string, Set<Workout['type']>>();
  for (const w of workouts) {
    if (!countsTowardGoal(w) || w.date < first) continue;
    if (!byDay.has(w.date)) byDay.set(w.date, new Set());
    byDay.get(w.date)!.add(w.type);
  }
  const [picked, setPicked] = useState<string | null>(null);
  const CELL = 16;
  const GAP = 4;
  const W = 14 + WEEKS * (CELL + GAP);
  const H = 7 * (CELL + GAP);
  const pickedTypes = picked ? [...(byDay.get(picked) ?? [])] : [];

  return (
    <section className="rounded-[2rem] bg-surface p-5" aria-label="Calendário de treinos">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Últimas 16 semanas</h2>
        <Legend />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label="Dias com treino nas últimas 16 semanas">
        {ROWS.map((r, i) => (
          <text key={i} x={0} y={i * (CELL + GAP) + CELL - 4} className="fill-muted text-[10px] font-semibold">
            {r}
          </text>
        ))}
        {Array.from({ length: WEEKS }, (_, wi) =>
          Array.from({ length: 7 }, (_, di) => {
            const d = addDays(first, wi * 7 + di);
            if (d > today) return null;
            const types = [...(byDay.get(d) ?? [])];
            const x = 14 + wi * (CELL + GAP);
            const y = di * (CELL + GAP);
            const isPicked = picked === d;
            return (
              <g key={d} onClick={() => setPicked(isPicked ? null : d)} className="cursor-pointer">
                <rect x={x - 2} y={y - 2} width={CELL + 4} height={CELL + 4} fill="transparent" />
                {types.length === 0 ? (
                  <rect x={x} y={y} width={CELL} height={CELL} rx={4} fill="var(--color-surface-2)" />
                ) : (
                  types.map((t, k) => (
                    <rect
                      key={t}
                      x={x + (k * CELL) / types.length}
                      y={y}
                      width={CELL / types.length}
                      height={CELL}
                      rx={types.length === 1 ? 4 : 2}
                      fill={TYPE_FILL[t]}
                    />
                  ))
                )}
                {(isPicked || d === today) && (
                  <rect x={x - 1.5} y={y - 1.5} width={CELL + 3} height={CELL + 3} rx={5} fill="none" stroke="var(--color-fg)" strokeWidth={1.5} />
                )}
              </g>
            );
          }),
        )}
      </svg>
      <p className="mt-2 min-h-5 text-sm text-muted" aria-live="polite">
        {picked
          ? `${formatDayLabel(picked)}: ${pickedTypes.length ? pickedTypes.map((t) => TYPE_LABEL[t]).join(' + ') : 'sem treino'}`
          : 'Toca num dia para ver o detalhe.'}
      </p>
    </section>
  );
}

export function Legend() {
  return (
    <span className="flex gap-3 text-xs font-semibold text-muted">
      <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-gym" /> Gym</span>
      <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-run" /> Corrida</span>
      <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-walk" /> Andar</span>
    </span>
  );
}
