import { useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import type { ProjectBudgetStage, ProjectBudgetSystemChoice } from "../Finance/project-budget-types";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { COMPONENT_PRIORITIES, componentsToBudget, componentTotals, formatAmount, type ComponentBudgetChoice, type ComponentsRepository } from "./components";
import { useProjectComponents } from "./useProjectComponents";

type Choice = Pick<ComponentBudgetChoice, "systemId" | "priority" | "extraPriority"> & { included: boolean };
type Priority = Choice["priority"];

/** Lets the project lead add finished components to the budget. Shows nothing while there are none. */
export function ReadyComponents({ projectId, systems, stage, disabled, repository }: {
  projectId: string; systems: ProjectBudgetSystemChoice[]; disabled: boolean; repository?: ComponentsRepository;
  /** The stage of the open budget version, "approved" when there is none, or null before the budget exists. */
  stage: ProjectBudgetStage | null;
}) {
  const { t } = useMemberLanguage();
  const { data, busy, save } = useProjectComponents(projectId, repository);
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const ready = componentsToBudget(data?.components ?? []).map(component => ({ ...component, totals: componentTotals(component.items) }));
  // Keep the dialog mounted while it closes, so focus has somewhere to return to.
  if (!data || !ready.length && !open) return null;
  const choiceFor = (id: string): Choice => choices[id] ?? { systemId: systems[0]?.id ?? "", priority: "P1", extraPriority: "P4", included: true };
  const choose = (id: string, change: Partial<Choice>) => setChoices(previous => ({ ...previous, [id]: { ...choiceFor(id), ...change } }));
  const included = ready.filter(component => choiceFor(component.id).included);
  const waiting = stage === null ? "Create the budget first" : stage === "approved" ? "Request budget changes first" : stage === "draft" ? null : "Budget in review";
  async function add() {
    const saved = await save(() => ({ action: "addToBudget", components: included.map(({ id, revision }) => {
      const { systemId, priority, extraPriority } = choiceFor(id);
      return { componentId: id, expectedRevision: revision, systemId, priority, extraPriority };
    }) }));
    if (saved) { setOpen(false); setChoices({}); }
  }
  const prioritySelect = (label: string, value: Priority, locked: boolean, onChange: (value: Priority) => void) =>
    <Select value={value} disabled={busy || locked} onValueChange={next => onChange(next as Priority)}>
      <SelectTrigger size="sm" className="w-18" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{COMPONENT_PRIORITIES.map(priority => <SelectItem key={priority} value={priority}>{priority}</SelectItem>)}</SelectContent>
    </Select>;
  return (
    <section aria-label={t("Ready for budget")} aria-busy={busy} className="rounded-lg border px-4 py-3 text-sm">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h3 ref={heading} tabIndex={-1} className="font-medium outline-none">{t("Ready for budget")} <span className="ml-1 font-normal tabular-nums text-muted-foreground">{ready.length}</span></h3>
        {waiting ? <span className="text-muted-foreground">{t(waiting)}</span>
          : <Button ref={opener} type="button" size="sm" variant="outline" disabled={disabled || busy || !systems.length} onClick={() => setOpen(true)}>{t("Add to budget")}</Button>}
      </div>
      <ul>{ready.map(({ id, name, totals }) => <li key={id} className="flex justify-between gap-4 py-1.5">
        <span className="min-w-0 break-words">{name}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">{formatAmount(totals.expected)}{totals.hasExtra && ` + ${formatAmount(totals.extra)}`}</span>
      </li>)}</ul>
      <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" onCloseAutoFocus={event => {
          event.preventDefault();
          (opener.current?.isConnected ? opener.current : heading.current)?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>{t("Add to budget")}</DialogTitle>
            <DialogDescription className="sr-only">{t("Choose a system and priority for each component.")}</DialogDescription>
          </DialogHeader>
          <ul className="text-sm">{ready.map(({ id, name, items, totals }) => {
            const { systemId, priority, extraPriority, included: chosen } = choiceFor(id);
            return <li key={id} className="space-y-2 border-b py-3 first:pt-0 last:border-0 last:pb-0">
              <div className="flex items-center gap-3">
                <label className="flex min-w-0 flex-1 items-center gap-3 font-medium">
                  <Checkbox checked={chosen} disabled={busy} onCheckedChange={checked => choose(id, { included: checked === true })} /><span className="min-w-0 break-words">{name}</span>
                </label>
                {systems.length > 1 && <Select value={systemId} disabled={busy || !chosen} onValueChange={next => choose(id, { systemId: next })}>
                  <SelectTrigger size="sm" className="w-56" aria-label={t("Budget system for {name}", { name })}><SelectValue /></SelectTrigger>
                  <SelectContent>{systems.map(system => <SelectItem key={system.id} value={system.id}>{system.name}</SelectItem>)}</SelectContent>
                </Select>}
              </div>
              {/* A component can consist of possible extras only. */}
              {items.some(item => !item.extra) && <Entry label={t("Total")} amount={totals.expected}>{prioritySelect(t("Priority for {name}", { name }), priority, !chosen, next => choose(id, { priority: next }))}</Entry>}
              {totals.hasExtra && <Entry label={t("Possible extra")} amount={totals.extra}>{prioritySelect(t("Priority for possible extra in {name}", { name }), extraPriority, !chosen, next => choose(id, { extraPriority: next }))}</Entry>}
            </li>;
          })}</ul>
          <DialogFooter>
            <Button type="button" size="sm" disabled={busy || !included.length} onClick={() => void add()}>{t("Add to budget")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Entry({ label, amount, children }: { label: string; amount: bigint; children: React.ReactNode }) {
  return <div className="flex items-center gap-4 pl-7 text-muted-foreground"><span className="flex-1">{label}</span><span className="tabular-nums">{formatAmount(amount)}</span>{children}</div>;
}
