import type { LevelInfo } from '../../domain/progress';

export function StatsRow({ streak, best, level, xp }: { streak: number; best: number; level: LevelInfo; xp: number }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-3xl bg-surface p-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Semanas seguidas</p>
        <p className="mt-1 font-display text-5xl font-extrabold leading-none">
          <span className={streak > 0 ? 'inline-block animate-[wiggle_1.2s_ease-in-out_infinite]' : 'grayscale'}>🔥</span> {streak}
        </p>
        <p className="mt-1 text-xs text-muted">Recorde: {best}</p>
      </div>
      <div className="rounded-3xl bg-surface p-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Nível {level.level}</p>
        <p className="mt-1 truncate font-display text-2xl font-extrabold uppercase leading-tight">{level.name}</p>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(level.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${level.progress * 100}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted">
          {xp} XP · faltam {level.xpForNext - level.xpIntoLevel}
        </p>
      </div>
    </div>
  );
}
