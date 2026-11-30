/** GPX 1.1 export of a recorded track (to compare with Strava & co.). Pure. */
import type { GeoPoint } from './geo';

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export function buildGpx(name: string, points: GeoPoint[]): string {
  const segs = new Map<number, GeoPoint[]>();
  for (const p of [...points].sort((a, b) => a.t - b.t)) {
    const s = p.seg ?? 0;
    if (!segs.has(s)) segs.set(s, []);
    segs.get(s)!.push(p);
  }
  const trksegs = [...segs.values()]
    .map(
      (pts) =>
        `    <trkseg>\n${pts
          .map(
            (p) =>
              `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lng.toFixed(7)}">${p.alt !== undefined ? `<ele>${p.alt.toFixed(1)}</ele>` : ''}<time>${new Date(p.t).toISOString()}</time><hdop>${(p.acc / 5).toFixed(1)}</hdop></trkpt>`,
          )
          .join('\n')}\n    </trkseg>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Arranque" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(name)}</name>${points[0] ? `<time>${new Date(points[0].t).toISOString()}</time>` : ''}</metadata>
  <trk>
    <name>${esc(name)}</name>
${trksegs}
  </trk>
</gpx>
`;
}
