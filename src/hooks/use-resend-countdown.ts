'use client';

import { useCallback, useEffect, useState } from 'react';

export function useResendCountdown(seconds: number) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (remaining <= 0) return;

    const timeout = window.setTimeout(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [remaining]);

  const startCooldown = useCallback(() => {
    setRemaining(seconds);
  }, [seconds]);

  const resetCooldown = useCallback(() => {
    setRemaining(0);
  }, []);

  return {
    remaining,
    canResend: remaining === 0,
    startCooldown,
    resetCooldown,
  };
}
