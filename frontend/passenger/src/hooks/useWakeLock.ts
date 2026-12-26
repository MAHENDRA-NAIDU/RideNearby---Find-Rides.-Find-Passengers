import { useEffect, useState } from 'react';

/**
 * Keeps the driver's phone screen awake while ON DUTY using the Screen Wake Lock API,
 * preventing browser GPS tracking from pausing when the device locks.
 */
export function useWakeLock(enabled: boolean): boolean {
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      setIsLocked(false);
      return;
    }

    let sentinel: any = null;
    let isCancelled = false;

    const requestLock = async () => {
      try {
        sentinel = await (navigator as any).wakeLock.request('screen');
        if (!isCancelled) {
          setIsLocked(true);
        }
        sentinel.addEventListener?.('release', () => {
          if (!isCancelled) setIsLocked(false);
        });
      } catch {
        if (!isCancelled) setIsLocked(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && enabled) {
        requestLock();
      }
    };

    requestLock();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel) {
        sentinel.release().catch(() => {});
      }
      setIsLocked(false);
    };
  }, [enabled]);

  return isLocked;
}
