import { useEffect, useState } from 'react';

/**
 * usePinCountdown
 * Returns live remaining seconds for a waiting pin, decrementing every second.
 * Returns 0 if already expired or if expiresAt is null.
 */
export function usePinCountdown(expiresAt: string | Date | null): number {
  const getRemaining = (): number => {
    if (!expiresAt) return 0;
    const diff = new Date(expiresAt).getTime() - Date.now();
    return Math.max(0, Math.round(diff / 1000));
  };

  const [remaining, setRemaining] = useState<number>(getRemaining);

  useEffect(() => {
    if (!expiresAt) {
      setRemaining(0);
      return;
    }

    // Update immediately when expiresAt changes
    setRemaining(getRemaining());

    const interval = setInterval(() => {
      const next = getRemaining();
      setRemaining(next);
      if (next <= 0) {
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);

  return remaining;
}
