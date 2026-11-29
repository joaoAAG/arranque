import { useEffect, useState } from 'react';
import { db } from '../../db/db';
import { loadProgressInput, markCelebrated, pendingCelebrations, type Celebrations } from '../../db/progress';
import { Confetti } from '../../ui/Confetti';
import { BigButton } from '../../ui/BigButton';

/**
 * Shows level-ups and newly unlocked achievements once, one card at a time.
 * `trigger` changes whenever data may have changed.
 */
export function Celebration({ trigger }: { trigger: unknown }) {
  const [queue, setQueue] = useState<{ emoji: string; kicker: string; title: string; sub: string }[]>([]);
  const [pending, setPending] = useState<Celebrations | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const c = await pendingCelebrations(db, await loadProgressInput(db));
      if (cancelled || (!c.levelUp && c.achievements.length === 0)) return;
      const items = [
        ...(c.levelUp
          ? [{ emoji: '⚡', kicker: 'Subiste de nível!', title: `Nível ${c.levelUp.level}`, sub: c.levelUp.name }]
          : []),
        ...c.achievements.map((a) => ({ emoji: a.emoji, kicker: 'Conquista desbloqueada', title: a.title, sub: '+25 XP' })),
      ];
      setPending(c);
      setQueue(items);
    })();
    return () => {
      cancelled = true;
    };
  }, [trigger]);

  if (queue.length === 0) return null;
  const item = queue[0]!;
  const next = async () => {
    if (queue.length === 1 && pending) await markCelebrated(db, pending);
    setQueue((q) => q.slice(1));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 px-8 backdrop-blur-sm" role="dialog" aria-label={item.kicker}>
      <Confetti count={30} key={item.title} />
      <div key={item.title} className="w-full max-w-sm animate-[pop_500ms_ease-out] text-center">
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-accent">{item.kicker}</p>
        <p className="mt-4 inline-block animate-[bob_900ms_ease-in-out_infinite] text-9xl">{item.emoji}</p>
        <p className="mt-4 font-display text-5xl font-extrabold uppercase leading-none">{item.title}</p>
        <p className="mt-2 text-xl text-muted">{item.sub}</p>
        <BigButton onClick={next} className="mt-10">
          {queue.length > 1 ? 'Seguinte →' : 'Bora! 💪'}
        </BigButton>
      </div>
    </div>
  );
}
