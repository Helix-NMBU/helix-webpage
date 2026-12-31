import { useRef, useState, type ReactNode } from "react";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { focusSystemsHeading } from "./focus";

/** A dialog that a menu opened, and that gives the focus back when it closes. */
export type OpenedDialog = { close: () => void; restoreFocus: () => void };
/** An open dialog closes when its id is no longer offered. */
export type RecordAction = { id: string; label: string; destructive?: boolean; dialog: (opened: OpenedDialog) => ReactNode };

/** The "…" menu for one record, where actions open a dialog. */
export function RecordActions({ name, actions, more = [], disabled }: { name: string; actions: RecordAction[]; /** What leads somewhere else, after the dialogs. */ more?: MemberAction[]; disabled?: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState<string>();
  const active = actions.find(action => action.id === open);
  // Refreshed records replace the actions, so the dialog always gets the current ones.
  const restoreFocus = () => {
    const button = root.current?.querySelector<HTMLButtonElement>("button");
    if (button) button.focus();
    else focusSystemsHeading();
  };
  return <>
    {actions.length + more.length > 0 && <span ref={root} className="contents">
      <MemberActionsMenu name={name} disabled={disabled} actions={[...actions.map(({ id, label, destructive }) => ({ label, destructive, onSelect: () => setOpen(id) })), ...more]} />
    </span>}
    {active?.dialog({ close: () => setOpen(undefined), restoreFocus })}
  </>;
}
