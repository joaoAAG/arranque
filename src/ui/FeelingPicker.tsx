import { useState } from 'react';
import type { Feeling, Scale } from '../db/schema';
import { ENERGY, MOOD } from '../domain/feelings';

interface Props {
  title: string;
  value?: Feeling;
  onChange: (f: Feeling | undefined) => void;
  /** Show the optional note field. */
  withNote?: boolean;
}

/** Two big emoji scales (energy, mood) 1–5 + optional note. Sweaty-finger friendly. */
export function FeelingPicker({ title, value, onChange, withNote = true }: Props) {
  const [noteOpen, setNoteOpen] = useState(!!value?.note);
  // Local draft so a half-filled answer (only energy) never invents the other value.
  const [draft, setDraft] = useState<Partial<Feeling>>(value ?? {});

  const set = (patch: Partial<Feeling>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (next.energy && next.mood) onChange(next as Feeling);
  };

  return (
    <section className="rounded-3xl bg-surface p-4" aria-label={title}>
      <div className="flex items-baseline justify-between">
        <h3 className="font-display text-2xl font-extrabold uppercase">{title}</h3>
        {(draft.energy || draft.mood) && (
          <button
            type="button"
            onClick={() => {
              setDraft({});
              onChange(undefined);
            }}
            className="text-sm font-semibold text-muted"
          >
            Limpar
          </button>
        )}
      </div>
      <Scale5 label="Energia" options={ENERGY} selected={draft.energy} onPick={(v) => set({ energy: v })} />
      <Scale5 label="Humor" options={MOOD} selected={draft.mood} onPick={(v) => set({ mood: v })} />
      {withNote &&
        (noteOpen ? (
          <textarea
            value={draft.note ?? ''}
            onChange={(e) => set({ note: e.target.value })}
            placeholder="Nota (opcional): dormi mal, dia de calor, joelho a queixar-se…"
            maxLength={280}
            rows={2}
            className="mt-3 w-full resize-none rounded-2xl bg-bg p-3 text-base text-fg placeholder:text-muted focus:outline-2 focus:outline-accent"
          />
        ) : (
          <button type="button" onClick={() => setNoteOpen(true)} className="mt-3 text-sm font-semibold text-muted underline underline-offset-4">
            + Adicionar nota
          </button>
        ))}
    </section>
  );
}

function Scale5({
  label,
  options,
  selected,
  onPick,
}: {
  label: string;
  options: readonly { v: number; emoji: string; label: string }[];
  selected?: number;
  onPick: (v: Scale) => void;
}) {
  const sel = options.find((o) => o.v === selected);
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">
        {label}
        {sel && <span className="ml-2 normal-case tracking-normal text-fg">· {sel.label}</span>}
      </p>
      <div className="mt-1.5 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const on = o.v === selected;
          return (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${label}: ${o.label} (${o.v} de 5)`}
              onClick={() => onPick(o.v as Scale)}
              className={`flex h-14 items-center justify-center rounded-2xl text-3xl transition active:scale-90 ${
                on ? 'scale-105 bg-accent/20 ring-2 ring-accent' : selected ? 'bg-bg opacity-45' : 'bg-bg'
              }`}
            >
              {o.emoji}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Read-only compact display: "⚡ 4 · 🙂 4". */
export function FeelingBadge({ f }: { f: Feeling }) {
  return (
    <span className="inline-flex items-center gap-2 text-base">
      <span aria-label={`Energia ${f.energy} de 5`}>{ENERGY[f.energy - 1]!.emoji}</span>
      <span aria-label={`Humor ${f.mood} de 5`}>{MOOD[f.mood - 1]!.emoji}</span>
    </span>
  );
}
