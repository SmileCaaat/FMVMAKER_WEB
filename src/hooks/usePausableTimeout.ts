import { useEffect, useRef } from 'react';

/**
 * setTimeout that saves remaining delay when `paused` becomes true (effect cleanup).
 * `resetKey` change clears saved remainder (e.g. current node id).
 */
export function usePausableTimeout(
  active: boolean,
  delayMs: number,
  onFire: () => void,
  paused: boolean,
  resetKey: string | number | null | undefined,
) {
  const remainingRef = useRef<number | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onFireRef = useRef(onFire);
  onFireRef.current = onFire;

  useEffect(() => {
    remainingRef.current = null;
  }, [resetKey]);

  useEffect(() => {
    if (!active || paused) return;
    const delay = remainingRef.current ?? delayMs;
    remainingRef.current = null;
    const started = Date.now();
    const id = window.setTimeout(() => {
      onFireRef.current();
    }, delay);
    return () => {
      window.clearTimeout(id);
      if (pausedRef.current) {
        remainingRef.current = Math.max(0, delay - (Date.now() - started));
      }
    };
  }, [active, paused, delayMs, resetKey]);
}
