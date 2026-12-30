import { IconMessageCircle } from "@tabler/icons-react";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";

export function useOpenComments() {
  const { t } = useMemberLanguage();
  return (count: number) => t(count === 1 ? "1 open comment" : "{count} open comments", { count });
}

/** How many comments wait for an answer. Shows nothing when there are none. */
export function FeedbackCount({ count, className }: { count: number; className?: string }) {
  const label = useOpenComments()(count);
  return count > 0 && <span title={label} className={cn("inline-flex shrink-0 items-center gap-0.5 text-xs font-normal tabular-nums text-muted-foreground", className)}>
    <IconMessageCircle aria-hidden="true" className="size-3.5" /><span aria-hidden="true">{count}</span><span className="sr-only">{label}</span>
  </span>;
}
