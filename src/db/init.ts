import { db } from './db';
import { seedDatabase } from './seed';
import { seedStarterTemplates } from './gym';

/** Runs once at startup: seeds data and asks the browser to keep storage persistent. */
export async function initDatabase(): Promise<void> {
  await seedDatabase(db);
  await seedStarterTemplates(db);
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    // Not supported — nothing to do.
  }
}
