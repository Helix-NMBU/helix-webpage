import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Label } from "@libs/components/ui/label";
import { Textarea } from "@libs/components/ui/textarea";
import { useFinanceAccess } from "../MemberPlatform/FinanceAccess";
import { MemberActionsMenu } from "../MemberPlatform/MemberActionsMenu";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { INCOME_REASON_MAX, type IncomeReceipt } from "./income-receipts";
import { projectBudgetMoney } from "./project-budget-diff";

export const incomeHeadingId = (receipt: IncomeReceipt) => `income-source-${receipt.id}`;

/** The "…" menu of a registered payment, with its void dialog. */
export function IncomeReceiptActions({ receipt, seasonCode }: { receipt: IncomeReceipt; seasonCode: string }) {
  const session = useFinanceAccess();
  const notify = useNotify();
  const reasonId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const voided = useRef(false);
  const menu = useRef<HTMLButtonElement | null>(null);
  const request = useRef<{ reason: string; id: string } | null>(null);

  function changeOpen(next: boolean) {
    if (inFlight.current) return;
    if (next) {
      setReason("");
      request.current = null;
    }
    setOpen(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const description = reason.trim();
    if (!description || inFlight.current) return;
    if (request.current?.reason !== description) request.current = { reason: description, id: crypto.randomUUID() };
    inFlight.current = true;
    setSaving(true);
    try {
      await session.mutate({ action: "voidIncome", receiptId: receipt.id, seasonCode, reason: description, requestId: request.current.id });
      voided.current = true;
      setOpen(false);
      notify("Income entry voided", "The payment was removed from received income.", { variant: "success", href: null });
    } catch (error) {
      notify("Could not void income", error instanceof Error ? error.message : "Try again.", { variant: "error", href: null });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <>
  <MemberActionsMenu name={receipt.source} actions={[{ label: "Void payment", destructive: true, onSelect: trigger => { menu.current = trigger; changeOpen(true); } }]} />
  <Dialog open={open} onOpenChange={changeOpen}>
    <DialogContent
      showCloseButton={!saving}
      onCloseAutoFocus={event => {
        event.preventDefault();
        const target = voided.current ? document.getElementById(incomeHeadingId(receipt)) : menu.current;
        target?.focus({ preventScroll: true });
      }}
      onEscapeKeyDown={event => { if (inFlight.current) event.preventDefault(); }}
      onInteractOutside={event => { if (inFlight.current) event.preventDefault(); }}
    >
      <DialogHeader className="pr-8">
        <DialogTitle>Void income entry?</DialogTitle>
        <DialogDescription>{projectBudgetMoney(receipt.amountNok)} from {receipt.source} will be removed from received income and kept in the register history.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={event => { void submit(event); }}>
        <div className="space-y-1.5">
          <Label htmlFor={reasonId}>Reason</Label>
          <Textarea id={reasonId} value={reason} onChange={event => setReason(event.target.value)} maxLength={INCOME_REASON_MAX} disabled={saving} required />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="submit" variant="destructive" disabled={saving || !reason.trim()}>{saving ? "Voiding…" : "Void entry"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
  </>;
}
