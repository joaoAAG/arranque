export type WorkoutType = 'gym' | 'run' | 'walk';
export type Scale = 1 | 2 | 3 | 4 | 5;

/** "Como me senti" — logged before and after a workout. */
export interface Feeling {
  energy: Scale;
  mood: Scale;
  note?: string;
}

/** Unified habit record — every training of any type. Drives goal/streak/XP/calendar. */
export interface Workout {
  id: string;
  type: WorkoutType;
  /** Local calendar day, 'YYYY-MM-DD'. */
  date: string;
  startedAt: number;
  endedAt?: number;
  durationSec?: number;
  feelingBefore?: Feeling;
  feelingAfter?: Feeling;
  createdAt: number;
  updatedAt: number;
}

export type MuscleGroup = 'legs' | 'chest' | 'back' | 'shoulders' | 'arms' | 'core';
export type Equipment = 'machine' | 'cable' | 'dumbbell' | 'bodyweight';

export interface Exercise {
  /** Stable slug, e.g. 'leg-press'. Never change it for seed exercises. */
  id: string;
  name: string;
  group: MuscleGroup;
  equipment: Equipment;
  description: string;
  muscles: string[];
  commonMistakes: string[];
  source: 'seed' | 'custom';
}

export interface TemplateItem {
  exerciseId: string;
  // Future-ready, unused in the MVP:
  targetSets?: number;
  targetReps?: number;
  targetWeightKg?: number;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  items: TemplateItem[];
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Future: per-set logging. */
export interface SetLog {
  reps?: number;
  weightKg?: number;
}

export interface GymSessionExercise {
  exerciseId: string;
  done: boolean;
  sets?: SetLog[];
}

export interface GymSession {
  /** PK = Workout.id (1:1). */
  workoutId: string;
  templateId?: string;
  /** Snapshot: the template may be renamed or deleted later. */
  templateName: string;
  exercises: GymSessionExercise[];
}

export interface Run {
  /** PK = Workout.id (1:1). */
  workoutId: string;
  kind: 'plan' | 'free';
  planSessionId?: string;
  planCompleted?: boolean;
  distanceM: number;
  movingSec: number;
  avgPaceSecPerKm?: number;
  gpsQuality: 'good' | 'partial' | 'none';
  /** Logged with "Já fiz sem a app" (no timer, no GPS). */
  manual?: boolean;
}

export interface TrackPoint {
  id?: number;
  runId: string;
  t: number;
  lat: number;
  lng: number;
  acc: number;
  alt?: number;
  /** Tracking segment: distance is not bridged across segments (pause/resume). */
  seg?: number;
}

/** Single row 'current' — lets a run survive reloads / iOS killing the app. */
export interface ActiveRun {
  id: 'current';
  workoutId: string;
  planSessionId?: string;
  /** Free sessions: run or walk. Plan sessions are always 'run'. */
  activity?: 'run' | 'walk';
  /** Current GPS tracking segment (incremented on resume). */
  gpsSeg?: number;
  /** "Como me sinto" before starting. */
  feelingBefore?: Feeling;
  startedAt: number;
  pausedAt?: number;
  pausedTotalMs: number;
  lastCueIndex: number;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
  seen: boolean;
}

export interface Setting {
  key: string;
  value: unknown;
}

/** OSM green/water areas around a run's route, fetched once and cached (map + green share). */
export interface RunAreas {
  workoutId: string;
  fetchedAt: number;
  areas: import('../domain/osmAreas').MapAreas;
  /** 0..1 share of the route inside green areas. */
  greenShare: number;
}

/** A suggested loop the user saved as a favourite. */
export interface SavedRoute {
  id: string;
  name: string;
  createdAt: number;
  distanceM: number;
  coords: import('../domain/osmAreas').LatLng[];
  green: number;
  lit: number;
  unlit: number;
  /** Share with sidewalk / footpath, and without (optional: older favourites lack them). */
  walkSafe?: number;
  walkRisky?: number;
}

/** Cached OSM data around home ("mapa do bairro"), so route checks are local and instant. */
export interface AreaPack {
  id: 'home';
  /** Format version; older packs are refetched. */
  version?: number;
  lat: number;
  lng: number;
  radiusM: number;
  fetchedAt: number;
  areas: import('../domain/osmAreas').MapAreas;
}
