/**
 * Keeps the screen on during a session (Screen Wake Lock API, iOS 16.4+; reliable in
 * home-screen apps from iOS 18.4). The lock is released by the OS whenever the page is hidden,
 * so it is re-acquired on every return to the foreground.
 */
export type WakeLockStatus = 'active' | 'unsupported' | 'failed' | 'off';

let sentinel: WakeLockSentinel | null = null;
let wanted = false;
let listener: ((s: WakeLockStatus) => void) | null = null;

async function acquire(): Promise<void> {
  if (!('wakeLock' in navigator)) return listener?.('unsupported');
  try {
    sentinel = await navigator.wakeLock.request('screen');
    listener?.('active');
    sentinel.addEventListener('release', () => {
      sentinel = null;
      if (wanted && document.visibilityState === 'visible') void acquire();
    });
  } catch {
    listener?.('failed');
  }
}

function onVisibility() {
  if (wanted && document.visibilityState === 'visible' && !sentinel) void acquire();
}

export async function keepScreenOn(onStatus: (s: WakeLockStatus) => void): Promise<void> {
  wanted = true;
  listener = onStatus;
  document.addEventListener('visibilitychange', onVisibility);
  await acquire();
}

export async function releaseScreen(): Promise<void> {
  wanted = false;
  listener?.('off');
  listener = null;
  document.removeEventListener('visibilitychange', onVisibility);
  try {
    await sentinel?.release();
  } catch {
    /* already released */
  }
  sentinel = null;
}
