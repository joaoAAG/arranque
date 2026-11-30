/** Backup file format (JSON) and validation. Pure. */

export const BACKUP_APP = 'arranque';
export const BACKUP_FORMAT = 1;

/** Tables included in a backup (caches and in-progress state are not). */
export const BACKUP_TABLES = [
  'workouts',
  'exercises',
  'templates',
  'gymSessions',
  'runs',
  'trackPoints',
  'achievements',
  'settings',
  'savedRoutes',
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

/** Settings that never leave the device (secrets). */
export const PRIVATE_SETTINGS = new Set(['orsKey', 'pushToken']);

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: number;
  appVersion: string;
  exportedAt: string;
  tables: Record<BackupTable, unknown[]>;
}

export function buildBackup(tables: Record<BackupTable, unknown[]>, now: Date, appVersion: string): BackupFile {
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    appVersion,
    exportedAt: now.toISOString(),
    tables: {
      ...tables,
      settings: (tables.settings as { key: string }[]).filter((s) => !PRIVATE_SETTINGS.has(s.key)),
    },
  };
}

export interface BackupSummary {
  exportedAt: Date;
  workouts: number;
  gym: number;
  runs: number;
  gpsPoints: number;
  templates: number;
  favourites: number;
}

export type ValidateResult = { ok: true; backup: BackupFile; summary: BackupSummary } | { ok: false; error: string };

/** Checks a parsed JSON value is an Arranque backup this version can read. */
export function validateBackup(data: unknown): ValidateResult {
  if (!data || typeof data !== 'object') return { ok: false, error: 'O ficheiro não é uma cópia do Arranque.' };
  const b = data as Partial<BackupFile>;
  if (b.app !== BACKUP_APP || typeof b.tables !== 'object' || !b.tables) {
    return { ok: false, error: 'O ficheiro não é uma cópia do Arranque.' };
  }
  if (typeof b.format !== 'number' || b.format > BACKUP_FORMAT) {
    return { ok: false, error: 'Esta cópia foi feita por uma versão mais recente da app. Atualiza a app e tenta outra vez.' };
  }
  for (const t of BACKUP_TABLES) {
    const rows = (b.tables as Record<string, unknown>)[t];
    if (rows !== undefined && !Array.isArray(rows)) return { ok: false, error: `Cópia danificada (tabela “${t}”).` };
  }
  const tables = Object.fromEntries(BACKUP_TABLES.map((t) => [t, ((b.tables as Record<string, unknown>)[t] as unknown[]) ?? []])) as Record<
    BackupTable,
    unknown[]
  >;
  for (const w of tables.workouts as { id?: unknown; date?: unknown; type?: unknown }[]) {
    if (typeof w?.id !== 'string' || typeof w.date !== 'string' || !['gym', 'run', 'walk'].includes(w.type as string)) {
      return { ok: false, error: 'Cópia danificada (treinos inválidos).' };
    }
  }
  const exportedAt = new Date(b.exportedAt ?? '');
  const workouts = tables.workouts as { type: string }[];
  return {
    ok: true,
    backup: { ...(b as BackupFile), tables },
    summary: {
      exportedAt: Number.isNaN(exportedAt.getTime()) ? new Date(0) : exportedAt,
      workouts: workouts.length,
      gym: workouts.filter((w) => w.type === 'gym').length,
      runs: workouts.filter((w) => w.type !== 'gym').length,
      gpsPoints: tables.trackPoints.length,
      templates: tables.templates.length,
      favourites: tables.savedRoutes.length,
    },
  };
}

/** "arranque-copia-2026-11-29.json" */
export function backupFileName(now: Date): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `arranque-copia-${d}.json`;
}

/** Remind after 14 days without a backup (and only once there is something worth saving). */
export function needsBackupReminder(lastBackupAt: number | undefined, workoutCount: number, now = Date.now()): boolean {
  if (workoutCount < 3) return false;
  return !lastBackupAt || now - lastBackupAt > 14 * 86_400_000;
}
