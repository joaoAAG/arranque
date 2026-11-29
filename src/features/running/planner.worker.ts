/// <reference lib="webworker" />
/**
 * Plans loops off the main thread so the UI never freezes. Reads the cached neighbourhood
 * pack straight from IndexedDB and keeps the built graph between requests.
 */
import { db } from '../../db/db';
import { buildWalkGraph, planLoops, type Strictness, type WalkGraph } from '../../domain/walkGraph';

export interface PlanRequest {
  reqId: number;
  home: { lat: number; lng: number };
  targetM: number;
  night: boolean;
  strictness: Strictness;
  count: number;
  offset: number;
}

let cache: { key: string; graph: WalkGraph } | null = null;

self.onmessage = async (e: MessageEvent<PlanRequest>) => {
  const { reqId, home, targetM, night, strictness, count, offset } = e.data;
  try {
    const pack = await db.areaPacks.get('home');
    if (!pack || !pack.areas.roads?.some((r) => r.nodes)) {
      self.postMessage({ reqId, loops: [] });
      return;
    }
    const key = `${pack.fetchedAt}:${night}:${strictness}`;
    if (cache?.key !== key) cache = { key, graph: buildWalkGraph(pack.areas, night, strictness) };
    self.postMessage({ reqId, loops: planLoops(cache.graph, home, targetM, count, offset) });
  } catch (err) {
    self.postMessage({ reqId, error: String(err) });
  }
};
