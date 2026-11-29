import { useState } from 'react';
import { WEEK_TAGLINES, type PlanSession } from '../../data/c25k';
import { describeMain, sessionStats, shortDuration } from '../../domain/plan';
import { formatDayLabel, toDateKey } from '../../domain/date';
import type { PlanCompletion } from '../../db/runs';
import { Sheet } from '../../ui/Sheet';
import { BigButton } from '../../ui/BigButton';
import { IntervalLegend } from './IntervalBar';
import { SessionPreview } from './SessionPreview';
import { estimateDistanceM, formatKmApprox } from '../../domain/estimate';

interface Props {
  session: PlanSession;
  isNext: boolean;
  completions: PlanCompletion[];
  onStart: () => void;
  onLogManual: (date: string) => Promise<void>;
  onUndo: (workoutId: string) => Promise<void>;
  onClose: () => void;
  /** Personal pace factor (null = default beginner speeds). */
  paceFactor: number | null;
}

const lastDays = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return toDateKey(d);
  });

export function SessionSheet({ session, isNext, completions, onStart, onLogManual, onUndo, onClose, paceFactor }: Props) {
  const stats = sessionStats(session.segments);
  const [manual, setManual] = useState(false);
  const [date, setDate] = useState(() => toDateKey(Date.now()));
  const done = completions.length > 0;

  return (
    <Sheet onClose={onClose} label={session.title}>
      <p className="text-sm font-semibold uppercase tracking-widest text-muted">{WEEK_TAGLINES[session.week - 1]}</p>
      <h2 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none">{session.title}</h2>
      {done && (
        <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-accent/15 px-3 py-1 text-sm font-semibold text-accent">
          ✓ Feita {completions.length > 1 ? `${completions.length}×` : ''} · {formatDayLabel(completions[0]!.date).toLowerCase()}
        </p>
      )}

      <div className="mt-5">
        <SessionPreview segments={session.segments} />
        <div className="mt-3">
          <IntervalLegend />
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-2 text-center">
        <Stat label="Total" value={shortDuration(stats.totalSec)} />
        <Stat label="A correr" value={shortDuration(stats.runSec)} accent />
        <Stat label="Maior corrida" value={shortDuration(stats.longestRunSec)} />
        <Stat
          label={paceFactor ? 'Distância (o teu ritmo)' : 'Distância estimada'}
          value={formatKmApprox(estimateDistanceM(session.segments, paceFactor ?? 1))}
        />
      </dl>

      <p className="mt-4 rounded-2xl bg-bg p-4 text-base leading-relaxed">
        <span className="text-muted">Aquece 5 min →</span> <strong className="font-semibold">{describeMain(session.segments)}</strong>{' '}
        <span className="text-muted">→ arrefece 5 min</span>
      </p>

      <div className="mt-5 space-y-3">
        <BigButton onClick={onStart}>{done ? 'Repetir sessão' : isNext ? 'Bora correr 🏃' : 'Fazer esta sessão'}</BigButton>
        {done && !isNext && (
          <p className="text-center text-sm text-muted">Repetir não tem penalização: é treino a dobrar. 💪</p>
        )}

        {!manual ? (
          <button
            type="button"
            onClick={() => setManual(true)}
            className="w-full py-2 text-center text-sm font-semibold text-muted underline underline-offset-4"
          >
            Já fiz esta sessão sem a app
          </button>
        ) : (
          <div className="space-y-3 rounded-2xl bg-bg p-4">
            <label className="block">
              <span className="text-sm font-semibold uppercase tracking-widest text-muted">Quando</span>
              <select
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-2 h-14 w-full appearance-none rounded-2xl bg-surface px-4 text-lg text-fg"
              >
                {lastDays(7).map((d) => (
                  <option key={d} value={d}>
                    {formatDayLabel(d)}
                  </option>
                ))}
              </select>
            </label>
            <BigButton variant="secondary" onClick={() => onLogManual(date)}>
              Marcar como feita ✓
            </BigButton>
          </div>
        )}

        {done && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Apagar o registo mais recente desta sessão?')) void onUndo(completions[0]!.workoutId);
            }}
            className="w-full py-2 text-center text-sm font-semibold text-danger/80"
          >
            Apagar último registo
          </button>
        )}
      </div>
    </Sheet>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl bg-bg px-2 py-3">
      <dd className={`font-display text-3xl font-extrabold ${accent ? 'text-accent' : ''}`}>{value}</dd>
      <dt className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</dt>
    </div>
  );
}
