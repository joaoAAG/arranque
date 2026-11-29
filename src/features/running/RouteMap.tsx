import { useEffect, useRef, useState } from 'react';
import type { GeoPoint } from '../../domain/geo';
import type { MapAreas } from '../../domain/osmAreas';

interface Props {
  points: GeoPoint[];
  /** Green/water areas to highlight (optional; drawn when available). */
  areas?: MapAreas | null;
  className?: string;
}

// CARTO "Dark Matter" without labels: clean, roads as subtle grey lines. Free with attribution.
const TILES = 'https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png';
const ATTRIBUTION = '© OpenStreetMap © CARTO';

const GREEN = { color: '#2f7d3a', fillColor: '#2f9e44', fillOpacity: 0.42, weight: 0 };
const WATER = { color: '#12405a', fillColor: '#1b5f86', fillOpacity: 0.45, weight: 0 };

/**
 * Clean dark route map: no labels, green areas highlighted, route in lime with a dark casing.
 * Leaflet is loaded lazily. Tiles need internet; the route itself is local data.
 */
export function RouteMap({ points, areas, className = '' }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const areasLayer = useRef<import('leaflet').LayerGroup | null>(null);
  const LRef = useRef<typeof import('leaflet') | null>(null);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);

  // Map + route.
  useEffect(() => {
    if (!el.current || points.length < 2) return;
    let cancelled = false;

    void (async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet/dist/leaflet.css');
      if (cancelled || !el.current) return;
      LRef.current = L;

      const map = L.map(el.current, { zoomControl: false, attributionControl: true });
      mapRef.current = map;
      const tiles = L.tileLayer(TILES, { maxZoom: 19, subdomains: 'abcd', attribution: ATTRIBUTION, detectRetina: true });
      tiles.on('tileerror', () => setOffline(true));
      tiles.addTo(map);

      areasLayer.current = L.layerGroup().addTo(map);

      // One polyline per tracking segment (pauses are gaps, not straight lines).
      const bySeg = new Map<number, [number, number][]>();
      for (const p of points) {
        const s = p.seg ?? 0;
        if (!bySeg.has(s)) bySeg.set(s, []);
        bySeg.get(s)!.push([p.lat, p.lng]);
      }
      const lines: import('leaflet').Polyline[] = [];
      for (const latlngs of bySeg.values()) {
        L.polyline(latlngs, { color: '#000', weight: 9, opacity: 0.6, lineCap: 'round', lineJoin: 'round' }).addTo(map);
        lines.push(L.polyline(latlngs, { color: '#C6FF00', weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(map));
      }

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

  // Green / water areas (arrive later, from cache or Overpass).
  useEffect(() => {
    const L = LRef.current;
    const layer = areasLayer.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    if (!areas) return;
    for (const ring of areas.water) L.polygon(ring, { ...WATER, interactive: false }).addTo(layer);
    for (const ring of areas.green) L.polygon(ring, { ...GREEN, interactive: false }).addTo(layer);
  }, [areas, ready]);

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
        <p className="absolute inset-x-3 bottom-6 z-[500] rounded-xl bg-black/80 p-2 text-center text-xs text-muted">
          Sem internet: o mapa de fundo não carrega, mas o percurso está guardado.
        </p>
      )}
    </div>
  );
}
