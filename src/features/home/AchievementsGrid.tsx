import { useState } from 'react';
import { ACHIEVEMENTS, type AchievementDef } from '../../domain/progress';
import { Sheet } from '../../ui/Sheet';

export function AchievementsGrid({ unlocked }: { unlocked: ReadonlySet<string> }) {
  const [open, setOpen] = useState<AchievementDef | null>(null);
  const done = ACHIEVEMENTS.filter((a) => unlocked.has(a.id)).length;
  return (
    <section className="rounded-[2rem] bg-surface p-5" aria-label="Conquistas">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Conquistas</h2>
        <span className="text-sm font-semibold text-muted">
          {done}/{ACHIEVEMENTS.length}
        </span>
      </div>
      <ul className="mt-3 grid grid-cols-4 gap-2">
        {ACHIEVEMENTS.map((a) => {
          const on = unlocked.has(a.id);
          return (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => setOpen(a)}
                aria-label={`${a.title}${on ? ' (desbloqueada)' : ' (bloqueada)'}`}
                className={`flex aspect-square w-full items-center justify-center rounded-2xl text-3xl transition active:scale-95 ${
                  on ? 'bg-accent/15 ring-1 ring-accent/40' : 'bg-bg grayscale opacity-35'
                }`}
              >
                {a.emoji}
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <Sheet label={open.title} onClose={() => setOpen(null)}>
          <div className="text-center">
            <p className={`text-7xl ${unlocked.has(open.id) ? '' : 'grayscale opacity-40'}`}>{open.emoji}</p>
            <p className="mt-3 font-display text-4xl font-extrabold uppercase leading-none">{open.title}</p>
            <p className="mt-2 text-lg text-muted">{unlocked.has(open.id) ? '✓ Desbloqueada · +25 XP' : `🔒 ${open.hint}`}</p>
          </div>
        </Sheet>
      )}
    </section>
  );
}
