import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

/** Typed settings stored in the `settings` table (device only). */
export interface SettingsMap {
  /** Exact home location (never sent anywhere). */
  home: { lat: number; lng: number };
  /** Random bearing (deg) chosen once; route requests start ~150 m away in this direction. */
  homeBearing: number;
  /** OpenRouteService API key. */
  orsKey: string;
  /** First day using the app (prorates the first week). */
  startedOn: string;
  /** Workouts per week (default 4). */
  weeklyGoal: number;
  /** Highest level already celebrated (level-up animation shows once). */
  seenLevel: number;
  /** Last successful export (epoch ms). */
  lastBackupAt: number;
  /** Reminders (Web Push via the user's Cloudflare Worker). */
  pushUrl: string;
  /** Shared secret with the worker (never exported). */
  pushToken: string;
  pushReminders: { days: number[]; time: string }[];
  pushEnabled: boolean;
}

export async function getSetting<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K] | undefined> {
  return (await db.settings.get(key))?.value as SettingsMap[K] | undefined;
}

export async function setSetting<K extends keyof SettingsMap>(key: K, value: SettingsMap[K]): Promise<void> {
  await db.settings.put({ key, value });
}

export async function deleteSetting(key: keyof SettingsMap): Promise<void> {
  await db.settings.delete(key);
}

/** Reactive setting; `undefined` while loading, `null` when not set. */
export function useSetting<K extends keyof SettingsMap>(key: K): SettingsMap[K] | null | undefined {
  return useLiveQuery(async () => (await getSetting(key)) ?? null, [key]);
}
