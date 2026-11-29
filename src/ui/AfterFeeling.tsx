import { useState } from 'react';
import { db } from '../db/db';
import { setFeeling } from '../db/feelings';
import type { Feeling } from '../db/schema';
import { FeelingPicker } from './FeelingPicker';

/** "E agora, como te sentes?" on finish screens: saves straight to the workout. */
export function AfterFeeling({ workoutId, hasBefore }: { workoutId: string; hasBefore: boolean }) {
  const [value, setValue] = useState<Feeling | undefined>();
  const [saved, setSaved] = useState(false);

  if (saved) {
    return (
      <p className="w-full rounded-2xl bg-accent/15 p-4 text-center font-semibold text-accent">
        ✓ Guardado{hasBefore ? ' · +2 XP por registares antes e depois' : ''}
      </p>
    );
  }
  return (
    <div className="w-full text-left">
      <FeelingPicker title="E agora, como te sentes?" value={value} onChange={setValue} />
      {value && (
        <button
          type="button"
          onClick={async () => {
            await setFeeling(db, workoutId, 'after', value);
            setSaved(true);
          }}
          className="mt-3 h-14 w-full rounded-2xl bg-surface-2 font-display text-xl font-extrabold uppercase active:bg-line"
        >
          Guardar
        </button>
      )}
    </div>
  );
}
