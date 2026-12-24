// Screen Wake Lock wrapper for iOS 16.4+ PWAs during batch Stockfish analysis

let sentinel: WakeLockSentinel | null = null;

export async function acquireWakeLock(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && !sentinel) {
      sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        sentinel = null;
      });
    }
  } catch {
    // Silent fallback if unsupported or battery saver blocks wake lock
    sentinel = null;
  }
}

export async function releaseWakeLock(): Promise<void> {
  try {
    if (sentinel) {
      await sentinel.release();
      sentinel = null;
    }
  } catch {
    sentinel = null;
  }
}
