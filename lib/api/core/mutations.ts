"use client";

import { useCallback, useRef } from "react";

/**
 * One Idempotency-Key per logical create: the same key is reused when the person retries after a network error
 * (so the record is created once), and a new one is made after success.
 *
 *   const idem = useIdempotencyKey();
 *   create.mutate(values, { onSuccess: idem.reset });           // mutationFn: api.post(…, { idempotencyKey: idem.key() })
 */
export function useIdempotencyKey() {
  const ref = useRef<string | null>(null);
  const key = useCallback(() => (ref.current ??= crypto.randomUUID()), []);
  const reset = useCallback(() => {
    ref.current = null;
  }, []);
  return { key, reset };
}
