import { useCallback, useLayoutEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Search params for views where each change must build on the previous one, even before
 * the router has rendered it. Read `latestParams.current` when making the next change.
 */
export function useLatestSearchParams() {
  const [params, setParams] = useSearchParams();
  const latestParams = useRef(params);
  // Changes sent to the router but not rendered yet, oldest first.
  const pending = useRef<string[]>([]);
  useLayoutEffect(() => {
    const rendered = pending.current.indexOf(params.toString());
    pending.current = rendered < 0 ? [] : pending.current.slice(rendered + 1);
    // An earlier change can render after a newer one was made. It must not undo the newer one.
    if (!pending.current.length) latestParams.current = params;
  }, [params]);
  const updateParams = useCallback((next: URLSearchParams, replace = true) => {
    latestParams.current = next;
    pending.current.push(next.toString());
    setParams(next, { replace });
  }, [setParams]);
  return { params, setParams, latestParams, updateParams };
}
