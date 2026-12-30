import { useRef } from "react";
import { IconChevronDown, IconDots } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { useMemberLanguage } from "./MemberLanguage";

export type MemberAction =
  | { label: string; destructive?: boolean; onSelect: (trigger: HTMLButtonElement | null) => void }
  | { label: string; checked: boolean; onCheckedChange: (checked: boolean) => void };

/** The "…" menu for one record. With a label it is a button for creating records. An action runs after the menu has closed, so it can open a dialog or move the focus. */
export function MemberActionsMenu({ name, label, actions, disabled }: { name: string; label?: string; actions: MemberAction[]; disabled?: boolean }) {
  const { t } = useMemberLanguage();
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = useRef<((trigger: HTMLButtonElement | null) => void) | null>(null);
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      {label ? <Button ref={trigger} type="button" size="sm" disabled={disabled}>{t(label)}<IconChevronDown aria-hidden="true" data-icon="inline-end" className="size-3.5" /></Button>
        : <Button ref={trigger} type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" disabled={disabled} aria-label={t("Actions for {name}", { name })}><IconDots aria-hidden="true" /></Button>}
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-48" onCloseAutoFocus={event => {
      event.preventDefault();
      trigger.current?.focus();
      selected.current?.(trigger.current);
      selected.current = null;
    }}>
      {actions.map((action, index) => "checked" in action
        ? <DropdownMenuCheckboxItem key={action.label} checked={action.checked} onCheckedChange={action.onCheckedChange}>{t(action.label)}</DropdownMenuCheckboxItem>
        : [
          action.destructive && index > 0 && <DropdownMenuSeparator key="separator" />,
          <DropdownMenuItem key={action.label} variant={action.destructive ? "destructive" : "default"} onSelect={() => { selected.current = action.onSelect; }}>{t(action.label)}</DropdownMenuItem>,
        ])}
    </DropdownMenuContent>
  </DropdownMenu>;
}
