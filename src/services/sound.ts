/** Short beeps via Web Audio (countdown 3-2-1 and phase change). Unlock inside a tap on iOS. */
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    beep(1, 0.001); // silent tick to fully unlock on iOS
  } catch {
    ctx = null;
  }
}

export function beep(freq = 880, durationSec = 0.12, volume = 0.25): void {
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + durationSec + 0.02);
}

export const countdownBeep = () => beep(880, 0.12);
export const phaseBeep = () => {
  beep(1320, 0.18, 0.3);
};
