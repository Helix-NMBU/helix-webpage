import { useCallback, useState } from "react";
import { useMemberAccount } from "./MemberAccountContext";

// Unsent drafts and record filters can name applicants, suppliers or people.
// They stay in memory for the signed-in session and never reach browser storage.
const values = new Map<string, unknown>();

export function readSessionValue<T>(key: string): T | undefined {
  return values.get(key) as T | undefined;
}

export function keepSessionValue(key: string, value: unknown): void {
  values.set(key, value);
}

export function dropSessionValue(key: string): void {
  values.delete(key);
}

export function clearMemberSessionState(): void {
  values.clear();
}

/** Like useState, but the value survives leaving the page until the member's session ends. */
export function useMemberSessionState<T>(name: string, initial: T) {
  const email = useMemberAccount()?.email.trim().toLowerCase() ?? "";
  const key = `${email}:${name}`;
  const [held, setHeld] = useState(() => ({ key, value: readSessionValue<T>(key) ?? initial }));
  const value = held.key === key ? held.value : readSessionValue<T>(key) ?? initial;
  const change = useCallback((next: T) => {
    keepSessionValue(key, next);
    setHeld({ key, value: next });
  }, [key]);
  return [value, change] as const;
}
