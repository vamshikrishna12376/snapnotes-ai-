'use client';

import { useEffect, useState } from 'react';

/**
 * Delays updating a value until the user stops typing for `delayMs`.
 * Used by the dashboard search input to avoid triggering a request per keystroke.
 */
export function useDebounce(value, delayMs = 350) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debouncedValue;
}
