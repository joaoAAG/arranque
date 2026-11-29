/**
 * Voice coach on top of the Web Speech API (pt-PT).
 * iOS only lets audio/speech start from a user gesture, so call `unlockSpeech()` inside the
 * "Começar" tap; after that, speak() works from timers too (while the app is in the foreground).
 */

let voice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const norm = (l: string) => l.replace('_', '-').toLowerCase();
  return (
    voices.find((v) => norm(v.lang) === 'pt-pt' && /joana/i.test(v.name)) ??
    voices.find((v) => norm(v.lang) === 'pt-pt') ??
    voices.find((v) => norm(v.lang).startsWith('pt')) ??
    null
  );
}

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function initSpeech(): void {
  if (!speechSupported()) return;
  voice = pickVoice();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    voice = pickVoice();
  });
}

export function speak(text: string): void {
  if (!speechSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel(); // never queue stale instructions
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pt-PT';
  if (voice) u.voice = voice;
  u.rate = 1;
  u.volume = 1;
  synth.speak(u);
}

/** Must run inside a user gesture (tap). Speaks a short phrase to unlock audio on iOS. */
export function unlockSpeech(firstPhrase: string): void {
  if (!speechSupported()) return;
  if (!voice) voice = pickVoice();
  speak(firstPhrase);
}

export function stopSpeech(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}
