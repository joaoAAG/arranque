import Dexie, { type EntityTable } from 'dexie';
import type {
  ActiveRun,
  Exercise,
  GymSession,
  Run,
  RunAreas,
  SavedRoute,
  AreaPack,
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
  runAreas!: EntityTable<RunAreas, 'workoutId'>;
  savedRoutes!: EntityTable<SavedRoute, 'id'>;
  areaPacks!: EntityTable<AreaPack, 'id'>;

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
    this.version(2).stores({
      runAreas: 'workoutId',
    });
    this.version(3).stores({
      savedRoutes: 'id, createdAt',
    });
    this.version(4).stores({
      areaPacks: 'id',
    });
  }
}

export const db = new ArranqueDB();

export const newId = (): string => crypto.randomUUID();
