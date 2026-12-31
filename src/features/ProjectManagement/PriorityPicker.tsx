import { useState } from "react";
import { Button } from "@libs/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { PriorityGlyph } from "./PriorityGlyph";
import { PriorityIndicator } from "./ProjectIndicators";
import { PRIORITY_LABELS, type TaskPriority } from "./types";

// Linear's order. The position is also the number key that chooses it.
const choices: TaskPriority[] = ["none", "urgent", "high", "normal", "low"];
const triggers = {
  /** Icon in a list row. */
  icon: "size-8",
  /** Icon in a dense row. */
  compact: "size-6",
  /** Round outlined icon on a board card. */
  card: "size-6 rounded-full border border-border",
  /** Icon and name in a properties panel. */
  property: "-mx-2 h-8 w-auto gap-2 px-2 font-normal",
  /** Icon and name in a composer. */
  composer: "h-8 w-auto gap-2 rounded-full border border-input bg-muted/40 px-3 font-normal",
  /** Icon and name in a form. */
  field: "h-9 w-full justify-start gap-2 border border-input px-2 font-normal",
};

export function PriorityPicker({ id, label, value, disabled, variant = "icon", className, onChange }: {
  id?: string;
  label: string;
  value: TaskPriority;
  disabled: boolean;
  variant?: keyof typeof triggers;
  className?: string;
  /** The menu stays open when this resolves to false. */
  onChange: (value: TaskPriority) => void | Promise<boolean | void>;
}) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  async function choose(next: TaskPriority) {
    if (disabled) return;
    if (next === value || await onChange(next) !== false) setOpen(false);
  }
  return <DropdownMenu open={open} onOpenChange={next => { if (!disabled) setOpen(next); }}>
    <DropdownMenuTrigger asChild>
      <Button id={id} type="button" variant="ghost" size="icon" className={cn(triggers[variant], className)} disabled={disabled} aria-label={label}>
        <PriorityIndicator priority={value} />
        {["property", "composer", "field"].includes(variant) && t(PRIORITY_LABELS[value])}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-52" onKeyDown={event => {
      const next = event.metaKey || event.ctrlKey || event.altKey ? undefined : choices[Number.parseInt(event.key, 10)];
      if (!next) return;
      event.preventDefault();
      void choose(next);
    }}>
      <DropdownMenuLabel>{t("Change priority to…")}</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={value}>
        {choices.map((choice, index) => <DropdownMenuRadioItem key={choice} value={choice} disabled={disabled}
          aria-keyshortcuts={String(index)} data-key={index}
          className="pr-14 after:absolute after:right-2.5 after:text-xs after:text-muted-foreground after:content-[attr(data-key)] [&>[data-slot=dropdown-menu-radio-item-indicator]]:right-7"
          onSelect={event => { event.preventDefault(); void choose(choice); }}>
          <PriorityGlyph priority={choice} />{t(PRIORITY_LABELS[choice])}
        </DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
}
