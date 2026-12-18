import { sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { appSettings } from '../db/schema.js';

export interface AppSettings {
  churchName: string;
  eventYear: string;
  autoSync: boolean;
}

const DEFAULTS: AppSettings = {
  churchName: 'Our Church',
  eventYear: String(new Date().getFullYear()),
  autoSync: true,
};

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.select().from(appSettings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    churchName: map.get('churchName') ?? DEFAULTS.churchName,
    eventYear: map.get('eventYear') ?? DEFAULTS.eventYear,
    autoSync: map.has('autoSync') ? map.get('autoSync') === 'true' : DEFAULTS.autoSync,
  };
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (entries.length) {
    await db
      .insert(appSettings)
      .values(entries.map(([key, value]) => ({ key, value: String(value) })))
      .onConflictDoUpdate({ target: appSettings.key, set: { value: sql`excluded.value`, updatedAt: new Date() } });
  }
  return getSettings();
}
