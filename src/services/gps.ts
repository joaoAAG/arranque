import type { GeoPoint } from '../domain/geo';

export type GpsError = 'denied' | 'unavailable' | 'unsupported';

/** Thin wrapper over watchPosition. Returns a stop function. */
export function watchGps(onPoint: (p: GeoPoint) => void, onError: (e: GpsError) => void): () => void {
  if (!('geolocation' in navigator)) {
    onError('unsupported');
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (pos) =>
      onPoint({
        t: pos.timestamp || Date.now(),
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        acc: pos.coords.accuracy,
        alt: pos.coords.altitude ?? undefined,
      }),
    (err) => onError(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}
