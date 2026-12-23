import { useEffect, useRef, useState } from 'react';
import { boardMessage } from '../../../lib/flowApi';

// Schedule the next read only after this one completes. An older read must never replace a later decision.
export function usePolling<T>(
  enabled: boolean, load: () => Promise<T>, receive: (value: T) => void, interval: number,
) {
  const latest = useRef({ load, receive });
  latest.current = { load, receive };
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) { setError(''); return; }
    let stopped = false;
    let timer = 0;
    async function read() {
      try {
        const value = await latest.current.load();
        if (stopped) return;
        setError('');
        latest.current.receive(value);
      } catch (issue) {
        if (!stopped) setError(boardMessage(issue));
      }
      if (!stopped) timer = window.setTimeout(read, interval);
    }
    void read();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [enabled, interval]);
  return error;
}
