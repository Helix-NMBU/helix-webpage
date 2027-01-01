import { useMemo, type RefObject } from "react";
import { IconChevronRight } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { ProjectMember } from "../ProjectManagement/types";
import type { Plan } from "./plan";
import { canPlan, canReport, componentStages, confirmRefusal, stageOf, type Schedule, type ScheduledComponent, type Step } from "./schedule";
import { stageName } from "./ScheduleGrid";
import type { StepChanges } from "./step-changes";
import { StepTable } from "./StepTable";

/** Its own steps, each one after everything it waits for. */
function inOrder(componentId: string, steps: Step[]) {
  const own = new Map(steps.filter(step => step.componentId === componentId).map(step => [step.id, step]));
  const depths = new Map<string, number>();
  const depth = (step: Step): number => {
    const known = depths.get(step.id);
    if (known !== undefined) return known;
    const result = Math.max(-1, ...step.waitsFor.flatMap(id => { const before = own.get(id); return before ? [depth(before)] : []; })) + 1;
    depths.set(step.id, result);
    return result;
  };
  return [...own.values()].sort((a, b) => depth(a) - depth(b));
}

/** The steps from the design to the car, folded away until they are needed. */
export function ComponentPlan({ schedule, plan, component, people, busy, changes, titles, heading, open, onOpen }: {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; people: ProjectMember[]; busy: boolean; changes: StepChanges; /** The names of the steps, for moving the focus there. */ titles: RefObject<Map<string, HTMLElement>>;
  heading: RefObject<HTMLHeadingElement | null>; open: boolean; onOpen: (open: boolean) => void;
}) {
  const { t, language } = useMemberLanguage();
  const { id, due } = component;
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  const canEdit = canPlan(schedule, component);
  const own = useMemo(() => inOrder(id, schedule.steps), [id, schedule.steps]);
  const byId = useMemo(() => new Map(own.map(step => [step.id, step])), [own]);
  const names = useMemo(() => new Map(schedule.components.map(item => [item.id, item.name])), [schedule.components]);
  const componentName = useMemo(() => (key: string) => names.get(key) ?? "", [names]);
  const delays = useMemo(() => new Map(plan.machines.flatMap(queue => queue.jobs.map(job => [job.stepId, job.late]))), [plan.machines]);
  if (!due) return canEdit && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void changes.plan(id)}>{t("Suggest plan")}</Button>;
  const unconfirmed = canEdit ? componentStages(component, own, plan.steps).flatMap(({ stage }) => stage === "concept" || confirmRefusal(component, own, stage) ? [] : [stage]) : [];
  return <Collapsible open={open} onOpenChange={onOpen}>
    <CollapsibleTrigger asChild><Button type="button" size="sm" variant="ghost" className="group -ml-2.5 aria-expanded:not-hover:bg-transparent">
      <IconChevronRight aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none" />{t("Steps")}<span className="text-xs font-normal tabular-nums text-muted-foreground">{own.length}</span></Button></CollapsibleTrigger>
    <CollapsibleContent>
      {unconfirmed.length > 0 && <div role="group" data-next="plan" aria-label={t("Confirm plan")} className="flex flex-wrap items-center gap-2 py-2 text-sm">
        <span className="text-muted-foreground">{t("Confirm plan")}</span>
        {unconfirmed.map(stage => <Button key={stage} type="button" size="sm" variant="outline" disabled={busy} onClick={() => void changes.confirm(id, stage).then(saved => { if (saved) heading.current?.focus(); })}>{stageName(stage, language)}</Button>)}
      </div>}
      <StepTable steps={own} allSteps={schedule.steps} dates={plan.steps} delays={delays} members={people} eligible={people.filter(member => project.memberIds.includes(member.id))} canEdit={canEdit}
        canReport={step => canReport(schedule, step)}
        opensTasks={!!project.access} componentName={componentName} titles={titles}
        onEdit={(stepId, edit) => changes.edit(byId.get(stepId)!, edit)}
        onStatus={(stepId, status) => void changes.status(byId.get(stepId)!, status)}
        onAdd={title => changes.add(id, { title, type: own.some(step => stageOf(step) === "production" || stageOf(step) === "assembly") ? "manufacturing" : "preparation" })}
        onRemove={stepId => changes.remove(byId.get(stepId)!)} />
    </CollapsibleContent>
  </Collapsible>;
}
