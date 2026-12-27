import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@libs/components/ui/card";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { useFinanceAccess } from "../MemberPlatform/FinanceAccess";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import type { BankSnapshot } from "./types";
import { formatNok } from "./money";
import { dateLabel } from "../MemberPlatform/dates";

export function BankSnapshotEditor() {
  const session = useFinanceAccess();
  const notify = useNotify();
  const [snapshot, setSnapshot] = useState<BankSnapshot | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [stale, setStale] = useState(false);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [baseRevision, setBaseRevision] = useState(0);
  const request = useRef<{ key: string; id: string } | null>(null);
  const active = useRef(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (!editing && wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  const loadGeneration = useRef(0);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; loadGeneration.current += 1; };
  }, []);
  const load = useCallback(async (failedSave?: { key: string; id: string }) => {
    if (failedSave && request.current !== failedSave) return;
    const generation = ++loadGeneration.current;
    try {
      const value = await session.bankSnapshot();
      if (!active.current || generation !== loadGeneration.current) return;
      setSnapshot(value);
      setLoaded(true);
      setStale(false);
      if (failedSave && request.current === failedSave) {
        request.current = null;
        setBaseRevision(value?.revision ?? 0);
      }
    } catch (error) {
      if (!active.current || generation !== loadGeneration.current) return;
      setStale(true);
      notify("Could not load bank balance", error instanceof Error ? error.message : "Please try again.", {
        id: "bank-snapshot-load", variant: "error", href: null,
        action: {
          label: "Try again",
          onClick: () => {
            if (generation !== loadGeneration.current) return;
            // Cancellation invalidates the save, but a failed read still needs recovery.
            void load(request.current === failedSave ? failedSave : undefined);
          },
        },
      });
    }
  }, [session.bankSnapshot, notify]);
  useEffect(() => { void load(); }, [load, session.viewVersion]);
  useEffect(() => { session.setFormDirty("bank-snapshot", editing); return () => session.setFormDirty("bank-snapshot", false); }, [editing, session.setFormDirty]);
  function begin() {
    setAmount(snapshot?.amountNok ?? "");
    setDate(snapshot?.asOfDate ?? "");
    setBaseRevision(snapshot?.revision ?? 0);
    request.current = null;
    setEditing(true);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !loaded || stale) return;
    const key = JSON.stringify([amount, date, baseRevision]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    const attempt = request.current;
    setSaving(true);
    try {
      await session.mutate({ action: "setBankSnapshot", amountNok: amount, asOfDate: date, expectedRevision: baseRevision, requestId: attempt.id });
      if (!active.current) return;
      request.current = null;
      setEditing(false);
      await load();
      if (!active.current) return;
      notify("Bank balance saved", "The combined bank balance was updated.", { variant: "success", href: null });
    } catch (error) {
      if (!active.current) return;
      notify("Could not save bank balance", error instanceof Error ? error.message : "Please try again.", {
        variant: "error", href: null, action: { label: "Reload balance", onClick: () => { void load(attempt); } },
      });
    } finally { if (active.current) setSaving(false); }
  }
  if (!loaded) return null;
  return <Card className="gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
    <CardHeader className="min-w-0 flex-1"><CardTitle>Combined bank balance</CardTitle><CardDescription>Manually entered total across Helix bank accounts{snapshot ? ` · As of ${dateLabel(snapshot.asOfDate)}` : ". No balance entered yet."}{stale ? " · Last loaded information may be out of date" : ""}</CardDescription></CardHeader>
    <CardContent className={editing ? "w-full space-y-4" : "flex flex-wrap items-center gap-4"}>
      {snapshot ? <p className="text-xl tabular-nums">{formatNok(snapshot.amountNok)}</p> : null}
      {editing ? <form onSubmit={event => { void save(event); }} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="bank-amount">Combined balance (NOK)</Label><Input id="bank-amount" autoFocus disabled={saving} inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="bank-date">As of date</Label><Input id="bank-date" disabled={saving} type="date" value={date} onChange={event => setDate(event.target.value)} required /></div>
        <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={saving || stale}>Save balance</Button><Button type="button" variant="outline" disabled={saving} onClick={() => { request.current = null; setEditing(false); }}>Cancel</Button></div>
      </form> : <Button ref={editButton} variant="outline" disabled={stale} onClick={begin}>Update balance</Button>}
    </CardContent>
  </Card>;
}
