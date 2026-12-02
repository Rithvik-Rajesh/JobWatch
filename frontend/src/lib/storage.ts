import { useEffect, useState } from "react";

export function read<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(`jw.${key}`);
    return value == null ? fallback : (JSON.parse(value) as T);
  } catch {
    return fallback;
  }
}

export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(`jw.${key}`, JSON.stringify(value));
  } catch {
    // Private mode or full storage: preferences just won't persist.
  }
}

/** useState that survives reloads. */
export function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => read(key, fallback));
  useEffect(() => write(key, value), [key, value]);
  return [value, setValue] as const;
}
