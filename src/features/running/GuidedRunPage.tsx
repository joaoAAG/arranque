import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { C25K_PLAN, WEEK_TAGLINES, type PlanSession, type SegmentKind } from '../../data/c25k';
import { describeMain, sessionStats, shortDuration } from '../../domain/plan';
import { formatClock } from '../../domain/intervalTimer';
import { BigButton } from '../../ui/BigButton';
import { BackIcon } from '../../ui/icons';
import { Confetti } from '../../ui/Confetti';
import { IntervalBar } from './IntervalBar';
import { useRunSession } from './useRunSession';
import { GpsChip, GpsDeniedHelp } from './GpsChip';
import { formatDistance, formatPace } from '../../domain/geo';
import { speechSupported } from '../../services/speech';
import { PocketMode } from './PocketMode';
import { FeelingPicker } from '../../ui/FeelingPicker';
import { AfterFeeling } from '../../ui/AfterFeeling';
import { AudioModePicker } from '../../ui/AudioModePicker';
import type { Feeling } from '../../db/schema';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { loadPaceFactor } from '../../db/runs';
import { estimateDistanceM, formatKmApprox } from '../../domain/estimate';

/** Full-screen colour flood per phase — readable at a glance while moving. */
const SCREEN: Record<SegmentKind, { bg: string; fg: string; muted: string; word: string; emoji: string }> = {
  warmup: { bg: 'bg-[#0f2f3a]', fg: 'text-fg', muted: 'text-walk', word: 'Aquece', emoji: '🚶' },
  run: { bg: 'bg-run', fg: 'text-accent-ink', muted: 'text-accent-ink/70', word: 'Corre', emoji: '🏃' },
  walk: { bg: 'bg-walk', fg: 'text-accent-ink', muted: 'text-accent-ink/70', word: 'Anda', emoji: '🚶' },
  cooldown: { bg: 'bg-[#0f2f3a]', fg: 'text-fg', muted: 'text-walk', word: 'Arrefece', emoji: '🧘' },
};

const RUN_PEP = [
  'Tu consegues!',
  'Ritmo de conversa. Sem pressa.',
  'Ombros soltos, passos curtos.',
  'Cada segundo conta. 💪',
  'Respira. Está quase.',
  'Isto é o teu corpo a ficar mais forte.',
  'Olha para a frente, não para o relógio. 😉',
  'Mais devagar é melhor do que parar.',
];
const WALK_PEP = ['Recupera o fôlego.', 'Bebe um gole de água se precisares.', 'Boa! Aproveita para respirar fundo.', 'Anda com vontade.'];

export function GuidedRunPage() {
  const { sessionId } = useParams();
  const session = C25K_PLAN.find((s) => s.id === sessionId);
  if (!session) {
    return (
      <main className="pt-safe px-5">
        <p className="text-muted">Sessão não encontrada.</p>
        <Link to="/running" className="text-accent underline">
          Voltar ao plano
        </Link>
      </main>
    );
  }
  return <GuidedRun session={session} />;
}

function GuidedRun({ session }: { session: PlanSession }) {
  const navigate = useNavigate();
  const { status, snap, gps, voiceOn, wakeLock, actions } = useRunSession({ session, activity: 'run' });
  const [pocket, setPocket] = useState(false);
  const [before, setBefore] = useState<Feeling | undefined>();
  const paceFactor = useLiveQuery(() => loadPaceFactor(db), []) ?? null;
  const stats = useMemo(() => sessionStats(session.segments), [session]);
  const runIndexes = useMemo(
    () => session.segments.flatMap((s, i) => (s.kind === 'run' ? [i] : [])),
    [session],
  );

  // ── Pre-start, conflict, finished ─────────────────────────────────────────
  if (status.kind === 'loading') return <div className="min-h-full bg-bg" />;

  if (status.kind === 'conflict') {
    const other = C25K_PLAN.find((s) => s.id === status.other.planSessionId);
    return (
      <main className="pt-safe min-h-full space-y-4 px-5">
        <h1 className="font-display text-5xl font-extrabold uppercase">Sessão a decorrer</h1>
        <p className="text-lg text-muted">Tens outra sessão por acabar: {other?.title ?? 'corrida'}.</p>
        {other && <BigButton onClick={() => navigate(`/running/session/${other.id}`, { replace: true })}>Continuar essa</BigButton>}
        <BigButton variant="ghost" onClick={actions.discardOther}>
          Descartar e começar esta
        </BigButton>
      </main>
    );
  }

  if (status.kind === 'finished') {
    return (
      <Finished session={session} completed={status.completed} activeSec={status.activeSec} workoutId={status.workoutId} hasBefore={status.hasBefore} />
    );
  }

  if (status.kind === 'ready') {
    return (
      <main className="pt-safe min-h-full bg-bg px-5 pb-10">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Voltar" onClick={() => navigate(-1)} className="-ml-2 flex size-12 items-center justify-center rounded-full active:bg-surface">
            <BackIcon />
          </button>
          <VoiceToggle on={voiceOn} onToggle={actions.toggleVoice} />
        </div>
        <p className="mt-2 text-sm font-semibold uppercase tracking-widest text-muted">{WEEK_TAGLINES[session.week - 1]}</p>
        <h1 className="font-display text-6xl font-extrabold uppercase leading-[0.9]">
          Semana {session.week}
          <br />
          Sessão {session.day}
        </h1>

        <div className="mt-6 rounded-3xl bg-surface p-5">
          <IntervalBar segments={session.segments} size="lg" />
          <p className="mt-3 text-base">
            <span className="text-muted">Aquece 5 min →</span> <strong>{describeMain(session.segments)}</strong>{' '}
            <span className="text-muted">→ arrefece 5 min</span>
          </p>
          <p className="mt-2 text-sm text-muted">
            {shortDuration(stats.totalSec)} no total · {shortDuration(stats.runSec)} a correr ·{' '}
            <strong className="text-accent">{formatKmApprox(estimateDistanceM(session.segments, paceFactor ?? 1))}</strong>
          </p>
        </div>

        <details className="mt-4 rounded-3xl border border-walk/40 bg-walk/10 p-5 text-base">
          <summary className="cursor-pointer font-semibold text-walk">⚠️ Importante no iPhone</summary>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-fg/90">
            <li>
              <strong>Mantém a app aberta e o ecrã ligado.</strong> Se o ecrã bloquear ou mudares de app, o iOS pausa a
              voz (e, no próximo passo, o GPS).
            </li>
            <li>O tempo nunca se perde: ao voltar, a app acerta automaticamente onde estás no treino.</li>
            <li>
              Ao começar, a app pede acesso à <strong>localização</strong> para medir distância e ritmo. Escolhe
              “Permitir ao usar a app”.
            </li>
            <li>
              Vai no bolso? Usa o <strong>🌙 Modo bolso</strong>: ecrã quase preto (gasta muito pouco) e toques bloqueados,
              mas a voz continua.
            </li>
            <li>Podes ouvir música ou podcasts por cima. Sobe o volume do iPhone antes de começar.</li>
            <li>Se o iPhone estiver em modo silencioso, os sinais sonoros podem não tocar (a voz costuma tocar).</li>
          </ul>
        </details>

        {gps.status === 'denied' && (
          <div className="mt-4">
            <GpsDeniedHelp />
          </div>
        )}
        {!speechSupported() && <p className="mt-4 text-danger">Este browser não suporta voz. Segue as cores e o contador.</p>}

        <div className="mt-6">
          <FeelingPicker title="Como te sentes?" value={before} onChange={setBefore} withNote={false} />
        </div>
        <div className="mt-3">
          <AudioModePicker />
        </div>

        <BigButton onClick={() => void actions.start(before)} className="mt-6 min-h-24 text-4xl">
          Começar 🏃
        </BigButton>
        <p className="mt-3 text-center text-sm text-muted">Começa com 5 minutos a andar. Sem stress.</p>
      </main>
    );
  }

  // ── Live session (running / paused / recovered) ───────────────────────────
  if (!snap || !snap.segment) return <div className="min-h-full bg-bg" />;
  const phase = SCREEN[snap.segment.kind];
  const next = session.segments[snap.segmentIndex + 1];
  const runNumber = runIndexes.indexOf(snap.segmentIndex) + 1;
  const isLastRun = snap.segment.kind === 'run' && snap.segmentIndex === runIndexes.at(-1) && runIndexes.length > 1;
  const left = Math.ceil(snap.segmentRemainingSec);
  const countdown = left <= 3 && status.kind === 'running';
  const pep =
    snap.segment.kind === 'run'
      ? isLastRun
        ? 'Último intervalo! Dá tudo (com calma). 🔥'
        : RUN_PEP[snap.segmentIndex % RUN_PEP.length]
      : snap.segment.kind === 'walk'
        ? WALK_PEP[snap.segmentIndex % WALK_PEP.length]
        : snap.segment.kind === 'warmup'
          ? 'Passo rápido, braços a mexer.'
          : 'Já está! Abranda e respira. 🙌';
  const paused = status.kind === 'paused';

  return (
    <main
      className={`pt-safe pb-safe relative flex min-h-full flex-col overflow-hidden px-5 transition-colors duration-500 ${phase.bg} ${phase.fg}`}
    >
      {/* white flash on each phase change */}
      <div key={snap.segmentIndex} className="pointer-events-none absolute inset-0 animate-[flash_600ms_ease-out_forwards] bg-white opacity-0" />

      <header className="relative flex items-center justify-between">
        <div>
          <p className={`text-sm font-bold uppercase tracking-widest ${phase.muted}`}>
            S{session.week} · D{session.day}
          </p>
          <p className="font-display text-2xl font-extrabold uppercase">
            {snap.segment.kind === 'run' ? `Corrida ${runNumber} de ${runIndexes.length}` : phase.word}
          </p>
          <div className="mt-1">
            <GpsChip status={gps.status} accuracy={gps.accuracy} dark />
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPocket(true)}
            className="flex h-12 items-center gap-2 rounded-full bg-black/20 px-4 text-sm font-bold"
          >
            🌙 Bolso
          </button>
          <VoiceToggle on={voiceOn} onToggle={actions.toggleVoice} dark />
        </div>
      </header>

      <section className="relative flex flex-1 flex-col items-center justify-center text-center">
        <p key={`w${snap.segmentIndex}`} className="animate-[pop_400ms_ease-out] font-display text-7xl font-extrabold uppercase leading-none">
          <span className="inline-block animate-[bob_700ms_ease-in-out_infinite]">{phase.emoji}</span> {phase.word}
        </p>
        <p
          key={countdown ? `c${left}` : 'clock'}
          className={`mt-2 font-display font-extrabold leading-none tabular-nums ${
            countdown ? 'animate-[tick_400ms_ease-out] text-[min(42vw,13rem)]' : 'text-[min(34vw,10rem)]'
          }`}
          aria-live="off"
        >
          {countdown ? left : formatClock(snap.segmentRemainingSec)}
        </p>
        <p className={`mt-3 min-h-14 max-w-xs text-xl font-semibold ${phase.muted}`}>{pep}</p>
        <div className="mt-2 flex items-center gap-4 font-display text-3xl font-extrabold tabular-nums">
          <span>{formatDistance(gps.distanceM)}</span>
          <span className={phase.muted}>·</span>
          <span>
            {formatPace(gps.pace)}
            <span className={`ml-1 text-base ${phase.muted}`}>/km</span>
          </span>
        </div>
        {next && (
          <p className={`mt-2 text-base font-semibold uppercase tracking-wider ${phase.muted}`}>
            A seguir: {SCREEN[next.kind].word} {shortDuration(next.sec)}
          </p>
        )}
      </section>

      <div className="relative">
        <div className="rounded-2xl bg-black/25 p-3">
          <IntervalBar segments={session.segments} progress={snap.progress} />
          <div className="mt-2 flex justify-between text-sm font-semibold tabular-nums">
            <span>{formatClock(snap.elapsedSec)}</span>
            <span>faltam {formatClock(snap.totalRemainingSec)}</span>
          </div>
        </div>

        {(wakeLock === 'unsupported' || wakeLock === 'failed') && status.kind === 'running' && (
          <p className="mt-2 text-center text-xs font-semibold">
            ⚠️ Não consegui manter o ecrã ligado. Em Definições → Ecrã e brilho → Bloqueio automático, escolhe “Nunca” durante o treino.
          </p>
        )}

        <div className="mt-3 mb-4 flex gap-3">
          {paused ? (
            <button type="button" onClick={actions.resume} className="min-h-20 flex-[2] rounded-2xl bg-black font-display text-3xl font-extrabold uppercase text-accent active:scale-[0.98]">
              ▶ Continuar
            </button>
          ) : (
            <button type="button" onClick={actions.pause} className="min-h-20 flex-[2] rounded-2xl bg-black font-display text-3xl font-extrabold uppercase text-fg active:scale-[0.98]">
              ❚❚ Pausa
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Terminar já? A sessão conta como treino, mas não avança o plano.')) void actions.stopEarly();
            }}
            className="min-h-20 flex-1 rounded-2xl bg-black/30 font-display text-xl font-extrabold uppercase active:scale-[0.98]"
          >
            Terminar
          </button>
        </div>
      </div>

      {pocket && status.kind === 'running' && (
        <PocketMode
          label={phase.word}
          value={formatClock(snap.segmentRemainingSec)}
          glow={snap.segmentElapsedSec < 4}
          glowClass={snap.segment.kind === 'run' ? 'text-run/70' : 'text-walk/70'}
          glowKey={snap.segmentIndex}
          onUnlock={() => setPocket(false)}
        />
      )}

      {(paused || status.kind === 'recovered') && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/75 px-8 text-center text-fg backdrop-blur-sm">
          {status.kind === 'recovered' ? (
            <>
              <p className="text-6xl">👋</p>
              <p className="mt-3 font-display text-5xl font-extrabold uppercase">Estás de volta</p>
              <p className="mt-2 text-lg text-muted">O tempo continuou a contar. Toca para voltar a ouvir a voz.</p>
              <BigButton onClick={actions.continueRecovered} className="mt-8">
                Continuar
              </BigButton>
            </>
          ) : (
            <>
              <p className="font-display text-6xl font-extrabold uppercase">Em pausa</p>
              <p className="mt-2 text-lg text-muted">Respira. O treino espera por ti.</p>
              <BigButton onClick={actions.resume} className="mt-8">
                ▶ Continuar
              </BigButton>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Terminar já? A sessão conta como treino, mas não avança o plano.')) void actions.stopEarly();
                }}
                className="mt-4 py-3 font-semibold text-muted underline underline-offset-4"
              >
                Terminar aqui
              </button>
            </>
          )}
        </div>
      )}
    </main>
  );
}

function VoiceToggle({ on, onToggle, dark }: { on: boolean; onToggle: () => void; dark?: boolean }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? 'Desligar voz' : 'Ligar voz'}
      className={`flex h-12 items-center gap-2 rounded-full px-4 text-sm font-bold ${dark ? 'bg-black/20' : 'bg-surface'}`}
    >
      {on ? '🔊 Voz' : '🔇 Sem voz'}
    </button>
  );
}

function Finished({
  session,
  completed,
  activeSec,
  workoutId,
  hasBefore,
}: {
  session: PlanSession;
  completed: boolean;
  activeSec: number;
  workoutId: string | null;
  hasBefore: boolean;
}) {
  const navigate = useNavigate();
  const stats = sessionStats(session.segments);
  const idx = C25K_PLAN.findIndex((s) => s.id === session.id);
  const following = C25K_PLAN[idx + 1];
  const saved = completed || activeSec >= 60;

  return (
    <main className="pt-safe flex min-h-full flex-col items-center justify-center px-5 pb-10 text-center">
      {completed && <Confetti />}
      <p className="animate-[pop_500ms_ease-out] text-8xl">{completed ? '🏅' : '👏'}</p>
      <h1 className="mt-4 font-display text-6xl font-extrabold uppercase leading-none">
        {completed ? 'Sessão feita!' : saved ? 'Bom esforço!' : 'Fica para a próxima'}
      </h1>
      <p className="mt-2 text-lg text-muted">
        {session.title}
        {saved && ` · ${Math.max(1, Math.round(activeSec / 60))} min`}
      </p>

      {completed ? (
        <div className="mt-6 grid w-full grid-cols-2 gap-2">
          <div className="rounded-2xl bg-surface p-4">
            <p className="font-display text-4xl font-extrabold text-accent">{shortDuration(stats.runSec)}</p>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">a correr</p>
          </div>
          <div className="rounded-2xl bg-surface p-4">
            <p className="font-display text-4xl font-extrabold">{shortDuration(stats.longestRunSec)}</p>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">corrida mais longa</p>
          </div>
        </div>
      ) : (
        <p className="mt-4 max-w-sm text-lg">
          {saved
            ? 'Conta como treino para a tua semana. Quando quiseres, repete esta sessão: sem penalização.'
            : 'Menos de um minuto não fica registado. Amanhã há mais. 🙂'}
        </p>
      )}

      {completed && following && (
        <p className="mt-6 text-base text-muted">
          Próxima: <strong className="text-fg">{following.title}</strong> · {describeMain(following.segments)}
        </p>
      )}

      {workoutId && (
        <div className="mt-6 w-full">
          <AfterFeeling workoutId={workoutId} hasBefore={hasBefore} />
        </div>
      )}

      <div className="mt-6 w-full space-y-3">
        {workoutId && (
          <BigButton variant="secondary" onClick={() => navigate(`/running/history/${workoutId}`, { replace: true })}>
            Ver percurso e ritmo
          </BigButton>
        )}
        <BigButton onClick={() => navigate('/running', { replace: true })}>Ver o plano</BigButton>
        <BigButton variant="ghost" onClick={() => navigate('/', { replace: true })}>
          Início
        </BigButton>
      </div>
    </main>
  );
}
