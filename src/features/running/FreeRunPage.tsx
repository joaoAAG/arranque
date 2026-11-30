import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { C25K_PLAN } from '../../data/c25k';
import { formatClock } from '../../domain/intervalTimer';
import { averagePace, formatDistance, formatPace } from '../../domain/geo';
import { BigButton } from '../../ui/BigButton';
import { BackIcon } from '../../ui/icons';
import { Confetti } from '../../ui/Confetti';
import { useRunSession } from './useRunSession';
import { GpsChip, GpsDeniedHelp } from './GpsChip';
import { PocketMode } from './PocketMode';
import { FeelingPicker } from '../../ui/FeelingPicker';
import { AfterFeeling } from '../../ui/AfterFeeling';
import { AudioModePicker } from '../../ui/AudioModePicker';
import type { Feeling } from '../../db/schema';

type Activity = 'run' | 'walk';

const COPY: Record<Activity, { title: string; emoji: string; verb: string; bg: string; fg: string; muted: string }> = {
  run: { title: 'Corrida livre', emoji: '🏃', verb: 'A correr', bg: 'bg-run', fg: 'text-accent-ink', muted: 'text-accent-ink/70' },
  walk: { title: 'Caminhada', emoji: '🚶', verb: 'A andar', bg: 'bg-walk', fg: 'text-accent-ink', muted: 'text-accent-ink/70' },
};

export function FreeRunPage() {
  const { activity: param } = useParams();
  const activity: Activity = param === 'walk' ? 'walk' : 'run';
  // Remount when switching run ↔ walk so the session state resets cleanly.
  return <FreeRun key={activity} activity={activity} />;
}

function FreeRun({ activity }: { activity: Activity }) {
  const navigate = useNavigate();
  const { status, elapsedSec, gps, voiceOn, wakeLock, actions } = useRunSession({ activity });
  const [pocket, setPocket] = useState(false);
  const [before, setBefore] = useState<Feeling | undefined>();
  const c = COPY[activity];

  if (status.kind === 'loading') return <div className="min-h-full bg-bg" />;

  if (status.kind === 'conflict') {
    const other = status.other;
    const target = other.planSessionId
      ? `/running/session/${other.planSessionId}`
      : `/running/free/${other.activity ?? 'run'}`;
    const label = other.planSessionId
      ? (C25K_PLAN.find((s) => s.id === other.planSessionId)?.title ?? 'sessão do plano')
      : COPY[other.activity ?? 'run'].title;
    return (
      <main className="pt-safe min-h-full space-y-4 px-5">
        <h1 className="font-display text-5xl font-extrabold uppercase">Sessão a decorrer</h1>
        <p className="text-lg text-muted">Tens outra sessão por acabar: {label}.</p>
        <BigButton onClick={() => navigate(target, { replace: true })}>Continuar essa</BigButton>
        <BigButton variant="ghost" onClick={actions.discardOther}>
          Descartar e começar esta
        </BigButton>
      </main>
    );
  }

  if (status.kind === 'finished') {
    const saved = status.workoutId !== null;
    const pace = averagePace(gps.distanceM, status.activeSec);
    return (
      <main className="pt-safe flex min-h-full flex-col items-center justify-center px-5 pb-10 text-center">
        {saved && <Confetti count={24} />}
        <p className="animate-[pop_500ms_ease-out] text-8xl">{saved ? c.emoji : '🙂'}</p>
        <h1 className="mt-4 font-display text-6xl font-extrabold uppercase leading-none">
          {saved ? 'Feito!' : 'Fica para a próxima'}
        </h1>
        {saved ? (
          <div className="mt-6 grid w-full grid-cols-3 gap-2">
            <Stat value={formatDistance(gps.distanceM)} label="distância" />
            <Stat value={`${Math.max(1, Math.round(status.activeSec / 60))} min`} label="tempo" />
            <Stat value={formatPace(pace)} label="ritmo /km" />
          </div>
        ) : (
          <p className="mt-3 text-lg text-muted">Menos de um minuto não fica registado.</p>
        )}
        {saved && activity === 'walk' && status.activeSec < 600 && (
          <p className="mt-4 text-sm text-muted">Caminhadas com menos de 10 min ficam no histórico mas não contam para a meta semanal.</p>
        )}
        {saved && status.workoutId && (
          <div className="mt-6 w-full">
            <AfterFeeling workoutId={status.workoutId} hasBefore={status.hasBefore} />
          </div>
        )}
        <div className="mt-6 w-full space-y-3">
          {saved && (
            <BigButton variant="secondary" onClick={() => navigate(`/running/history/${status.workoutId}`, { replace: true })}>
              Ver percurso
            </BigButton>
          )}
          <BigButton onClick={() => navigate('/running', { replace: true })}>Voltar</BigButton>
        </div>
      </main>
    );
  }

  if (status.kind === 'ready') {
    return (
      <main className="pt-safe min-h-full bg-bg px-5 pb-10">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Voltar" onClick={() => navigate(-1)} className="-ml-2 flex size-12 items-center justify-center rounded-full active:bg-surface">
            <BackIcon />
          </button>
          <button type="button" onClick={actions.toggleVoice} className="flex h-12 items-center rounded-full bg-surface px-4 text-sm font-bold">
            {voiceOn ? '🔊 Voz' : '🔇 Sem voz'}
          </button>
        </div>

        <div className="mt-4 flex rounded-2xl bg-surface p-1">
          {(['run', 'walk'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => navigate(`/running/free/${a}`, { replace: true })}
              className={`flex h-14 flex-1 items-center justify-center gap-2 rounded-xl font-display text-xl font-extrabold uppercase ${
                a === activity ? 'bg-surface-2 text-fg' : 'text-muted'
              }`}
            >
              {COPY[a].emoji} {a === 'run' ? 'Correr' : 'Andar'}
            </button>
          ))}
        </div>

        <h1 className="mt-6 font-display text-6xl font-extrabold uppercase leading-[0.9]">{c.title}</h1>
        <p className="mt-2 text-lg text-muted">
          Sem plano, ao teu ritmo. A cada quilómetro digo-te a distância e o ritmo médio.
        </p>

        <ul className="mt-6 space-y-2 rounded-3xl border border-walk/40 bg-walk/10 p-5 text-base">
          <li>📍 A app vai pedir a localização: escolhe “Permitir ao usar a app”.</li>
          <li>🔆 Mantém a app aberta. Para o bolso, usa o 🌙 Modo bolso.</li>
          <li>🗺️ O percurso fica só no teu iPhone.</li>
        </ul>
        {gps.status === 'denied' && (
          <div className="mt-4">
            <GpsDeniedHelp />
          </div>
        )}

        <div className="mt-6">
          <FeelingPicker title="Como te sentes?" value={before} onChange={setBefore} withNote={false} />
        </div>
        <div className="mt-3">
          <AudioModePicker />
        </div>

        <BigButton onClick={() => void actions.start(before)} className="mt-6 min-h-24 text-4xl">
          Começar {c.emoji}
        </BigButton>
      </main>
    );
  }

  // ── Live ──────────────────────────────────────────────────────────────────
  const paused = status.kind === 'paused';
  const avg = averagePace(gps.distanceM, elapsedSec);
  return (
    <main className={`pt-safe pb-safe relative flex min-h-full flex-col px-5 ${c.bg} ${c.fg}`}>
      <header className="flex items-center justify-between">
        <div>
          <p className={`text-sm font-bold uppercase tracking-widest ${c.muted}`}>{c.title}</p>
          <div className="mt-1">
            <GpsChip status={gps.status} accuracy={gps.accuracy} dark />
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPocket(true)} className="flex h-12 items-center rounded-full bg-black/20 px-4 text-sm font-bold">
            🌙 Bolso
          </button>
          <button type="button" onClick={actions.toggleVoice} className="flex h-12 items-center rounded-full bg-black/20 px-4 text-sm font-bold">
            {voiceOn ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="font-display text-4xl font-extrabold uppercase">
          <span className="inline-block animate-[bob_700ms_ease-in-out_infinite]">{c.emoji}</span> {c.verb}
        </p>
        <p className="mt-2 font-display text-[min(30vw,9rem)] font-extrabold leading-none tabular-nums">
          {formatDistance(gps.distanceM).replace(' ', ' ')}
        </p>
        <p className={`text-sm font-bold uppercase tracking-widest ${c.muted}`}>distância</p>

        <div className="mt-6 grid w-full grid-cols-3 gap-2">
          <Live value={formatClock(elapsedSec)} label="tempo" />
          <Live value={formatPace(gps.pace)} label="ritmo agora" />
          <Live value={formatPace(avg)} label="ritmo médio" />
        </div>
      </section>

      {gps.status === 'denied' && <GpsDeniedHelp />}
      {(wakeLock === 'unsupported' || wakeLock === 'failed') && status.kind === 'running' && (
        <p className="mt-2 text-center text-xs font-semibold">
          ⚠️ Não consegui manter o ecrã ligado. Em Definições → Ecrã e brilho → Bloqueio automático, escolhe “Nunca”.
        </p>
      )}

      <div className="mt-3 mb-4 flex gap-3">
        <button type="button" onClick={actions.pause} className="min-h-20 flex-[2] rounded-2xl bg-black font-display text-3xl font-extrabold uppercase text-fg active:scale-[0.98]">
          ❚❚ Pausa
        </button>
        <button
          type="button"
          onClick={() => window.confirm('Terminar e guardar?') && void actions.stopEarly()}
          className="min-h-20 flex-1 rounded-2xl bg-black/30 font-display text-xl font-extrabold uppercase active:scale-[0.98]"
        >
          Terminar
        </button>
      </div>

      {pocket && status.kind === 'running' && (
        <PocketMode
          label={formatDistance(gps.distanceM)}
          value={formatClock(elapsedSec)}
          glow={false}
          glowClass=""
          glowKey="free"
          onUnlock={() => setPocket(false)}
        />
      )}

      {(paused || status.kind === 'recovered') && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/80 px-8 text-center text-fg backdrop-blur-sm">
          <p className="font-display text-6xl font-extrabold uppercase">{paused ? 'Em pausa' : 'Estás de volta'}</p>
          <p className="mt-2 text-lg text-muted">
            {paused ? 'A distância durante a pausa não conta.' : 'O tempo continuou a contar. Toca para continuar.'}
          </p>
          <BigButton onClick={paused ? actions.resume : actions.continueRecovered} className="mt-8">
            ▶ Continuar
          </BigButton>
          <button
            type="button"
            onClick={() => window.confirm('Terminar e guardar?') && void actions.stopEarly()}
            className="mt-4 py-3 font-semibold text-muted underline underline-offset-4"
          >
            Terminar aqui
          </button>
        </div>
      )}
    </main>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-surface p-3">
      <p className="font-display text-2xl font-extrabold whitespace-nowrap">{value}</p>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
    </div>
  );
}

function Live({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-black/15 p-3">
      <p className="font-display text-3xl font-extrabold tabular-nums">{value}</p>
      <p className="text-xs font-bold uppercase tracking-wider opacity-70">{label}</p>
    </div>
  );
}
