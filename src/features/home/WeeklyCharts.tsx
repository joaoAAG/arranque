import { useState } from 'react';
import type { Workout } from '../../db/schema';
import type { WeekSummary } from '../../domain/habit';
import { weekStart } from '../../domain/habit';
import { fromDateKey } from '../../domain/date';
import { Legend } from './Heatmap';

const N = 12;
const short = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' });
const weekLabel = (monday: string) => short.format(fromDateKey(monday)).replace('.', '');

interface Bar {
  label: string;
  monday: string;
  segments: { key: string; value: number; fill: string }[];
  total: number;
}

/** Stacked/single bars with 2px gaps, 4px rounded top, recessive axis, tap for details. */
function Bars({ bars, goal, unit, ariaLabel }: { bars: Bar[]; goal?: number; unit: string; ariaLabel: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(goal ?? 0, ...bars.map((b) => b.total), 1);
  const W = 320;
  const H = 140;
  const top = 10;
  const base = H - 18;
  const slot = W / bars.length;
  const bw = slot - 8;
  const y = (v: number) => base - ((base - top) * v) / max;
  const sel = picked !== null ? bars[picked] : null;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={ariaLabel}>
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--color-line)" strokeWidth={1} />
        {goal !== undefined && (
          <>
            <line x1={0} x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--color-muted)" strokeWidth={1} strokeDasharray="4 4" />
            <text x={W} y={y(goal) - 4} textAnchor="end" className="fill-muted text-[10px] font-semibold">
              meta {goal}
            </text>
          </>
        )}
        {bars.map((b, i) => {
          const x = i * slot + 4;
          let acc = 0;
          const segs = b.segments.filter((s) => s.value > 0);
          return (
            <g key={b.monday} onClick={() => setPicked(picked === i ? null : i)} className="cursor-pointer">
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
              {segs.map((s, k) => {
                const y0 = y(acc);
                acc += s.value;
                const y1 = y(acc);
                const isTop = k === segs.length - 1;
                const h = Math.max(1, y0 - y1 - (isTop ? 0 : 2)); // 2px gap between stacked segments
                return isTop ? (
                  <path
                    key={s.key}
                    d={`M${x},${y0} V${y1 + 4} Q${x},${y1} ${x + 4},${y1} H${x + bw - 4} Q${x + bw},${y1} ${x + bw},${y1 + 4} V${y0} Z`}
                    fill={s.fill}
                    opacity={picked === null || picked === i ? 1 : 0.45}
                  />
                ) : (
                  <rect key={s.key} x={x} y={y0 - h} width={bw} height={h} fill={s.fill} opacity={picked === null || picked === i ? 1 : 0.45} />
                );
              })}
              {(i % 3 === 2 || i === bars.length - 1) && (
                <text x={x + bw / 2} y={H - 4} textAnchor="middle" className="fill-muted text-[10px]">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 min-h-5 text-sm text-muted" aria-live="polite">
        {sel
          ? `Semana de ${sel.label}: ${sel.total} ${unit}${
              sel.segments.length > 1 ? ` (${sel.segments.filter((s) => s.value).map((s) => `${s.value} ${s.key}`).join(', ')})` : ''
            }`
          : 'Toca numa barra para ver o detalhe.'}
      </p>
    </div>
  );
}

export function WeeklyCharts({ weeks, workouts }: { weeks: WeekSummary[]; workouts: Workout[] }) {
  const [tab, setTab] = useState<'workouts' | 'run'>('workouts');
  const last = weeks.slice(-N);
  const goal = last.at(-1)?.goal;

  const workoutBars: Bar[] = last.map((w) => ({
    label: weekLabel(w.monday),
    monday: w.monday,
    total: w.count,
    segments: [
      { key: 'gym', value: w.byType.gym, fill: 'var(--color-gym)' },
      { key: 'corrida', value: w.byType.run, fill: 'var(--color-run)' },
      { key: 'andar', value: w.byType.walk, fill: 'var(--color-walk)' },
    ],
  }));

  const runMinutes = new Map<string, number>();
  for (const w of workouts) {
    if (w.type !== 'run' || !w.durationSec) continue;
    const m = weekStart(w.date);
    runMinutes.set(m, (runMinutes.get(m) ?? 0) + w.durationSec / 60);
  }
  const runBars: Bar[] = last.map((w) => {
    const v = Math.round(runMinutes.get(w.monday) ?? 0);
    return { label: weekLabel(w.monday), monday: w.monday, total: v, segments: [{ key: 'min', value: v, fill: 'var(--color-run)' }] };
  });

  return (
    <section className="rounded-[2rem] bg-surface p-5" aria-label="Evolução">
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-xl bg-bg p-1">
          {(
            [
              ['workouts', 'Treinos'],
              ['run', 'Min. a correr'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`h-9 rounded-lg px-3 text-xs font-bold uppercase tracking-wider ${tab === k ? 'bg-surface-2 text-fg' : 'text-muted'}`}
            >
              {l}
            </button>
          ))}
        </div>
        {tab === 'workouts' && <Legend />}
      </div>
      <div className="mt-3">
        {tab === 'workouts' ? (
          <Bars bars={workoutBars} goal={goal} unit="treinos" ariaLabel="Treinos por semana, últimas 12 semanas" />
        ) : (
          <Bars bars={runBars} unit="min a correr" ariaLabel="Minutos de corrida por semana, últimas 12 semanas" />
        )}
      </div>
    </section>
  );
}
