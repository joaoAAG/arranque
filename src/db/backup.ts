import type { ArranqueDB } from './db';
import { BACKUP_TABLES, PRIVATE_SETTINGS, buildBackup, type BackupFile } from '../domain/backup';
import { seedDatabase } from './seed';

export async function exportBackup(db: ArranqueDB, appVersion: string, now = new Date()): Promise<BackupFile> {
  return db.transaction('r', BACKUP_TABLES.map((t) => db.table(t)), async () => {
    const entries = await Promise.all(BACKUP_TABLES.map(async (t) => [t, await db.table(t).toArray()] as const));
    return buildBackup(Object.fromEntries(entries) as BackupFile['tables'], now, appVersion);
  });
}

/**
 * Replaces all backed-up data with the file's content. Device-only things are kept:
 * secret settings (API key), downloaded map caches. Any in-progress session is dropped.
 */
export async function importBackup(db: ArranqueDB, backup: BackupFile): Promise<void> {
  const tables = [...BACKUP_TABLES.map((t) => db.table(t)), db.activeRun];
  await db.transaction('rw', tables, async () => {
    const keep = (await db.settings.toArray()).filter((s) => PRIVATE_SETTINGS.has(s.key));
    for (const t of BACKUP_TABLES) await db.table(t).clear();
    await db.activeRun.clear();
    for (const t of BACKUP_TABLES) {
      let rows = backup.tables[t] ?? [];
      if (t === 'settings') rows = (rows as { key: string }[]).filter((s) => !PRIVATE_SETTINGS.has(s.key));
      if (t === 'trackPoints') rows = (rows as { id?: number }[]).map(({ id: _id, ...p }) => p); // let auto-ids be reassigned
      if (rows.length) await db.table(t).bulkAdd(rows);
    }
    if (keep.length) await db.settings.bulkPut(keep);
  });
  // A backup from an older app version may lack newer seed exercises.
  await db.settings.delete('seedVersion');
  await seedDatabase(db);
}
