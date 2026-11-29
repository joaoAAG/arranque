import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { useSetting } from '../../db/settings';
import { loadPaceFactor, planCompletions } from '../../db/runs';
import { deleteRoute, saveRoute } from '../../db/routes';
import { ensureHomePack, packCovers, packIsFresh } from '../../db/areaPack';
import { buildWalkGraph, planLoops, type WalkGraph } from '../../domain/walkGraph';
import type { AreaPack } from '../../db/schema';
import { C25K_PLAN } from '../../data/c25k';
import { nextSession } from '../../domain/plan';
import { estimateDistanceM } from '../../domain/estimate';
import { formatDistance } from '../../domain/geo';
import type { LatLng, MapAreas } from '../../domain/osmAreas';
import {
  avoidPolygonsFor,
  dedupeRoutes,
  evaluateRoutes,
  hasProblems,
  nightWarning,
  offsetPoint,
  problemPoints,
  safetyWarnings,
  samplePolyline,
  type ScoredRoute,
} from '../../domain/routes';
import { isDarkOutside, sunTimes } from '../../domain/sun';
import { OrsError, orsErrorMessage, roundTrip } from '../../services/ors';
import { fetchMapAreas } from '../../services/overpass';
import { PageHeader } from '../../ui/PageHeader';
import { BigButton } from '../../ui/BigButton';
import { Chip } from '../../ui/Chip';
import { RoutesMap } from './RoutesMap';

type Phase = 'idle' | 'pack' | 'routing' | 'areas' | 'detour' | 'done' | 'error';
const LETTERS = ['A', 'B', 'C'];
/** Candidates requested per suggestion; the best 3 are shown. */
const CANDIDATES = 6;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function RoutesPage() {
  const home = useSetting('home');
  const bearing = useSetting('homeBearing');
  const orsKey = useSetting('orsKey');
  const favourites = useLiveQuery(() => db.savedRoutes.orderBy('createdAt').reverse().toArray(), []);
  const planData = useLiveQuery(async () => ({ done: await planCompletions(db), factor: await loadPaceFactor(db) }), []);

  const next = planData ? nextSession(C25K_PLAN, new Set(planData.done.keys())) : null;
  const nextKm = next ? Math.round(estimateDistanceM(next.segments, planData?.factor ?? 1) / 100) / 10 : null;
  const [km, setKm] = useState<number | null>(null);
  const targetKm = km ?? nextKm ?? 3;

  const autoNight = home ? isDarkOutside(new Date(), home.lat, home.lng) : false;
  const [nightOverride, setNightOverride] = useState<boolean | null>(null);
  const night = nightOverride ?? autoNight;
  const sunset = home ? sunTimes(new Date(), home.lat, home.lng)?.sunset : undefined;

  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [raw, setRaw] = useState<{ coords: LatLng[]; distanceM: number; seed?: number }[]>([]);
  const [areas, setAreas] = useState<MapAreas | null>(null);
  const [selected, setSelected] = useState(0);
  const [viewingFav, setViewingFav] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [mode, setMode] = useState<'local' | 'ors' | null>(null);
  const abort = useRef<AbortController | null>(null);

  // Re-rank instantly when switching day/night (no new requests).
  const results: ScoredRoute[] = useMemo(
    () => (raw.length ? dedupeRoutes(evaluateRoutes(raw, areas ?? { green: [], water: [], lit: [], roads: [] }, night)).slice(0, 3) : []),
    [raw, areas, night],
  );

  if (home === undefined || orsKey === undefined) return <PageHeader back title="Percursos" />;

  if (!home) {
    return (
      <>
        <PageHeader back subtitle="Perto de casa" title="Percursos" />
        <main className="space-y-4 px-5">
          <div className="rounded-3xl bg-surface p-5">
            <p className="text-5xl">🗺️</p>
            <p className="mt-3 font-display text-3xl font-extrabold uppercase">Falta configurar</p>
            <ul className="mt-3 space-y-2 text-lg">
              <li>{home ? '✅' : '⬜'} A tua casa (alfinete no mapa)</li>
              <li>{orsKey ? '✅' : '➖'} Chave do OpenRouteService (opcional, plano B)</li>
            </ul>
          </div>
          <Link
            to="/settings"
            className="flex min-h-16 items-center justify-center rounded-2xl bg-accent font-display text-2xl font-extrabold uppercase text-accent-ink"
          >
            Ir às definições
          </Link>
        </main>
      </>
    );
  }

  const generate = async (forNight: boolean = night) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setViewingFav(null);
    setError('');
    setRaw([]);
    setAreas(null);
    setSelected(0);
    try {
      // 1. Neighbourhood data (cached for 30 days): makes the safety checks local and reliable.
      setPhase('pack');
      const pack = await ensureHomePack(db, home, { signal: ctrl.signal }).catch((e) => {
        if ((e as Error).name === 'AbortError') throw e;
        return null;
      });
      setPhase('routing');

      // 2a. Plan A: draw the loops on the iPhone over the neighbourhood network (our own rules).
      if (pack && pack.areas.roads?.some((r) => r.nodes)) {
        await new Promise((r) => setTimeout(r, 30)); // let the spinner paint
        const graph = graphFor(pack, forNight);
        const loops = planLoops(graph, home, targetKm * 1000, CANDIDATES, Math.random() * 60);
        if (loops.length) {
          setAreas(pack.areas);
          setRaw(loops);
          setMode('local');
          setPhase('done');
          return;
        }
      }

      // 2b. Plan B: OpenRouteService (needs the key), then check + detour.
      if (!orsKey) throw new Error('no-data');
      setMode('ors');
      const start = offsetPoint(home, 150, bearing ?? 0);
      const seedBase = Math.floor(Math.random() * 1000);
      const settled = await Promise.allSettled(
        Array.from({ length: CANDIDATES }, (_, i) => roundTrip(orsKey, start, targetKm * 1000, seedBase + (i + 1) * 17, ctrl.signal)),
      );
      const ok = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      if (ok.length === 0) {
        const first = settled.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
        throw first?.reason ?? new OrsError('no-route');
      }
      setRaw(ok);
      setPhase('areas');
      const areasFor = (routes: LatLng[][]) =>
        pack && packCovers(pack, routes) ? Promise.resolve(pack.areas) : fetchAreasFor(routes, ctrl.signal);
      const a = await areasFor(ok.map((r) => r.coords));
      setAreas(a);

      // Second pass: re-request the best routes with detours around their problems
      // (no sidewalk, private property, busy-road crossings without a zebra).
      if (a) {
        const best = dedupeRoutes(evaluateRoutes(ok, a, night)).slice(0, 3).filter(hasProblems);
        if (best.length) {
          setPhase('detour');
          const retried = await Promise.allSettled(
            best.map((r) =>
              roundTrip(orsKey, start, targetKm * 1000, r.seed ?? seedBase, ctrl.signal, avoidPolygonsFor(problemPoints(r), start)),
            ),
          );
          const extra = retried.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
          if (extra.length) {
            const a2 = await areasFor(extra.map((r) => r.coords));
            if (a2) {
              setAreas(a2 === a ? a : mergeAreas(a, a2));
              setRaw([...ok, ...extra]);
            }
          }
        }
      }
      setPhase('done');
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setError(
        e instanceof OrsError
          ? orsErrorMessage(e.code)
          : (e as Error).message === 'no-data'
            ? 'Não consegui descarregar o mapa do bairro e não há chave do OpenRouteService. Tenta outra vez daqui a pouco.'
            : 'Algo correu mal. Tenta outra vez.',
      );
      setPhase('error');
    }
  };

  const showFavourite = async (id: string) => {
    const f = favourites?.find((x) => x.id === id);
    if (!f) return;
    setViewingFav(id);
    setRaw([{ coords: f.coords, distanceM: f.distanceM }]);
    setSelected(0);
    setPhase('areas');
    const pack = await db.areaPacks.get('home');
    setAreas(pack && packCovers(pack, [f.coords]) ? pack.areas : await fetchAreasFor([f.coords]));
    setPhase('done');
  };

  const sel = results[selected];
  const busy = phase === 'pack' || phase === 'routing' || phase === 'areas' || phase === 'detour';

  return (
    <>
      <PageHeader back subtitle="Perto de casa" title="Percursos" />
      <main className="space-y-4 px-5">
        <section>
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-muted">Distância</p>
          <div className="flex flex-wrap gap-2">
            {nextKm && (
              <Chip active={km === null} onClick={() => setKm(null)}>
                {`Próxima sessão ≈ ${nextKm.toLocaleString('pt-PT')} km`}
              </Chip>
            )}
            {[2, 3, 4, 5].map((k) => (
              <Chip key={k} active={km === k} onClick={() => setKm(k)}>
                {`${k} km`}
              </Chip>
            ))}
          </div>
        </section>

        <section className="flex rounded-2xl bg-surface p-1">
          {[false, true].map((n) => (
            <button
              key={String(n)}
              type="button"
              onClick={() => {
                setNightOverride(n === autoNight ? null : n);
                // Local planner uses different costs by night: recompute (instant).
                if (mode === 'local' && raw.length && !viewingFav && n !== night) void generate(n);
              }}
              className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold uppercase tracking-wider ${
                night === n ? 'bg-surface-2 text-fg' : 'text-muted'
              }`}
            >
              {n ? '🌙 Noite · iluminado' : '☀️ Dia · verde'}
            </button>
          ))}
        </section>
        {autoNight && nightOverride === null && (
          <p className="-mt-2 text-sm text-muted">Já está a escurecer: dou prioridade a ruas iluminadas.</p>
        )}
        {!autoNight && sunset && (
          <p className="-mt-2 text-sm text-muted">
            Pôr do sol às {sunset.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}.
          </p>
        )}

        <BigButton onClick={() => void generate()} disabled={busy}>
          {phase === 'pack' ? 'A preparar o mapa do bairro…' : phase === 'routing' ? 'A desenhar percursos…' : phase === 'areas' ? 'A ver passeios, verde e luz…' : phase === 'detour' ? 'A desviar de zonas perigosas…' : results.length ? '↻ Outros 3 percursos' : 'Sugerir 3 percursos'}
        </BigButton>
        {phase === 'error' && <p className="rounded-2xl bg-danger/15 p-4 font-semibold text-danger">{error}</p>}

        {(raw.length > 0 || busy) && (
          <RoutesMap
            routes={results.length ? results.map((r) => r.coords) : raw.map((r) => r.coords)}
            selected={selected}
            onSelect={setSelected}
            areas={areas}
            showLight={night}
            hazards={sel ? [...sel.hazards, ...sel.crossings.unsafe.map((p) => [p])] : []}
            home={home}
            className="h-80"
          />
        )}
        {areas && (
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-[#2f9e44]" /> verde</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-5 rounded bg-[#FF4D4F]" /> sem passeio / privado</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-[#FF4D4F]" /> travessia sem passadeira</span>
            {night && (
              <>
                <span className="flex items-center gap-1.5"><span className="h-1 w-5 rounded bg-[#FFD43B]" /> iluminada</span>
                <span className="flex items-center gap-1.5"><span className="h-1 w-5 rounded border-t-2 border-dashed border-[#FF4D4F]" /> sem luz</span>
              </>
            )}
          </p>
        )}
        {phase === 'pack' && (
          <p className="text-sm text-muted">Só da primeira vez: descarrego ruas, passeios e passadeiras à volta de casa (pode levar até 1 minuto).</p>
        )}
        {phase === 'done' && !areas && (
          <p className="rounded-2xl bg-danger/15 p-4 font-semibold text-danger">
            ⚠️ Não consegui verificar passeios, zonas privadas e passadeiras (o servidor do OpenStreetMap não respondeu). Estes
            percursos não foram verificados: tenta outra vez daqui a pouco.
          </p>
        )}

        {results.length > 0 && phase === 'done' && (
          <ul className="space-y-2">
            {results.map((r, i) => {
              const warn = night ? nightWarning(r.light) : null;
              const safety = areas ? safetyWarnings(r) : [];
              const isSel = i === selected;
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => setSelected(i)}
                    className={`w-full rounded-2xl p-4 text-left transition ${isSel ? 'bg-surface ring-2 ring-accent' : 'bg-surface/60'}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-2xl font-extrabold uppercase">
                        {viewingFav ? '⭐ Favorito' : `Percurso ${LETTERS[i]}`}
                        {i === 0 && !viewingFav && results.length > 1 && (
                          <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle font-sans text-xs text-accent-ink">
                            {night ? 'melhor à noite' : 'mais verde'}
                          </span>
                        )}
                      </span>
                      <span className="font-display text-2xl font-extrabold">{formatDistance(r.distanceM)}</span>
                    </div>
                    <p className="mt-1 text-base">
                      🌳 {pct(r.green)} verde · 🚶 {pct(r.walk.safe)} com passeio · 💡 {pct(r.light.lit)} iluminado
                    </p>
                    {safety.map((w) => (
                      <p key={w} className="mt-1 text-sm font-semibold text-danger">
                        {w}
                      </p>
                    ))}
                    {areas && safety.length === 0 && r.walk.unknown < 0.25 && (
                      <p className="mt-1 text-sm font-semibold text-accent">✓ Passeios e passadeiras OK (segundo o mapa)</p>
                    )}
                    {areas && r.walk.unknown >= 0.25 && (
                      <p className="mt-1 text-sm font-semibold text-walk">
                        ℹ️ {pct(r.walk.unknown)} em ruas sem informação de passeio no mapa
                      </p>
                    )}
                    {warn && <p className="mt-1 text-sm font-semibold text-walk">{warn}</p>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {sel && phase === 'done' && !viewingFav && (
          naming === null ? (
            <BigButton variant="secondary" onClick={() => setNaming(`${formatDistance(sel.distanceM)} · ${sel.green >= 0.3 ? 'verde' : 'bairro'}`)}>
              ⭐ Guardar percurso {LETTERS[selected]}
            </BigButton>
          ) : (
            <div className="flex gap-2">
              <input
                value={naming}
                onChange={(e) => setNaming(e.target.value)}
                maxLength={40}
                className="h-14 min-w-0 flex-1 rounded-2xl bg-surface px-4 text-lg text-fg focus:outline-2 focus:outline-accent"
                aria-label="Nome do percurso"
              />
              <button
                type="button"
                onClick={async () => {
                  await saveRoute(db, sel, naming);
                  setNaming(null);
                }}
                className="h-14 rounded-2xl bg-accent px-5 font-display text-xl font-extrabold uppercase text-accent-ink"
              >
                Guardar
              </button>
            </div>
          )
        )}

        <p className="text-xs text-muted">
          Sugestões com dados do OpenStreetMap: passeios e iluminação nem sempre estão registados, por isso confirma sempre
          no terreno, sobretudo à noite.{' '}
          {mode === 'ors'
            ? 'Sem mapa do bairro: percursos do OpenRouteService (pedidos a partir de um ponto a ~150 m de casa).'
            : 'Os percursos são desenhados no teu iPhone com o mapa do bairro: nunca por vias privadas, preferindo caminhos pedonais e passeios, e atravessando avenidas em passadeiras ou semáforos.'}
        </p>

        <PackStatus home={home} />

        {favourites && favourites.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-widest text-muted">⭐ Favoritos</h2>
            <ul className="space-y-2">
              {favourites.map((f) => (
                <li key={f.id} className="flex items-stretch overflow-hidden rounded-2xl bg-surface">
                  <button type="button" onClick={() => void showFavourite(f.id)} className="min-w-0 flex-1 p-4 text-left active:bg-surface-2">
                    <span className="block truncate text-lg font-semibold">{f.name}</span>
                    <span className="block text-sm text-muted">
                      {formatDistance(f.distanceM)} · 🌳 {pct(f.green)}
                      {f.walkSafe !== undefined && ` · 🚶 ${pct(f.walkSafe)}`} · 💡 {pct(f.lit)}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Apagar ${f.name}`}
                    onClick={() => window.confirm(`Apagar “${f.name}”?`) && void deleteRoute(db, f.id)}
                    className="w-14 border-l border-line text-muted active:bg-surface-2"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}

/** Green/water areas + every street along the candidate routes (sidewalks and lighting). */
async function fetchAreasFor(routes: LatLng[][], signal?: AbortSignal): Promise<MapAreas | null> {
  const samples = routes.flatMap((c) => samplePolyline(c, 100));
  const near = routes.map((c) => samplePolyline(c, 120).map((p) => [p.lat, p.lng] as LatLng));
  return fetchMapAreas(samples, signal, { near }).catch(() => null);
}

function mergeAreas(a: MapAreas, b: MapAreas): MapAreas {
  return {
    green: [...a.green, ...b.green],
    water: [...a.water, ...b.water],
    lit: [...(a.lit ?? []), ...(b.lit ?? [])],
    roads: [...(a.roads ?? []), ...(b.roads ?? [])],
    crossings: [...(a.crossings ?? []), ...(b.crossings ?? [])],
  };
}

/** "Mapa do bairro" freshness + manual refresh. */
function PackStatus({ home }: { home: { lat: number; lng: number } }) {
  const pack = useLiveQuery(() => db.areaPacks.get('home'), []);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const fresh = packIsFresh(pack, home);
  const days = pack ? Math.floor((Date.now() - pack.fetchedAt) / 86_400_000) : 0;
  const refresh = async () => {
    setState('loading');
    try {
      await ensureHomePack(db, home, { force: true });
      setState('idle');
    } catch {
      setState('error');
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-4 text-sm">
      <span className="text-muted">
        🗺️ Mapa do bairro:{' '}
        {state === 'loading'
          ? 'a atualizar…'
          : state === 'error'
            ? 'falhou, tenta mais tarde'
            : fresh
              ? `${(pack.areas.roads?.length ?? 0).toLocaleString('pt-PT')} ruas · ${days === 0 ? 'hoje' : `há ${days} dias`}`
              : 'ainda não descarregado'}
      </span>
      <button type="button" onClick={refresh} disabled={state === 'loading'} className="shrink-0 font-semibold text-accent disabled:opacity-40">
        Atualizar
      </button>
    </div>
  );
}

/** Graph cache: building it from ~5k streets takes a moment, reuse it while the pack is the same. */
const graphCache = new Map<string, WalkGraph>();
function graphFor(pack: AreaPack, night: boolean): WalkGraph {
  const key = `${pack.fetchedAt}:${night}`;
  let g = graphCache.get(key);
  if (!g) {
    graphCache.clear();
    g = buildWalkGraph(pack.areas, night);
    graphCache.set(key, g);
  }
  return g;
}
