import { useEffect, useRef, useState } from 'react';
import type { LatLng, MapAreas } from '../../domain/osmAreas';
import { darkTiles, dotIcon, emojiIcon, loadLeaflet } from '../../ui/leaflet';

interface Props {
  routes: LatLng[][];
  selected: number;
  onSelect: (i: number) => void;
  areas: MapAreas | null;
  /** Draw lit (yellow) and unlit (red dashed) streets. */
  showLight: boolean;
  home?: { lat: number; lng: number } | null;
  /** Stretches of the selected route without a sidewalk (drawn in red). */
  hazards?: LatLng[][];
  className?: string;
}

const GREEN = { color: '#2f7d3a', fillColor: '#2f9e44', fillOpacity: 0.38, weight: 0, interactive: false };
const WATER = { color: '#12405a', fillColor: '#1b5f86', fillOpacity: 0.42, weight: 0, interactive: false };

/** Candidate loops on a dark map with labels; tap a line to select it. */
export function RoutesMap({ routes, selected, onSelect, areas, showLight, home, hazards = [], className = '' }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const LRef = useRef<typeof import('leaflet') | null>(null);
  const layers = useRef<{ areas?: import('leaflet').LayerGroup; light?: import('leaflet').LayerGroup; routes?: import('leaflet').LayerGroup }>({});
  const [ready, setReady] = useState(false);
  const fitted = useRef<LatLng[][] | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Map lifecycle.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const L = await loadLeaflet();
      if (cancelled || !el.current) return;
      LRef.current = L;
      const map = L.map(el.current, { zoomControl: false }).setView(home ?? [38.7223, -9.1393], 15);
      mapRef.current = map;
      darkTiles(L).addTo(map);
      layers.current = {
        areas: L.layerGroup().addTo(map),
        light: L.layerGroup().addTo(map),
        routes: L.layerGroup().addTo(map),
      };
      if (home) L.marker(home, { icon: emojiIcon(L, '🏠', 32), interactive: false }).addTo(map);
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      fitted.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Green / water areas.
  useEffect(() => {
    const L = LRef.current;
    const g = layers.current.areas;
    if (!ready || !L || !g) return;
    g.clearLayers();
    for (const ring of areas?.water ?? []) L.polygon(ring, WATER).addTo(g);
    for (const ring of areas?.green ?? []) L.polygon(ring, GREEN).addTo(g);
  }, [areas, ready]);

  // Street lighting overlay.
  useEffect(() => {
    const L = LRef.current;
    const g = layers.current.light;
    if (!ready || !L || !g) return;
    g.clearLayers();
    if (!showLight) return;
    for (const w of areas?.lit ?? []) {
      L.polyline(w.coords, w.lit
        ? { color: '#FFD43B', weight: 2.5, opacity: 0.55, interactive: false }
        : { color: '#FF4D4F', weight: 2.5, opacity: 0.6, dashArray: '4 6', interactive: false }).addTo(g);
    }
  }, [areas, showLight, ready]);

  // Routes (selected on top, lime with dark casing).
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    const g = layers.current.routes;
    if (!ready || !L || !map || !g) return;
    g.clearLayers();
    const order = routes.map((_, i) => i).filter((i) => i !== selected);
    if (routes[selected]) order.push(selected);
    for (const i of order) {
      const coords = routes[i]!;
      const isSel = i === selected;
      if (isSel) L.polyline(coords, { color: '#000', weight: 10, opacity: 0.6, lineCap: 'round', interactive: false }).addTo(g);
      L.polyline(coords, {
        color: isSel ? '#C6FF00' : '#8a8a8a',
        weight: isSel ? 5 : 4,
        opacity: isSel ? 1 : 0.7,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(g);
      // Wide invisible hit area for fingers.
      L.polyline(coords, { color: '#000', weight: 24, opacity: 0 })
        .on('click', () => onSelectRef.current(i))
        .addTo(g);
      if (isSel && coords[0]) L.marker(coords[0], { icon: dotIcon(L, '#38BDF8'), interactive: false }).addTo(g);
    }
    for (const h of hazards) {
      if (h.length === 1) L.circleMarker(h[0]!, { radius: 6, color: '#FF4D4F', fillColor: '#FF4D4F', fillOpacity: 1, weight: 0, interactive: false }).addTo(g);
      else L.polyline(h, { color: '#FF4D4F', weight: 7, opacity: 1, lineCap: 'round', interactive: false }).addTo(g);
    }
    // Re-fit only when the set of routes changes, not when the selection changes.
    if (fitted.current !== routes) {
      fitted.current = routes;
      const all = routes.flat();
      if (all.length > 1) map.fitBounds(L.latLngBounds(all), { padding: [24, 24] });
    }
  }, [routes, selected, hazards, ready]);

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-surface ${className}`}>
      <div ref={el} className="h-full w-full" />
    </div>
  );
}
