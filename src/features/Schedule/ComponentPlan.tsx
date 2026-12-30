import { useMemo, type RefObject } from "react";
import { flushSync } from "react-dom";
import { IconChevronRight } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { ProjectMember } from "../ProjectManagement/types";
import { layoutNetwork } from "./network-layout";
import type { Plan } from "./plan";
import { canPlan, canReport, componentStages, confirmRefusal, type Schedule, type ScheduledComponent, type Step } from "./schedule";
import { stageName } from "./ScheduleGrid";
import type { StepChanges } from "./step-changes";
import { StepNetwork } from "./StepNetwork";
import { StepTable } from "./StepTable";

/** Its own steps in the order of the network, together with the steps in other components they are linked to. */
function network(componentId: string, steps: Step[]) {
  const own = steps.filter(step => step.componentId === componentId);
  const ids = new Set(own.map(step => step.id));
  const before = new Set(own.flatMap(step => step.waitsFor));
  const near = steps.filter(step => !ids.has(step.id) && (before.has(step.id) || step.waitsFor.some(id => ids.has(id))));
  // Links between two other components say nothing about this one.
  const layout = layoutNetwork([...own, ...near.map(step => ({ id: step.id, waitsFor: step.waitsFor.filter(id => ids.has(id)) }))]);
  const byId = new Map([...own, ...near].map(step => [step.id, step]));
  return { layout, byId, own: layout.nodes.flatMap(({ id }) => ids.has(id) ? [byId.get(id)!] : []) };
}

/** The way from the design to the car, with the steps folded away until they are needed. */
export function ComponentPlan({ schedule, plan, component, people, busy, changes, titles, heading, open, onOpen, onOpenComponent }: {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; people: ProjectMember[]; busy: boolean; changes: StepChanges; /** The names of the steps, for moving the focus there. */ titles: RefObject<Map<string, HTMLElement>>;
  heading: RefObject<HTMLHeadingElement | null>; open: boolean; onOpen: (open: boolean) => void; onOpenComponent: (componentId: string) => void;
}) {
  const { t, language } = useMemberLanguage();
  const { id, due } = component;
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  const canEdit = canPlan(schedule, component);
  const { layout, byId, own } = useMemo(() => network(id, schedule.steps), [id, schedule.steps]);
  const names = useMemo(() => new Map(schedule.components.map(item => [item.id, item.name])), [schedule.components]);
  const componentName = useMemo(() => (key: string) => names.get(key) ?? "", [names]);
  const delays = useMemo(() => new Map(plan.machines.flatMap(queue => queue.jobs.map(job => [job.stepId, job.late]))), [plan.machines]);
  if (!due) return canEdit && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void changes.plan(id)}>{t("Suggest plan")}</Button>;
  const unconfirmed = canEdit ? componentStages(component, own, plan.steps).filter(({ stage }) => !confirmRefusal(component, own, stage)) : [];
  return <div className="space-y-3">
    {own.length > 0 && <StepNetwork layout={layout} steps={byId} dates={plan.steps} componentId={id} componentName={componentName}
      onOpen={step => {
        if (step.componentId !== id) return onOpenComponent(step.componentId);
        flushSync(() => onOpen(true));
        titles.current.get(step.id)?.focus();
      }} />}
    {unconfirmed.length > 0 && <div role="group" aria-label={t("Confirm plan")} className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">{t("Confirm plan")}</span>
      {unconfirmed.map(({ stage }) => <Button key={stage} type="button" size="sm" variant="outline" disabled={busy} onClick={() => void changes.confirm(id, stage).then(saved => { if (saved) heading.current?.focus(); })}>{stageName(stage, language)}</Button>)}
    </div>}
    <Collapsible open={open} onOpenChange={onOpen}>
      <CollapsibleTrigger asChild><Button type="button" size="sm" variant="ghost" className="group -ml-2.5 aria-expanded:not-hover:bg-transparent">
        <IconChevronRight aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none" />{t("Steps")}<span className="text-xs font-normal tabular-nums text-muted-foreground">{own.length}</span></Button></CollapsibleTrigger>
      <CollapsibleContent>
        <StepTable steps={own} allSteps={schedule.steps} dates={plan.steps} delays={delays} members={people} eligible={people.filter(member => project.memberIds.includes(member.id))} canEdit={canEdit}
          canReport={step => canReport(schedule, step)}
          opensTasks={!!project.access} componentName={componentName} titles={titles}
          onEdit={(stepId, edit) => changes.edit(byId.get(stepId)!, edit)}
          onStatus={(stepId, status) => void changes.status(byId.get(stepId)!, status)}
          onAdd={title => changes.add(id, { title, type: "manufacturing" })}
          onRemove={stepId => changes.remove(byId.get(stepId)!)} />
      </CollapsibleContent>
    </Collapsible>
  </div>;
}
