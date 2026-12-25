import { useEffect, useState } from "react";

/** useState that is kept in this browser. Saved data that fails `isValid` is ignored. */
export function useStored<T>(key: string, initial: T, isValid: (v: unknown) => v is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
      return isValid(saved) ? saved : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage is full or blocked: the app still works for this visit.
    }
  }, [key, value]);

  return [value, setValue] as const;
}
