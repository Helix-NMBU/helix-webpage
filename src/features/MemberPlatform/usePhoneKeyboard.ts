import { useEffect } from "react";

const typing = "textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])";

/**
 * The on-screen keyboard shrinks only the visual viewport, so fixed dialogs and the end of the page would stay behind it.
 * Publish the visible area for member-platform.css, and keep the active field and its submit button inside it.
 */
export function usePhoneKeyboard(container: HTMLElement | null, active: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!container || !active || !viewport) return;
    let frame = 0;
    const reveal = () => {
      const field = document.activeElement;
      if (!field || !container.contains(field) || !field.matches(typing)) return;
      if (field.closest('[role="dialog"]')) return field.scrollIntoView({ block: "nearest" });
      const bottom = (field.closest("form") ?? field).getBoundingClientRect().bottom + 12;
      const hidden = bottom - (viewport.offsetTop + viewport.height);
      if (hidden > 0) window.scrollBy(0, hidden);
    };
    const update = () => {
      // Pinch zoom also changes the visual viewport. The layout must not follow it.
      if (viewport.scale <= 1.01) {
        const keyboard = Math.max(0, document.documentElement.clientHeight - viewport.height);
        container.style.setProperty("--phone-top", `${viewport.offsetTop}px`);
        container.style.setProperty("--phone-height", `${viewport.height}px`);
        container.style.setProperty("--phone-keyboard", `${keyboard}px`);
      }
    };
    const resized = () => {
      update();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reveal);
    };
    update();
    viewport.addEventListener("resize", resized);
    viewport.addEventListener("scroll", update);
    container.addEventListener("focusin", resized);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", resized);
      viewport.removeEventListener("scroll", update);
      container.removeEventListener("focusin", resized);
      for (const name of ["--phone-top", "--phone-height", "--phone-keyboard"]) container.style.removeProperty(name);
    };
  }, [container, active]);
}
