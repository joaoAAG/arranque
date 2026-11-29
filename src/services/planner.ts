import type { LatLng } from '../domain/osmAreas';
import type { PlanRequest } from '../features/running/planner.worker';

export type PlannedLoop = { coords: LatLng[]; distanceM: number; seed: number };

let worker: Worker | null = null;
let seq = 0;

/** Plans loops in a Web Worker (with a timeout); resolves [] when there is no usable pack. */
export function planLoopsInBackground(args: Omit<PlanRequest, 'reqId'>, timeoutMs = 20_000): Promise<PlannedLoop[]> {
  worker ??= new Worker(new URL('../features/running/planner.worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  const reqId = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      w.terminate(); // a stuck computation: start fresh next time
      if (worker === w) worker = null;
      reject(new Error('planner-timeout'));
    }, timeoutMs);
    const onMessage = (e: MessageEvent<{ reqId: number; loops?: PlannedLoop[]; error?: string }>) => {
      if (e.data.reqId !== reqId) return;
      cleanup();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.loops ?? []);
    };
    const onError = (e: ErrorEvent) => {
      cleanup();
      if (worker === w) worker = null;
      reject(new Error(e.message || 'planner-crashed'));
    };
    const cleanup = () => {
      clearTimeout(timer);
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
    };
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError);
    w.postMessage({ reqId, ...args } satisfies PlanRequest);
  });
}
