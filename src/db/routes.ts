import type { ArranqueDB } from './db';
import { newId } from './db';
import type { SavedRoute } from './schema';
import type { ScoredRoute } from '../domain/routes';

export async function saveRoute(db: ArranqueDB, route: ScoredRoute, name: string, now = Date.now()): Promise<string> {
  const id = newId();
  const row: SavedRoute = {
    id,
    name: name.trim() || 'Percurso',
    createdAt: now,
    distanceM: Math.round(route.distanceM),
    coords: route.coords,
    green: route.green,
    lit: route.light.lit,
    unlit: route.light.unlit,
    walkSafe: route.walk.safe,
    walkRisky: route.walk.risky,
  };
  await db.savedRoutes.add(row);
  return id;
}

export async function deleteRoute(db: ArranqueDB, id: string): Promise<void> {
  await db.savedRoutes.delete(id);
}
