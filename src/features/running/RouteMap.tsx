import { useEffect, useRef, useState } from 'react';
import type { GeoPoint } from '../../domain/geo';

interface Props {
  points: GeoPoint[];
  className?: string;
}

/**
 * Route map (Leaflet + OpenStreetMap tiles, dark via CSS filter). Leaflet is loaded lazily so it
 * doesn't weigh on app start. Tiles need internet; the route itself is local data.
 */
export function RouteMap({ points, className = '' }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    if (!el.current || points.length < 2) return;
    let map: import('leaflet').Map | undefined;
    let cancelled = false;

    void (async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet/dist/leaflet.css');
      if (cancelled || !el.current) return;

      map = L.map(el.current, { zoomControl: false, attributionControl: true });
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
        className: 'map-tiles-dark',
      });
      tiles.on('tileerror', () => setOffline(true));
      tiles.addTo(map);

      // One polyline per tracking segment (pauses are gaps, not straight lines).
      const bySeg = new Map<number, [number, number][]>();
      for (const p of points) {
        const s = p.seg ?? 0;
        if (!bySeg.has(s)) bySeg.set(s, []);
        bySeg.get(s)!.push([p.lat, p.lng]);
      }
      const lines = [...bySeg.values()].map((latlngs) =>
        L.polyline(latlngs, { color: '#C6FF00', weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(map!),
      );

      const first = points[0]!;
      const last = points.at(-1)!;
      const dot = (color: string) =>
        L.divIcon({
          className: '',
          html: `<span style="display:block;width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #0A0A0A"></span>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
      L.marker([first.lat, first.lng], { icon: dot('#38BDF8'), interactive: false }).addTo(map);
      L.marker([last.lat, last.lng], { icon: dot('#FF7A1A'), interactive: false }).addTo(map);

      map.fitBounds(L.featureGroup(lines).getBounds(), { padding: [24, 24] });
    })();

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [points]);

  if (points.length < 2) {
    return (
      <div className={`flex items-center justify-center rounded-3xl bg-surface p-6 text-center text-muted ${className}`}>
        Sem percurso GPS nesta sessão.
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-surface ${className}`}>
      <div ref={el} className="h-full w-full" />
      {offline && (
        <p className="absolute inset-x-3 bottom-3 z-[500] rounded-xl bg-black/80 p-2 text-center text-xs text-muted">
          Sem internet: o mapa de fundo não carrega, mas o percurso está guardado.
        </p>
      )}
    </div>
  );
}
