import type { ArranqueDB } from './db';
import { newId } from './db';
import type { Feeling, GymSessionExercise, TemplateItem, WorkoutTemplate } from './schema';
import { toDateKey } from '../domain/date';

const STARTER_KEY = 'starterTemplatesCreated';

/** Beginner full-body routines, mostly machines. Edit/delete freely in the app. */
export const STARTER_TEMPLATES: { name: string; exerciseIds: string[] }[] = [
  {
    name: 'Treino A',
    exerciseIds: ['leg-press', 'chest-press-machine', 'lat-pulldown', 'leg-curl', 'shoulder-press-machine', 'plank'],
  },
  {
    name: 'Treino B',
    exerciseIds: ['leg-extension', 'romanian-deadlift-db', 'seated-row-machine', 'incline-push-up', 'face-pull', 'ab-crunch-machine'],
  },
];

/** Creates Treino A/B once. Deleting them later never brings them back. */
export async function seedStarterTemplates(db: ArranqueDB, now = Date.now()): Promise<void> {
  await db.transaction('rw', db.templates, db.settings, async () => {
    if (await db.settings.get(STARTER_KEY)) return;
    if ((await db.templates.count()) === 0) {
      await db.templates.bulkAdd(
        STARTER_TEMPLATES.map((t, i) => ({
          id: newId(),
          name: t.name,
          items: t.exerciseIds.map((exerciseId) => ({ exerciseId })),
          archived: false,
          createdAt: now + i,
          updatedAt: now + i,
        })),
      );
    }
    await db.settings.put({ key: STARTER_KEY, value: true });
  });
}

export async function saveTemplate(
  db: ArranqueDB,
  input: { id?: string; name: string; items: TemplateItem[] },
  now = Date.now(),
): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error('Template name is required');
  if (input.items.length === 0) throw new Error('Template needs at least one exercise');

  if (input.id) {
    const existing = await db.templates.get(input.id);
    if (!existing) throw new Error('Template not found');
    await db.templates.put({ ...existing, name, items: input.items, updatedAt: now });
    return input.id;
  }
  const id = newId();
  const template: WorkoutTemplate = { id, name, items: input.items, archived: false, createdAt: now, updatedAt: now };
  await db.templates.add(template);
  return id;
}

/** Past sessions keep a snapshot of the name, so deleting is safe. */
export async function deleteTemplate(db: ArranqueDB, id: string): Promise<void> {
  await db.templates.delete(id);
}

export interface LogGymSessionInput {
  templateId?: string;
  templateName: string;
  exercises: GymSessionExercise[];
  /** 'YYYY-MM-DD'; defaults to the day of startedAt. */
  date?: string;
  startedAt: number;
  endedAt?: number;
  feelingBefore?: Feeling;
}

/** Records a completed gym session ("fiz"). Returns the workout id. */
export async function logGymSession(db: ArranqueDB, input: LogGymSessionInput, now = Date.now()): Promise<string> {
  const id = newId();
  const date = input.date ?? toDateKey(input.startedAt);
  const durationSec =
    input.endedAt !== undefined ? Math.max(0, Math.round((input.endedAt - input.startedAt) / 1000)) : undefined;

  await db.transaction('rw', db.workouts, db.gymSessions, async () => {
    await db.workouts.add({
      id,
      type: 'gym',
      date,
      startedAt: input.startedAt,
      endedAt: input.endedAt,
      durationSec,
      ...(input.feelingBefore ? { feelingBefore: input.feelingBefore } : {}),
      createdAt: now,
      updatedAt: now,
    });
    await db.gymSessions.add({
      workoutId: id,
      templateId: input.templateId,
      templateName: input.templateName,
      exercises: input.exercises,
    });
  });
  return id;
}

export async function deleteWorkout(db: ArranqueDB, workoutId: string): Promise<void> {
  await db.transaction('rw', [db.workouts, db.gymSessions, db.runs, db.trackPoints, db.runAreas], async () => {
    await db.workouts.delete(workoutId);
    await db.gymSessions.delete(workoutId);
    await db.runs.delete(workoutId);
    await db.trackPoints.where('runId').equals(workoutId).delete();
    await db.runAreas.delete(workoutId);
  });
}

/** Most recent session date ('YYYY-MM-DD') per template id. */
export async function lastDoneByTemplate(db: ArranqueDB): Promise<Map<string, string>> {
  const sessions = await db.gymSessions.toArray();
  const workouts = new Map((await db.workouts.where('type').equals('gym').toArray()).map((w) => [w.id, w]));
  const result = new Map<string, string>();
  for (const s of sessions) {
    const w = workouts.get(s.workoutId);
    if (!s.templateId || !w) continue;
    const prev = result.get(s.templateId);
    if (!prev || w.date > prev) result.set(s.templateId, w.date);
  }
  return result;
}
