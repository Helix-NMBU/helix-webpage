import { useRef, useState, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { MemberActionsMenu } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { focusBomTab } from "./focus";

/** A dialog that a menu opened, and that gives the focus back when it closes. */
export type OpenedDialog = { close: () => void; restoreFocus: () => void };
/** An open dialog closes when its id is no longer offered. */
export type RecordAction = { id: string; label: string; destructive?: boolean; dialog: (opened: OpenedDialog) => ReactNode };

/** The "…" menu for one record, or a button with a label, where every action opens a dialog. */
export function RecordActions({ name, label, actions, disabled }: { name: string; label?: string; actions: RecordAction[]; disabled?: boolean }) {
  const { t } = useMemberLanguage();
  const root = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState<string>();
  const active = actions.find(action => action.id === open);
  // Refreshed records replace the actions, so the dialog always gets the current ones.
  const restoreFocus = () => {
    const button = root.current?.querySelector<HTMLButtonElement>("button");
    if (button) button.focus();
    else focusBomTab();
  };
  return <>
    {actions.length > 0 && <span ref={root} className="contents">
      {label && actions.length === 1
        ? <Button type="button" size="sm" disabled={disabled} onClick={() => setOpen(actions[0].id)}>{t(actions[0].label)}</Button>
        : <MemberActionsMenu name={name} label={label} disabled={disabled}
          actions={actions.map(({ id, label, destructive }) => ({ label, destructive, onSelect: () => setOpen(id) }))} />}
    </span>}
    {active?.dialog({ close: () => setOpen(undefined), restoreFocus })}
  </>;
}
