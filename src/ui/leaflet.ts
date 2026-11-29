/** Lazy Leaflet loader + shared basemaps (keeps Leaflet out of the startup bundle). */
export type Leaflet = typeof import('leaflet');

let loading: Promise<Leaflet> | null = null;
export function loadLeaflet(): Promise<Leaflet> {
  loading ??= (async () => {
    const L = (await import('leaflet')).default;
    await import('leaflet/dist/leaflet.css');
    return L;
  })();
  return loading;
}

const CARTO = 'https://{s}.basemaps.cartocdn.com/{style}/{z}/{x}/{y}{r}.png';
const ATTRIBUTION = '© OpenStreetMap © CARTO';

/** 'clean' = no labels (results); 'labels' = with street names (picking home, planning). */
export function darkTiles(L: Leaflet, variant: 'clean' | 'labels', onError?: () => void) {
  const layer = L.tileLayer(CARTO, {
    style: variant === 'clean' ? 'dark_nolabels' : 'dark_all',
    subdomains: 'abcd',
    maxZoom: 19,
    detectRetina: true,
    attribution: ATTRIBUTION,
  } as import('leaflet').TileLayerOptions);
  if (onError) layer.on('tileerror', onError);
  return layer;
}

export function dotIcon(L: Leaflet, color: string, size = 16) {
  return L.divIcon({
    className: '',
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:3px solid #0A0A0A"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function emojiIcon(L: Leaflet, emoji: string, size = 34) {
  return L.divIcon({
    className: '',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;font-size:${Math.round(size * 0.75)}px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.8))">${emoji}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size - 2],
  });
}
