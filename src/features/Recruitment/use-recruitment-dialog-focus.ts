import { useRef } from "react";

// A saved edit can move a row out of the current filter, and a deletion removes it.
export function useRecruitmentDialogFocus() {
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  function restoreFocus(event: Event) {
    event.preventDefault();
    (opener.current?.isConnected ? opener.current : heading.current)?.focus();
  }
  return { heading, opener, restoreFocus };
}
