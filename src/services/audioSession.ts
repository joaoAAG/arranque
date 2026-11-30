/**
 * How the app's voice/beeps interact with music (Spotify…), via the Audio Session API
 * (Safari 16.4+/iOS 17+). Without it, iOS decides (usually pauses the music).
 *  - duck:  'transient' → music gets quieter while the app speaks (default)
 *  - mix:   'ambient'   → plays over the music, music keeps going (respects the silent switch)
 *  - pause: 'playback'  → music pauses (iOS default for web audio)
 */
export type AudioMode = 'mix' | 'duck' | 'pause';
const KEY = 'arranque.audioMode';

interface AudioSessionLike {
  type: string;
}

export function audioSessionSupported(): boolean {
  return typeof navigator !== 'undefined' && 'audioSession' in navigator;
}

export function getAudioMode(): AudioMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'mix' || v === 'pause' ? v : 'duck';
  } catch {
    return 'duck';
  }
}

export function setAudioMode(mode: AudioMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* ignore */
  }
  applyAudioMode(mode);
}

export function applyAudioMode(mode: AudioMode = getAudioMode()): void {
  const session = (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;
  if (!session) return;
  try {
    session.type = mode === 'mix' ? 'ambient' : mode === 'duck' ? 'transient' : 'playback';
  } catch {
    /* unsupported value */
  }
}
