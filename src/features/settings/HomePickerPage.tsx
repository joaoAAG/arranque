import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSetting, setSetting } from '../../db/settings';
import { darkTiles, emojiIcon, loadLeaflet } from '../../ui/leaflet';
import { BigButton } from '../../ui/BigButton';
import { BackIcon } from '../../ui/icons';

const LISBON = { lat: 38.7223, lng: -9.1393 };

/** Full-screen map: tap (or drag the 🏠) to set home. Stored only on this device. */
export function HomePickerPage() {
  const navigate = useNavigate();
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const markerRef = useRef<import('leaflet').Marker | null>(null);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [L, home] = await Promise.all([loadLeaflet(), getSetting('home')]);
      if (cancelled || !el.current) return;
      const map = L.map(el.current, { zoomControl: false }).setView(home ?? LISBON, home ? 17 : 13);
      mapRef.current = map;
      darkTiles(L, 'labels').addTo(map);

      const place = (p: { lat: number; lng: number }) => {
        setPin(p);
        if (markerRef.current) markerRef.current.setLatLng(p);
        else {
          markerRef.current = L.marker(p, { icon: emojiIcon(L, '🏠', 44), draggable: true }).addTo(map);
          markerRef.current.on('dragend', () => {
            const ll = markerRef.current!.getLatLng();
            setPin({ lat: ll.lat, lng: ll.lng });
          });
        }
      };
      if (home) place(home);
      map.on('click', (e: import('leaflet').LeafletMouseEvent) => place({ lat: e.latlng.lat, lng: e.latlng.lng }));
      if (!home) centerOnMe(map);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  const centerOnMe = (map = mapRef.current) => {
    if (!map || !('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        map.setView([pos.coords.latitude, pos.coords.longitude], 17);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const save = async () => {
    if (!pin) return;
    await setSetting('home', pin);
    if ((await getSetting('homeBearing')) === undefined) await setSetting('homeBearing', Math.floor(Math.random() * 360));
    navigate(-1);
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-bg">
      <div ref={el} className="flex-1" />
      <div className="pt-safe pointer-events-none absolute inset-x-0 top-0 z-[500] flex items-start justify-between px-4">
        <button
          type="button"
          aria-label="Voltar"
          onClick={() => navigate(-1)}
          className="pointer-events-auto flex size-12 items-center justify-center rounded-full bg-black/80"
        >
          <BackIcon />
        </button>
        <button
          type="button"
          onClick={() => centerOnMe()}
          className="pointer-events-auto h-12 rounded-full bg-black/80 px-4 text-sm font-bold"
        >
          {locating ? 'A localizar…' : '📍 Onde estou'}
        </button>
      </div>
      <div className="pb-safe z-[500] space-y-3 rounded-t-[2rem] bg-surface px-5 pt-5">
        <p className="font-display text-3xl font-extrabold uppercase">A tua casa</p>
        <p className="text-muted">
          {pin ? 'Arrasta o 🏠 para afinar.' : 'Toca no mapa para pôr o 🏠.'} Fica guardada só neste iPhone: os percursos são
          pedidos a partir de um ponto a ~150 m, nunca da tua porta.
        </p>
        <BigButton onClick={save} disabled={!pin} className="mb-3">
          Guardar casa
        </BigButton>
      </div>
    </div>
  );
}
