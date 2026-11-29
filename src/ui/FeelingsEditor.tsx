import { useState } from 'react';
import { db } from '../db/db';
import { setFeeling } from '../db/feelings';
import type { Feeling, Workout } from '../db/schema';
import { ENERGY, MOOD } from '../domain/feelings';
import { FeelingPicker } from './FeelingPicker';
import { Sheet } from './Sheet';
import { BigButton } from './BigButton';

/** History detail: before/after summary, editable afterwards. */
export function FeelingsEditor({ workout }: { workout: Workout }) {
  const [open, setOpen] = useState(false);
  const [before, setBefore] = useState<Feeling | undefined>(workout.feelingBefore);
  const [after, setAfter] = useState<Feeling | undefined>(workout.feelingAfter);
  const has = workout.feelingBefore || workout.feelingAfter;
  const note = workout.feelingAfter?.note ?? workout.feelingBefore?.note;

  return (
    <section className="rounded-3xl bg-surface p-4" aria-label="Como me senti">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold uppercase tracking-widest text-muted">Como me senti</p>
        <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-accent">
          {has ? 'Editar' : 'Adicionar'}
        </button>
      </div>
      {has ? (
        <div className="mt-3 grid grid-cols-[auto_1fr_1fr] items-center gap-x-4 gap-y-2 text-base">
          <span />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Antes</span>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Depois</span>
          <span className="text-sm text-muted">Energia</span>
          <Cell scale={ENERGY} v={workout.feelingBefore?.energy} />
          <Cell scale={ENERGY} v={workout.feelingAfter?.energy} />
          <span className="text-sm text-muted">Humor</span>
          <Cell scale={MOOD} v={workout.feelingBefore?.mood} />
          <Cell scale={MOOD} v={workout.feelingAfter?.mood} />
        </div>
      ) : (
        <p className="mt-2 text-muted">Ainda sem registo. Leva 5 segundos e ajuda a ver como o treino te faz bem.</p>
      )}
      {note && <p className="mt-3 rounded-2xl bg-bg p-3 text-sm italic">“{note}”</p>}

      {open && (
        <Sheet label="Como me senti" onClose={() => setOpen(false)}>
          <div className="space-y-3">
            <FeelingPicker title="Antes" value={before} onChange={setBefore} withNote={false} />
            <FeelingPicker title="Depois" value={after} onChange={setAfter} />
            <BigButton
              onClick={async () => {
                await setFeeling(db, workout.id, 'before', before);
                await setFeeling(db, workout.id, 'after', after);
                setOpen(false);
              }}
            >
              Guardar
            </BigButton>
          </div>
        </Sheet>
      )}
    </section>
  );
}

function Cell({ scale, v }: { scale: readonly { emoji: string; label: string }[]; v?: number }) {
  if (!v) return <span className="text-muted">—</span>;
  const o = scale[v - 1]!;
  return (
    <span className="flex items-center gap-2">
      <span className="text-2xl">{o.emoji}</span>
      <span className="text-sm">{o.label}</span>
    </span>
  );
}
