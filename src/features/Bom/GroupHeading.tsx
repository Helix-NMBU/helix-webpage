import type { ReactNode } from "react";
import { IconChevronRight } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { CollapsibleTrigger } from "@libs/components/ui/collapsible";

export function Chevron() {
  return <IconChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-90" />;
}

export function Count({ value }: { value: number }) {
  return <span className="text-xs font-normal tabular-nums text-muted-foreground">{value}</span>;
}

/** Opens and closes a group. The bar marks the outer groups in a list. */
export function GroupHeading({ title, count, bar, detail }: { title: string; count: number; bar?: boolean; detail?: ReactNode }) {
  return <CollapsibleTrigger asChild>
    <Button type="button" variant="ghost" className={"group h-auto min-h-9 w-full justify-start gap-2 px-2 py-1.5 text-left text-[13px] whitespace-normal [overflow-wrap:anywhere] focus-visible:ring-inset aria-expanded:bg-transparent"
      + (bar ? " bg-muted/50 aria-expanded:bg-muted/50" : "")}>
      <Chevron />{title} <Count value={count} />
      {detail && <span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{detail}</span>}
    </Button>
  </CollapsibleTrigger>;
}
