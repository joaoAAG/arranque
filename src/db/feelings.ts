import type { ArranqueDB } from './db';
import type { Feeling } from './schema';

/** Sets (or clears) the before/after feeling of a workout. */
export async function setFeeling(
  db: ArranqueDB,
  workoutId: string,
  phase: 'before' | 'after',
  feeling: Feeling | undefined,
  now = Date.now(),
): Promise<void> {
  const w = await db.workouts.get(workoutId);
  if (!w) return;
  const key = phase === 'before' ? 'feelingBefore' : 'feelingAfter';
  const next = { ...w, [key]: feeling ? { ...feeling, note: feeling.note?.trim() || undefined } : undefined, updatedAt: now };
  if (!feeling) delete next[key];
  await db.workouts.put(next);
}
