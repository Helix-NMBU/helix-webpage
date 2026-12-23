import { useEffect, useRef } from "react";
import type { ProjectWorkspace } from "../ProjectManagement/types";
import { Link, useLocation, type LinkProps } from "react-router-dom";

// Keep only the last opener in memory. A shared project can have a link in several groups.
let opener: { entry: string; href: string; occurrence: number; focusId?: string } | undefined;

function linksTo(href: string) {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>("a[data-project-link]"))
    .filter(link => link.href === href);
}

export function ProjectLink({ origin, focusId, ...props }: LinkProps & { origin?: string; focusId?: string }) {
  const location = useLocation();
  const from = origin ?? location.pathname + location.search + location.hash;
  return <Link
    {...props}
    data-project-link=""
    state={{ from }}
    onClick={event => {
      props.onClick?.(event);
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const { href } = event.currentTarget;
      opener = { entry: location.key, href, focusId, occurrence: linksTo(href).indexOf(event.currentTarget) };
    }}
  />;
}

export function useRestoreProjectFocus<T extends HTMLElement = HTMLHeadingElement>(loading = false) {
  const { key } = useLocation();
  const heading = useRef<T>(null);
  useEffect(() => {
    if (loading || opener?.entry !== key) return;
    const links = linksTo(opener.href);
    const target = (opener.focusId && document.getElementById(opener.focusId)) || links[opener.occurrence] || links[0];
    opener = undefined;
    // A changed area, group or filter can remove the original link from this view.
    (target ?? heading.current)?.focus();
  }, [key, loading]);
  return heading;
}

// A task or season button is not a Link. Only restore it in its own history entry
// and within the same signed-in member's season.
let pending: { entry: string; viewer: string; season: string; id: string } | undefined;

export function useRecordOpener<T extends { id: string }, E extends HTMLElement = HTMLElement>(
  workspace: ProjectWorkspace, open: (record: T) => void, loadingRecords = false,
) {
  const { key } = useLocation();
  const region = useRestoreProjectFocus<E>();
  const { viewerId, season } = workspace;
  useEffect(() => {
    if (!region.current || pending?.entry !== key) return;
    const target = pending;
    if (viewerId !== target.viewer || season !== target.season) {
      pending = undefined;
      return;
    }
    const button = Array.from(region.current.querySelectorAll<HTMLButtonElement>("[data-record-open]"))
      .find(node => node.dataset.recordOpen === target.id);
    if (!button && loadingRecords) return;
    pending = undefined;
    (button ?? region.current.querySelector("input") ?? region.current).focus();
  }, [key, region, viewerId, season, loadingRecords]);
  return {
    region,
    onOpen(record: T) {
      pending = { entry: key, viewer: viewerId, season, id: record.id };
      open(record);
    },
  };
}
