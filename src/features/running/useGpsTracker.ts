import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../../db/db';
import { loadTrackPoints, saveTrackPoints } from '../../db/runs';
import { addPoint, emptyTrack, MAX_ACCURACY_M, rollingPace, trackFromPoints, type GeoPoint, type TrackAccumulator } from '../../domain/geo';
import { watchGps } from '../../services/gps';

export type GpsStatus = 'off' | 'searching' | 'good' | 'weak' | 'denied' | 'unsupported';

const FLUSH_MS = 10_000;

/**
 * Records the GPS track of the active run: filters noise, keeps a live distance/pace,
 * and writes accepted points to IndexedDB every 10 s (and whenever the app is hidden).
 */
export function useGpsTracker(runId: string | null, tracking: boolean, seg: number) {
  const [status, setStatus] = useState<GpsStatus>('off');
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [distanceM, setDistanceM] = useState(0);
  const [pace, setPace] = useState<number | null>(null);

  const track = useRef<TrackAccumulator>(emptyTrack());
  const recent = useRef<GeoPoint[]>([]);
  const buffer = useRef<GeoPoint[]>([]);
  const loadedFor = useRef<string | null>(null);
  const segRef = useRef(seg);
  segRef.current = seg;

  const flush = useCallback(async () => {
    if (!runId || buffer.current.length === 0) return;
    const batch = buffer.current;
    buffer.current = [];
    await saveTrackPoints(db, runId, batch);
  }, [runId]);

  // Restore distance from points already saved (recovery after reload).
  useEffect(() => {
    if (!runId || loadedFor.current === runId) return;
    loadedFor.current = runId;
    void loadTrackPoints(db, runId).then((pts) => {
      track.current = trackFromPoints(pts);
      recent.current = pts.slice(-30);
      setDistanceM(track.current.distanceM);
    });
  }, [runId]);

  // Watch position only while tracking.
  useEffect(() => {
    if (!runId || !tracking) {
      setStatus((s) => (s === 'denied' || s === 'unsupported' ? s : 'off'));
      return;
    }
    setStatus('searching');
    const stop = watchGps(
      (raw) => {
        const p = { ...raw, seg: segRef.current };
        setAccuracy(p.acc);
        setStatus(p.acc <= MAX_ACCURACY_M ? 'good' : 'weak');
        const { acc, verdict } = addPoint(track.current, p);
        if (verdict !== 'anchor' && verdict !== 'accepted') return;
        track.current = acc;
        buffer.current.push(p);
        recent.current = [...recent.current.slice(-40), p];
        setDistanceM(acc.distanceM);
        setPace(rollingPace(recent.current, p.t));
      },
      (e) => setStatus(e === 'denied' ? 'denied' : e === 'unsupported' ? 'unsupported' : 'weak'),
    );
    const timer = setInterval(() => void flush(), FLUSH_MS);
    const onHide = () => document.visibilityState === 'hidden' && void flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      stop();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      void flush();
    };
  }, [runId, tracking, flush]);

  // Pace goes stale if no fresh points arrive.
  useEffect(() => {
    if (!tracking) setPace(null);
  }, [tracking]);

  return { status, accuracy, distanceM, pace, flush };
}
