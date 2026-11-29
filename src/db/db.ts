import Dexie, { type EntityTable } from 'dexie';
import type {
  ActiveRun,
  Exercise,
  GymSession,
  Run,
  Setting,
  TrackPoint,
  UnlockedAchievement,
  Workout,
  WorkoutTemplate,
} from './schema';

export class ArranqueDB extends Dexie {
  workouts!: EntityTable<Workout, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  templates!: EntityTable<WorkoutTemplate, 'id'>;
  gymSessions!: EntityTable<GymSession, 'workoutId'>;
  runs!: EntityTable<Run, 'workoutId'>;
  trackPoints!: EntityTable<TrackPoint, 'id'>;
  activeRun!: EntityTable<ActiveRun, 'id'>;
  achievements!: EntityTable<UnlockedAchievement, 'id'>;
  settings!: EntityTable<Setting, 'key'>;

  constructor(name = 'arranque') {
    super(name);
    this.version(1).stores({
      workouts: 'id, date, type, startedAt',
      exercises: 'id, source, group, name',
      templates: 'id, archived',
      gymSessions: 'workoutId, templateId',
      runs: 'workoutId, kind, planSessionId',
      trackPoints: '++id, runId, [runId+t]',
      activeRun: 'id',
      achievements: 'id',
      settings: 'key',
    });
  }
}

export const db = new ArranqueDB();

export const newId = (): string => crypto.randomUUID();
