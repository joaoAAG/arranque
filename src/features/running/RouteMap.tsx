import { useEffect, useRef, useState } from 'react';
import type { GeoPoint } from '../../domain/geo';
import type { MapAreas, RoadKind } from '../../domain/osmAreas';
import { dotIcon, loadLeaflet } from '../../ui/leaflet';

interface Props {
  points: GeoPoint[];
  /** OSM areas + roads around the route; the basemap is drawn from these (no tile server). */
  areas?: MapAreas | null;
  className?: string;
}

const GREEN = { color: '#2f7d3a', fillColor: '#2f9e44', fillOpacity: 0.4, weight: 0, interactive: false };
const WATER = { color: '#12405a', fillColor: '#1b5f86', fillOpacity: 0.45, weight: 0, interactive: false };
const ROAD: Record<RoadKind, { color: string; weight: number; opacity: number; dashArray?: string }> = {
  major: { color: '#4a4a4a', weight: 3, opacity: 0.9 },
  minor: { color: '#353535', weight: 2, opacity: 0.9 },
  path: { color: '#3f6b46', weight: 1.5, opacity: 0.9, dashArray: '3 4' },
};

/**
 * Clean, label-free route map drawn entirely by the app: streets as subtle grey lines, footpaths
 * greenish, parks green, water blue, the route in lime with a dark casing. Works offline once the
 * OSM data for this run is cached.
 */
export function RouteMap({ points, areas, className = '' }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const baseLayer = useRef<import('leaflet').LayerGroup | null>(null);
  const LRef = useRef<typeof import('leaflet') | null>(null);
  const [ready, setReady] = useState(false);

  // Map + route.
  useEffect(() => {
    if (!el.current || points.length < 2) return;
    let cancelled = false;

    void (async () => {
      const L = await loadLeaflet();
      if (cancelled || !el.current) return;
      LRef.current = L;

      const map = L.map(el.current, { zoomControl: false, attributionControl: true, preferCanvas: true });
      map.attributionControl.setPrefix(false).addAttribution('© OpenStreetMap');
      mapRef.current = map;
      baseLayer.current = L.layerGroup().addTo(map);

      // One polyline per tracking segment (pauses are gaps, not straight lines).
      const bySeg = new Map<number, [number, number][]>();
      for (const p of points) {
        const s = p.seg ?? 0;
        if (!bySeg.has(s)) bySeg.set(s, []);
        bySeg.get(s)!.push([p.lat, p.lng]);
      }
      const routePane = map.createPane('route');
      routePane.style.zIndex = '450';
      const lines: import('leaflet').Polyline[] = [];
      for (const latlngs of bySeg.values()) {
        L.polyline(latlngs, { pane: 'route', color: '#000', weight: 9, opacity: 0.7, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(map);
        lines.push(
          L.polyline(latlngs, { pane: 'route', color: '#C6FF00', weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(map),
        );
      }

      const first = points[0]!;
      const last = points.at(-1)!;
      L.marker([first.lat, first.lng], { icon: dotIcon(L, '#38BDF8'), interactive: false }).addTo(map);
      L.marker([last.lat, last.lng], { icon: dotIcon(L, '#FF7A1A'), interactive: false }).addTo(map);

      map.fitBounds(L.featureGroup(lines).getBounds(), { padding: [28, 28] });
      setReady(true);
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [points]);

  // Self-drawn basemap: roads, then water and green areas.
  useEffect(() => {
    const L = LRef.current;
    const layer = baseLayer.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    if (!areas) return;
    for (const r of areas.roads ?? []) L.polyline(r.coords, { ...ROAD[r.kind], interactive: false, lineCap: 'round' }).addTo(layer);
    for (const ring of areas.water) L.polygon(ring, WATER).addTo(layer);
    for (const ring of areas.green) L.polygon(ring, GREEN).addTo(layer);
  }, [areas, ready]);

  if (points.length < 2) {
    return (
      <div className={`flex items-center justify-center rounded-3xl bg-surface p-6 text-center text-muted ${className}`}>
        Sem percurso GPS nesta sessão.
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-[#0d0d0d] ${className}`}>
      <div ref={el} className="h-full w-full !bg-[#0d0d0d]" />
    </div>
  );
}
