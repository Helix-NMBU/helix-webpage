import type { ReactNode, Ref } from "react";

export function DirectoryHeader({ title, count, countLabel, headingRef, children, className = "" }: {
  title: string;
  className?: string;
  count?: ReactNode;
  countLabel?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <header className={`people-directory-heading flex h-member-header shrink-0 items-center border-b px-5 ${className}`}>
      <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="rounded-sm text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">{title}</h1>
      {count !== undefined && <span className="ml-2 text-xs text-muted-foreground tabular-nums" aria-label={countLabel}>{count}</span>}
      {children}
    </header>
  );
}
