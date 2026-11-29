import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../db/db';
import { logQuickWorkout } from '../../db/progress';
import { formatDayLabel, toDateKey } from '../../domain/date';
import { Sheet } from '../../ui/Sheet';
import { BigButton } from '../../ui/BigButton';

type Kind = 'gym' | 'run' | 'walk';
const KINDS: { k: Kind; emoji: string; label: string }[] = [
  { k: 'gym', emoji: '🏋️', label: 'Ginásio' },
  { k: 'run', emoji: '🏃', label: 'Corrida' },
  { k: 'walk', emoji: '🚶', label: 'Caminhada' },
];

const lastDays = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return toDateKey(d);
  });

/** Big "Registar treino" sheet: start something now, or log one done without the app. */
export function QuickLogSheet({ onClose, onLogged }: { onClose: () => void; onLogged: () => void }) {
  const navigate = useNavigate();
  const [manual, setManual] = useState(false);
  const [kind, setKind] = useState<Kind>('gym');
  const [date, setDate] = useState(() => toDateKey(Date.now()));
  const [minutes, setMinutes] = useState(45);

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  return (
    <Sheet label="Registar treino" onClose={onClose}>
      {!manual ? (
        <>
          <h2 className="font-display text-4xl font-extrabold uppercase">Bora treinar</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Tile emoji="🏋️" label="Ginásio" onClick={() => go('/gym')} />
            <Tile emoji="🏃" label="Plano C25K" onClick={() => go('/running')} />
            <Tile emoji="👟" label="Corrida livre" onClick={() => go('/running/free/run')} />
            <Tile emoji="🚶" label="Caminhada" onClick={() => go('/running/free/walk')} />
          </div>
          <button
            type="button"
            onClick={() => setManual(true)}
            className="mt-5 w-full py-3 text-center font-semibold text-muted underline underline-offset-4"
          >
            Já treinei sem a app → registo rápido
          </button>
        </>
      ) : (
        <div className="space-y-4">
          <h2 className="font-display text-4xl font-extrabold uppercase">Registo rápido</h2>
          <div className="grid grid-cols-3 gap-2">
            {KINDS.map(({ k, emoji, label }) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setMinutes(k === 'gym' ? 45 : k === 'run' ? 30 : 30);
                }}
                aria-pressed={kind === k}
                className={`flex min-h-20 flex-col items-center justify-center rounded-2xl text-sm font-bold ${
                  kind === k ? 'bg-accent text-accent-ink' : 'bg-bg text-muted'
                }`}
              >
                <span className="text-2xl">{emoji}</span>
                {label}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="text-sm font-semibold uppercase tracking-widest text-muted">Quando</span>
            <select
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-2 h-14 w-full appearance-none rounded-2xl bg-bg px-4 text-lg text-fg"
            >
              {lastDays(7).map((d) => (
                <option key={d} value={d}>
                  {formatDayLabel(d)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="text-sm font-semibold uppercase tracking-widest text-muted">Duração</span>
            <div className="mt-2 flex items-center gap-3">
              <button type="button" aria-label="Menos 5 minutos" onClick={() => setMinutes((m) => Math.max(5, m - 5))} className="size-14 rounded-2xl bg-bg text-2xl font-bold">
                −
              </button>
              <p className="flex-1 text-center font-display text-4xl font-extrabold">{minutes} min</p>
              <button type="button" aria-label="Mais 5 minutos" onClick={() => setMinutes((m) => Math.min(240, m + 5))} className="size-14 rounded-2xl bg-bg text-2xl font-bold">
                +
              </button>
            </div>
            {kind === 'walk' && minutes < 10 && <p className="mt-2 text-sm text-muted">Caminhadas com menos de 10 min não contam para a meta.</p>}
          </div>
          <BigButton
            onClick={async () => {
              await logQuickWorkout(db, { type: kind, date, minutes });
              onLogged();
              onClose();
            }}
          >
            Registar ✓
          </BigButton>
        </div>
      )}
    </Sheet>
  );
}

function Tile({ emoji, label, onClick }: { emoji: string; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-3xl bg-bg font-display text-xl font-extrabold uppercase active:scale-[0.97]"
    >
      <span className="text-4xl">{emoji}</span>
      {label}
    </button>
  );
}
