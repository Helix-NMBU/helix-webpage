import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { useFinanceAccess } from "../MemberPlatform/FinanceAccess";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { canMarkExternalCoverage } from "./external-budget-coverage";
import { formatOre } from "./money";
import { canonicalNokOre, projectBudgetMoney } from "./project-budget-diff";
import { FinanceRequestError } from "./repository";
import type { PublicBudgets } from "./types";

export function ExternalBudgetCoverageDialog({ budgets }: { budgets: PublicBudgets }) {
  const { mutate, loadPage } = useFinanceAccess();
  const notify = useNotify();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("mark");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [source, setSource] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(budgets.viewVersion);
  const pending = useRef(false);
  const request = useRef<{ id: string; fingerprint: string } | null>(null);

  const marking = mode === "mark";
  const items = budgets.departments.flatMap(department => department.systems.flatMap(system => system.items));
  const entries = items.filter(item => marking ? canMarkExternalCoverage(item) : Boolean(item.externalCoverage));
  const visible = entries.filter(item =>
    [item.description, item.projectName, item.publicRef, item.externalCoverage?.source].join(" ").toLowerCase().includes(filter.trim().toLowerCase()),
  );

  function changeOpen(next: boolean) {
    if (pending.current) return;
    if (next) {
      setVersion(budgets.viewVersion);
      setMode("mark");
      setFilter("");
      setSelected([]);
      setSource("");
      setReason("");
      request.current = null;
    }
    setOpen(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !budgets.seasonCode || !selected.length) return;
    const body = {
      action: marking ? "markExternalBudgetCoverage" : "releaseExternalBudgetCoverage",
      seasonCode: budgets.seasonCode,
      expectedViewVersion: version,
      entryIds: [...selected].sort(),
      ...(marking ? { source } : { reason }),
    };
    const fingerprint = JSON.stringify(body);
    if (request.current?.fingerprint !== fingerprint) request.current = { id: crypto.randomUUID(), fingerprint };
    pending.current = true;
    setSaving(true);
    try {
      await mutate({ ...body, requestId: request.current.id });
      setOpen(false);
      notify(marking ? "External coverage recorded" : "External coverage removed", "", { variant: "success", href: null });
    } catch (error) {
      const changed = error instanceof FinanceRequestError && error.status === 409;
      notify("Could not save external coverage", error instanceof Error ? error.message : "Please try again.", {
        variant: "error",
        href: null,
        ...(changed ? { action: { label: "Reload budget", onClick: () => {
          setOpen(false);
          void loadPage("budgets");
        } } } : {}),
      });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button variant="outline">External coverage</Button></DialogTrigger>
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>External budget coverage</DialogTitle>
        <DialogDescription>Record parts paid for directly by a school or another organization. Covered entries become P0.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor={`${id}-action`}>Action</Label>
          <Select value={mode} disabled={saving} onValueChange={value => {
            setMode(value);
            setFilter("");
            setSelected([]);
          }}>
            <SelectTrigger id={`${id}-action`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="mark">Mark as covered</SelectItem>
              <SelectItem value="release">Remove coverage</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-search`}>Find budget entries</Label>
          <Input id={`${id}-search`} value={filter} onChange={event => setFilter(event.target.value)} />
          <fieldset className="max-h-56 overflow-y-auto rounded-md border" disabled={saving}>
            <legend className="sr-only">Budget entries</legend>
            {visible.map(item => {
              const checked = selected.includes(item.id);
              const amount = item.externalCoverage?.amountNok
                ?? formatOre(canonicalNokOre(item.effectivePlanNok) - canonicalNokOre(item.actualNok));
              return <label key={item.id} className="flex cursor-pointer items-start gap-3 border-b p-3 last:border-b-0">
                <Checkbox checked={checked} disabled={!checked && selected.length >= 100} onCheckedChange={next => {
                  setSelected(current => next === true ? [...current, item.id] : current.filter(entry => entry !== item.id));
                }} />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium">{item.description}</span>
                  <span className="block text-muted-foreground">{[item.projectName, item.publicRef, item.externalCoverage?.source].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 text-sm tabular-nums">{projectBudgetMoney(amount)}</span>
              </label>;
            })}
            {visible.length === 0 && <p className="p-3 text-sm text-muted-foreground">No matching budget entries.</p>}
          </fieldset>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-detail`}>{marking ? "Covered by" : "Reason for removal"}</Label>
          <Input id={`${id}-detail`} placeholder={marking ? "e.g. NMBU workshop" : undefined}
            required disabled={saving} maxLength={marking ? 120 : 500} value={marking ? source : reason}
            onChange={event => marking ? setSource(event.target.value) : setReason(event.target.value)} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={saving || selected.length === 0 || !(marking ? source : reason).trim()}>
            {saving ? "Saving…" : marking ? "Mark as covered" : "Remove coverage"}{selected.length ? ` (${selected.length})` : ""}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
