/** Sunrise/sunset (simplified NOAA/suncalc algorithm). Runs entirely on-device. */
const rad = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const J0 = 0.0009;
const E = rad * 23.4397;

const toDays = (date: Date) => date.getTime() / DAY_MS - 0.5 + J1970 - J2000;
const fromJulian = (j: number) => new Date((j + 0.5 - J1970) * DAY_MS);
const meanAnomaly = (d: number) => rad * (357.5291 + 0.98560028 * d);
const eclipticLongitude = (M: number) =>
  M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + rad * 102.9372 + Math.PI;
const transitJ = (ds: number, M: number, L: number) => J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);

export interface SunTimes {
  sunrise: Date;
  sunset: Date;
}

/** Sunrise and sunset for the given day and place; null during polar day/night. */
export function sunTimes(date: Date, lat: number, lng: number): SunTimes | null {
  const lw = rad * -lng;
  const phi = rad * lat;
  const d = toDays(date);
  const n = Math.round(d - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const M = meanAnomaly(ds);
  const L = eclipticLongitude(M);
  const dec = Math.asin(Math.sin(E) * Math.sin(L));
  const jNoon = transitJ(ds, M, L);
  const h = -0.833 * rad;
  const cosW = (Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cosW < -1 || cosW > 1) return null;
  const w = Math.acos(cosW);
  const jSet = transitJ(J0 + (w + lw) / (2 * Math.PI) + n, M, L);
  const jRise = jNoon - (jSet - jNoon);
  return { sunrise: fromJulian(jRise), sunset: fromJulian(jSet) };
}

/** True from 30 min before sunset until 15 min after sunrise — time to prefer lit streets. */
export function isDarkOutside(now: Date, lat: number, lng: number): boolean {
  const t = sunTimes(now, lat, lng);
  if (!t) return false;
  return now.getTime() > t.sunset.getTime() - 30 * 60_000 || now.getTime() < t.sunrise.getTime() + 15 * 60_000;
}
