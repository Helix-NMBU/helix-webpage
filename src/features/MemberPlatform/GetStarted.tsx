import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { IconCompass } from "@tabler/icons-react";
import { Popper } from "radix-ui/internal";
import { Button } from "@libs/components/ui/button";
import { SidebarMenuButton, SidebarMenuItem } from "@libs/components/ui/sidebar";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";
import { recordTourEvent } from "./get-started-storage";
import { tourPosition, tourReturnPath, tourSteps } from "./get-started-steps";
import type { TourEvent, TourId, TourProgress } from "./get-started-progress";

type Go = (path: string, opener: HTMLElement, replace?: boolean, from?: string) => void;

// Lazy pages can render their controls after the shell has changed route.
function useHighlight(id: TourId | undefined) {
  const [highlighted, setHighlighted] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!id) return;
    const shell = document.querySelector('[data-slot="sidebar-wrapper"]');
    if (!shell) return;
    let target: HTMLElement | null = null;
    const reveal = () => {
      if (target?.isConnected) return;
      const element = shell.querySelector<HTMLElement>(`[data-tour-target="${id}"]`);
      if (element === target) return;
      target?.removeAttribute("data-tour-current");
      target = element;
      target?.setAttribute("data-tour-current", "");
      setHighlighted(target);
      target?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    };
    reveal();
    const observer = new MutationObserver(reveal);
    observer.observe(shell, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      target?.removeAttribute("data-tour-current");
      setHighlighted(null);
    };
  }, [id]);
  return highlighted;
}

// Grow out of the control whenever the bubble moves to a new one. The bubble stays
// mounted, so keyboard focus survives the move. While a page is still loading its
// control, wait briefly before falling back to the sidebar entry.
function useBubblePop(anchor: HTMLElement | null, waiting: boolean) {
  const bubble = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!anchor) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const animation = bubble.current?.animate?.(
      still ? { opacity: [0, 1] } : { opacity: [0, 1, 1], transform: ["scale(0.3)", "scale(1.03)", "scale(1)"] },
      { duration: still ? 1 : 280, delay: waiting ? 400 : 0, easing: "ease-out", fill: "backwards" },
    );
    animation?.finished.catch(() => {}); // Cancelling on the next move rejects this.
    return () => animation?.cancel();
  }, [anchor, waiting]);
  return bubble;
}

export function useGetStarted(go: Go, disabled: boolean, breadcrumb?: string, hidden = false) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const location = useLocation();
  const directory = useWorkspace()?.data;
  const { member, authUserId } = useMemberFeatureAccess();
  const [current, setCurrent] = useState<TourId>();
  const [welcome, setWelcome] = useState(false);
  const [saved, setSaved] = useState<TourProgress>({});
  const [saving, setSaving] = useState(false);
  const offered = useRef(false);
  const [entry, setEntry] = useState<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // This shell is keyed by the signed-in account. Never persist its deep links.
  const origin = useRef<{ href: string; from?: string } | null>(null);
  const here = location.pathname + location.search + location.hash;
  const progress = { ...directory?.getStarted, ...saved };
  const steps = member && directory?.getStarted ? tourSteps(member.featureToggles, directory) : [];
  // The tour points at sidebar controls that phones do not have.
  const visible = !hidden && steps.length > 0 && !progress.finished;
  const { index, done, resume, next } = tourPosition(steps, progress, current);
  const step = visible && current ? steps[index] : undefined;
  function isOnPage(target: typeof steps[number]) {
    return !target.path || (target.path === location.pathname && !(target.id === "guide" && location.hash));
  }
  const onPage = !!step && isOnPage(step);
  const blocked = disabled || saving;
  const highlighted = useHighlight(onPage && step ? step.id : undefined);
  const anchor = step || welcome ? highlighted ?? entry : null;
  const bubble = useBubblePop(anchor, onPage && !highlighted);

  // Invalidate a pending transition if the member navigates away or loses access.
  const transition = useRef(0);
  const navigate = useRef(go);
  useLayoutEffect(() => { navigate.current = go; }, [go]);
  const sequence = steps.map(item => item.id).join(",");
  useLayoutEffect(() => () => { transition.current++; }, [here, sequence, current, disabled]);

  async function save(event: TourEvent, retry?: () => void) {
    if (!directory) return false;
    try {
      const flags = await recordTourEvent(directory.viewerId, authUserId, event);
      setSaved(previous => ({ ...previous, ...flags }));
      return true;
    } catch {
      notify(t("Could not save tour progress"), t("Try again to save your place."), {
        variant: "error", id: "tour-progress", href: null,
        action: { label: t("Try again"), onClick: retry ?? (() => void save(event)) },
      });
      return false;
    }
  }

  useEffect(() => {
    if (!visible || offered.current || progress.offered) return;
    offered.current = true;
    setWelcome(true);
    void save("offered");
  }, [visible, progress.offered]);

  useLayoutEffect(() => {
    if (step) heading.current?.focus({ preventScroll: true });
  }, [step?.id, onPage]);

  if (!visible) return {};

  function visit(position: number, opener: HTMLElement) {
    const target = steps[position];
    origin.current ??= { href: here, from: breadcrumb };
    setWelcome(false);
    setCurrent(target.id);
    if (target.path && !isOnPage(target)) {
      navigate.current(target.path, opener, !!current);
    } else {
      heading.current?.focus({ preventScroll: true });
    }
  }

  function pause() {
    setCurrent(undefined);
    setWelcome(false);
    entry?.focus();
  }

  async function advance(opener: HTMLElement) {
    if (!step || blocked) return;
    const request = ++transition.current;
    setSaving(true);
    const ok = await save(next === null ? "finished" : step.id, () => {
      if (request === transition.current) void advance(opener);
    });
    setSaving(false);
    if (!ok || request !== transition.current) return;
    if (next !== null) visit(next, opener);
    else {
      setCurrent(undefined);
      const start = origin.current;
      origin.current = null;
      const destination = tourReturnPath(start?.href ?? "/", steps);
      const from = destination === start?.href && start.from && tourReturnPath(start.from, steps) === start.from
        ? start.from : undefined;
      if (destination !== here || from) navigate.current(destination, opener, true, from);
      document.querySelector<HTMLAnchorElement>('.member-sidebar a[href="/user-guide"]')?.focus();
    }
  }

  const completed = t("{done} of {total} complete", { done, total: steps.length });
  const sidebar = (
    <SidebarMenuItem>
      <SidebarMenuButton
        ref={setEntry}
        data-tour-entry=""
        disabled={blocked}
        isActive={!!step || welcome}
        aria-expanded={!!step || welcome}
        aria-controls={step || welcome ? "get-started" : undefined}
        tooltip={t("Get started")}
        onClick={event => step ? pause() : visit(resume, event.currentTarget)}
      >
        <IconCompass aria-hidden="true" />
        <span>{t("Get started")}</span>
        <span className="ml-auto text-xs tabular-nums text-muted-foreground" aria-hidden="true">{done}/{steps.length}</span>
        <span className="sr-only">{completed}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
  // Sidebar controls open into the page. Page controls open below themselves.
  const side = anchor?.closest(".member-sidebar") ? "right" : "bottom";
  const panel = (step || welcome) && (
    <Popper.Root>
      <Popper.Anchor virtualRef={{ current: anchor }} />
      <Popper.Content
        asChild
        side={side}
        sideOffset={8}
        arrowPadding={16}
        collisionPadding={12}
        sticky="always"
      >
        <section
          ref={bubble}
          id="get-started"
          aria-label={t("Get started")}
          className="z-40 w-80 max-w-[calc(100vw-1.5rem)] origin-(--radix-popper-transform-origin) rounded-2xl border border-sidebar-primary/40 bg-popover text-popover-foreground shadow-lg"
          onKeyDown={event => {
            if (event.key === "Escape" && !blocked) pause();
          }}
        >
          <div className="max-h-(--radix-popper-available-height) overflow-y-auto p-4">
            <div aria-live={step ? "polite" : undefined} aria-atomic="true">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs font-medium text-muted-foreground">
                <span>{step ? t("Step {step} of {total}", { step: index + 1, total: steps.length }) : t("Get started")}</span>
                <div role="progressbar" aria-label={t("Get started")} aria-valuenow={done} aria-valuemax={steps.length}
                  aria-valuetext={completed} className="flex w-28 gap-1">
                  {steps.map(item => <span key={item.id} className={`h-1 flex-1 rounded-full ${progress[item.id] ? "bg-sidebar-primary" : item.id === step?.id ? "bg-sidebar-primary/50" : "bg-foreground/15"}`} />)}
                </div>
              </div>
              <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold tracking-tight outline-none">
                {step ? t(step.title) : t("Welcome to Helix")}
              </h2>
              <p className="mt-1 text-sm leading-5 text-foreground/80">
                {step ? t(step.detail) : t("See where to find your work and meet your team in {count} short steps. You can pause and continue from Get started in the sidebar.", { count: steps.length })}
              </p>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <Button variant="ghost" size="sm" className="-ml-2 mr-auto" disabled={blocked} onClick={pause}>{t(step ? "Pause tour" : "Not now")}</Button>
              {step && index > 0 && <Button variant="outline" size="sm" disabled={blocked} onClick={event => visit(index - 1, event.currentTarget)}>{t("Back")}</Button>}
              {!step || !onPage
                ? <Button size="sm" disabled={blocked} onClick={event => visit(step ? index : resume, event.currentTarget)}>{t(step ? "Show me" : "Start tour")}</Button>
                : <Button size="sm" disabled={blocked} onClick={event => void advance(event.currentTarget)}>{t(next === null ? "Finish" : "Next")}</Button>}
            </div>
          </div>
          <Popper.Arrow asChild>
            <span className="block size-3 -translate-y-1/2 rotate-45 rounded-br-[2px] border-r border-b border-sidebar-primary/40 bg-popover" />
          </Popper.Arrow>
        </section>
      </Popper.Content>
    </Popper.Root>
  );
  return { sidebar, panel };
}
