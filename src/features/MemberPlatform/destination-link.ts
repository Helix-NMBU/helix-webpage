import type { MouseEvent } from "react";

// Keep native link actions for new tabs. Ordinary navigation goes through
// the shell so a dirty editor can ask the member before leaving.
export function destinationLink(href: string, disabled: boolean, go: (url: string, opener: HTMLElement) => void) {
  return {
    href: disabled ? undefined : href,
    "aria-disabled": disabled,
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!disabled) go(href, event.currentTarget);
    },
  };
}
