import { useEffect, useRef } from "react";

// The latest answers of pages, and requests that started before the page could use them. In memory only, and never
// longer than the access they were read with: WorkspaceProvider clears them when that changes or the member leaves.
const records = new Map<string, unknown>();
const early = new Map<string, Promise<unknown>>();
let access = 0;

export function clearKeptRecords() {
  records.clear();
  early.clear();
  access++;
}
/** Take this before a request. An answer from before a change of access is not kept. */
export const currentAccess = () => access;
export const keptRecord = <Data>(key: string) => records.get(key) as Data | undefined;
export function keepRecord(key: string, data: unknown, readWith: number) {
  if (data === undefined) records.delete(key);
  else if (readWith === access) records.set(key, data);
}

/** The request that already runs for this record. Only its first reader gets it, so a later refresh always asks again. */
export function takeEarlyLoad<Data>(key: string) {
  const request = early.get(key) as Promise<Data> | undefined;
  early.delete(key);
  return request;
}
/** Starts a request while the page that shows it still waits for something else. Decided when the page opens. */
export function useEarlyLoad(key: string, load: () => Promise<unknown>, waiting: boolean) {
  const first = useRef({ key, load, waiting });
  useEffect(() => {
    const { key, load, waiting } = first.current;
    if (!waiting) return;
    const request = load();
    // The page that takes the request shows the error.
    request.catch(() => {});
    early.set(key, request);
    return () => { if (early.get(key) === request) early.delete(key); };
  }, []);
}
