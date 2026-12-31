import type { TaskPriority } from "./types";

// Linear's 16px priority glyphs: grey bars that fill with priority, dashes for none and an orange square for urgent.
export function PriorityGlyph({ priority }: { priority: TaskPriority }) {
  const filled = priority === "high" ? 3 : priority === "normal" ? 2 : 1;
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" data-priority={priority} aria-hidden="true"
    className={`size-4 shrink-0 ${priority === "urgent" ? "text-[lch(66%_80_48)]!" : "text-muted-foreground"}`}>
    {priority === "none" ? [1.5, 6.5, 11.5].map(x => <rect key={x} x={x} y="7.25" width="3" height="1.5" rx="0.5" opacity="0.9" />)
      : priority === "urgent" ? <path fillRule="evenodd" clipRule="evenodd" d="M3 1a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2H3Zm4 3h2l-.25 5h-1.5L7 4Zm2 7a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z" /> : <>
        <rect x="1.5" y="8" width="3" height="6" rx="1" />
        <rect x="6.5" y="5" width="3" height="9" rx="1" fillOpacity={filled >= 2 ? 1 : 0.4} />
        <rect x="11.5" y="2" width="3" height="12" rx="1" fillOpacity={filled >= 3 ? 1 : 0.4} />
      </>}
  </svg>;
}
