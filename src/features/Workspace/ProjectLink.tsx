import { useEffect, useRef } from "react";
import { Link, useLocation, type LinkProps } from "react-router-dom";

// Keep only the last opener in memory. A shared project can have a link in several groups.
let opener: { entry: string; href: string; occurrence: number } | undefined;

function linksTo(href: string) {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>("a[data-project-link]"))
    .filter(link => link.href === href);
}

export function ProjectLink(props: LinkProps) {
  const location = useLocation();
  const from = location.pathname + location.search + location.hash;
  return <Link
    {...props}
    data-project-link=""
    state={{ from }}
    onClick={event => {
      props.onClick?.(event);
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const { href } = event.currentTarget;
      opener = { entry: location.key, href, occurrence: linksTo(href).indexOf(event.currentTarget) };
    }}
  />;
}

export function useRestoreProjectFocus() {
  const { key } = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (opener?.entry !== key) return;
    const links = linksTo(opener.href);
    const target = links[opener.occurrence] ?? links[0];
    opener = undefined;
    // A changed area, group or filter can remove the original link from this view.
    (target ?? heading.current)?.focus();
  }, [key]);
  return heading;
}
