import { useState } from 'react';
import type { Workout } from '../../db/schema';
import type { WeekSummary } from '../../domain/habit';
import { averageLift, formatLift, weeklyFeeling, ENERGY, MOOD } from '../../domain/feelings';
import { fromDateKey } from '../../domain/date';

const N = 12;
const short = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' });
const weekLabel = (m: string) => short.format(fromDateKey(m)).replace('.', '');
const AFTER = 'var(--color-accent)';
const BEFORE = 'var(--color-muted)';

/** Hero number (how much a workout lifts you) + weekly before/after lines (one 1–5 axis). */
export function FeelingsCard({ weeks, workouts }: { weeks: WeekSummary[]; workouts: Workout[] }) {
  const [key, setKey] = useState<'mood' | 'energy'>('mood');
  const [picked, setPicked] = useState<number | null>(null);
  const lift = averageLift(workouts);
  const logged = workouts.filter((w) => w.feelingBefore || w.feelingAfter).length;
  const mondays = weeks.slice(-N).map((w) => w.monday);
  const pts = weeklyFeeling(workouts, mondays, key);
  const scale = key === 'mood' ? MOOD : ENERGY;

  if (logged === 0) {
    return (
      <section className="rounded-[2rem] bg-surface p-5" aria-label="Como me senti">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Como me senti</h2>
        <p className="mt-2 text-lg">
          Regista a energia e o humor antes e depois dos treinos. Aqui vais ver quanto o exercício te põe melhor. 😄
        </p>
      </section>
    );
  }

  const W = 320;
  const H = 150;
  const left = 28;
  const top = 10;
  const base = H - 20;
  const x = (i: number) => left + ((W - left - 8) * (i + 0.5)) / pts.length;
  const y = (v: number) => base - ((base - top) * (v - 1)) / 4;
  const path = (sel: (p: (typeof pts)[number]) => number | null) => {
    let d = '';
    let pen = false;
    pts.forEach((p, i) => {
      const v = sel(p);
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i)},${y(v)} `;
      pen = true;
    });
    return d;
  };
  const sel = picked !== null ? pts[picked] : null;
  const fmt = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-PT', { maximumFractionDigits: 1 }));
  const liftValue = key === 'mood' ? lift.mood : lift.energy;

  return (
    <section className="rounded-[2rem] bg-surface p-5" aria-label="Como me senti">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Como me senti</h2>
        <div className="flex rounded-xl bg-bg p-1">
          {(
            [
              ['mood', 'Humor'],
              ['energy', 'Energia'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKey(k)}
              className={`h-9 rounded-lg px-3 text-xs font-bold uppercase tracking-wider ${key === k ? 'bg-surface-2 text-fg' : 'text-muted'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {lift.n > 0 && liftValue !== null && (
        <p className="mt-3">
          <span className="font-display text-5xl font-extrabold text-accent">{formatLift(liftValue)}</span>
          <span className="ml-2 text-base text-muted">
            de {key === 'mood' ? 'humor' : 'energia'} depois de treinar, em média ({lift.n} {lift.n === 1 ? 'treino' : 'treinos'})
          </span>
        </p>
      )}

      <div className="mt-2 flex gap-4 text-xs font-semibold text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded" style={{ background: BEFORE }} /> Antes
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded" style={{ background: AFTER }} /> Depois
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`${key === 'mood' ? 'Humor' : 'Energia'} médio por semana, antes e depois dos treinos`}>
        {[1, 3, 5].map((v) => (
          <g key={v}>
            <line x1={left} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={0} y={y(v) + 8} className="text-[14px]">
              {scale[v - 1]!.emoji}
            </text>
          </g>
        ))}
        <path d={path((p) => p.before)} fill="none" stroke={BEFORE} strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" />
        <path d={path((p) => p.after)} fill="none" stroke={AFTER} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <g key={p.monday} onClick={() => setPicked(picked === i ? null : i)} className="cursor-pointer">
            <rect x={x(i) - 12} y={0} width={24} height={H} fill="transparent" />
            {picked === i && <line x1={x(i)} x2={x(i)} y1={top} y2={base} stroke="var(--color-muted)" strokeWidth={1} />}
            {p.before !== null && <circle cx={x(i)} cy={y(p.before)} r={4} fill={BEFORE} stroke="var(--color-surface)" strokeWidth={2} />}
            {p.after !== null && <circle cx={x(i)} cy={y(p.after)} r={4.5} fill={AFTER} stroke="var(--color-surface)" strokeWidth={2} />}
            {(i % 3 === 2 || i === pts.length - 1) && (
              <text x={x(i)} y={H - 4} textAnchor="middle" className="fill-muted text-[10px]">
                {weekLabel(p.monday)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <p className="mt-1 min-h-5 text-sm text-muted" aria-live="polite">
        {sel ? `Semana de ${weekLabel(sel.monday)}: antes ${fmt(sel.before)} · depois ${fmt(sel.after)} (de 1 a 5)` : 'Toca numa semana para ver os valores.'}
      </p>
    </section>
  );
}
