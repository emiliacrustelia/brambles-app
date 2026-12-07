// Loads data through repository functions each time the screen gains focus (§6.5: screens read the
// database, they do not mirror it). Stand-in for `useDbQuery` until that hook lands.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export interface Loaded<T> {
  readonly data: T | null;
  readonly loading: boolean;
  readonly reload: () => void;
}

export function useLoad<T>(loader: () => Promise<T>): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void nonce;
      loader().then((d) => {
        if (!live) return;
        setData(d);
        setLoading(false);
      });
      return () => {
        live = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nonce]),
  );
  return { data, loading, reload: () => setNonce((n) => n + 1) };
}

/** Route params are decimal positive integers; anything else is null (docs/ROUTES.md). */
export function parseId(value: unknown): number | null {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value)) return null;
  return Number(value);
}
