import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMemberViewport } from "../MemberPlatform/MemberViewport";
import { IconChevronRight } from "@tabler/icons-react";

/** A widget title that opens the full page behind it. */
export function HomeTitleLink({ to, children }: { to: string; children: ReactNode }) {
  const { compact } = useMemberViewport();
  return (
    <Link to={to} className={`${compact ? "min-h-11 " : ""}group/title -mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring`}>
      <span className="first-letter:uppercase">{children}</span>
      <IconChevronRight aria-hidden="true" className="size-3.5 text-muted-foreground transition-transform motion-safe:group-hover/title:translate-x-0.5" />
    </Link>
  );
}
