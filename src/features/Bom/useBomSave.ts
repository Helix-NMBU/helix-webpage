import { useLayoutEffect, useRef, useState } from "react";
import type { BomChange } from "./types";

export type SaveBom = (change: BomChange, retry: () => void) => Promise<boolean>;

// A retry belongs to the exact draft and version the user submitted. Never
// reconstruct it from a form that may have changed or closed since then.
export function useBomSave<Change = BomChange>(save: (change: Change, retry: () => void) => Promise<boolean>, setBusy: (value: boolean) => void, close: () => void) {
  const generation = useRef(0);
  const [pending, setPending] = useState(false);
  const invalidate = () => { generation.current++; };
  useLayoutEffect(() => () => { generation.current++; }, []);

  async function submit(change: Change) {
    const current = ++generation.current;
    setPending(true);
    setBusy(true);
    try {
      const saved = await save(change, () => {
        if (generation.current === current) void submit(change);
      });
      if (saved && generation.current === current) close();
    } finally {
      setPending(false);
      setBusy(false);
    }
  }
  return { pending, submit, invalidate };
}
