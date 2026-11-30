import { useState } from 'react';
import { audioSessionSupported, getAudioMode, setAudioMode, type AudioMode } from '../services/audioSession';

const OPTIONS: { v: AudioMode; label: string; hint: string }[] = [
  { v: 'mix', label: 'Continua', hint: 'por cima' },
  { v: 'duck', label: 'Baixa', hint: 'ao falar' },
  { v: 'pause', label: 'Pausa', hint: 'ao falar' },
];

/** "🎵 Música durante o treino" selector (Spotify keeps playing / ducks / pauses). */
export function AudioModePicker() {
  const [mode, setMode] = useState<AudioMode>(getAudioMode);
  const supported = audioSessionSupported();
  return (
    <section className="rounded-3xl bg-surface p-4" aria-label="Música durante o treino">
      <p className="text-sm font-semibold uppercase tracking-widest text-muted">🎵 Música (Spotify…) quando a app fala</p>
      <div className="mt-2 flex rounded-2xl bg-bg p-1">
        {OPTIONS.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={mode === o.v}
            onClick={() => {
              setMode(o.v);
              setAudioMode(o.v);
            }}
            className={`flex min-h-12 flex-1 flex-col items-center justify-center rounded-xl ${mode === o.v ? 'bg-surface-2 text-fg' : 'text-muted'}`}
          >
            <span className="text-sm font-bold uppercase tracking-wider">{o.label}</span>
            <span className="text-[11px]">{o.hint}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        {supported
          ? mode === 'mix'
            ? 'A música não pára. Atenção: com o botão de silêncio ligado, a voz não se ouve.'
            : 'Experimenta e escolhe o que funciona melhor no teu iPhone.'
          : 'Este iOS não deixa escolher: atualiza o iPhone para iOS 17 ou mais recente.'}
      </p>
    </section>
  );
}
