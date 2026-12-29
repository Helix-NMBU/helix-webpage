import { useMemo, useRef, type Ref } from "react";
import { Link } from "react-router-dom";
import { IconArrowLeft } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ProjectDatePicker } from "../ProjectManagement/ProjectDatePicker";
import { projectDateLabel } from "../ProjectManagement/ProjectIndicators";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import type { ProjectMember } from "../ProjectManagement/types";
import { layoutNetwork } from "./network-layout";
import type { Plan } from "./plan";
import { canPlan, type Schedule, type ScheduleChange, type ScheduledComponent, type Step } from "./schedule";
import { Slack } from "./Slack";
import { StepNetwork } from "./StepNetwork";
import { StepTable } from "./StepTable";

const fieldsOf = ({ title, type, days, machine, waitsFor, assigneeIds }: Step) => ({ title, type, days, machine, waitsFor, assigneeIds });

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

export function ComponentSchedule({ schedule, plan, component, members, heading, back, busy, save, onOpen }: {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; members: ProjectMember[]; heading: Ref<HTMLHeadingElement>; back: string; busy: boolean;
  save: (create: (latest: Schedule) => ScheduleChange | null) => Promise<boolean>; onOpen: (componentId: string) => void;
}) {
  const { t, language } = useMemberLanguage();
  const titles = useRef(new Map<string, HTMLElement>());
  const { id, name, owners, due } = component;
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  const canEdit = canPlan(schedule, component);
  const people = useMemo(() => {
    // Directory members have a photo. Everybody else is shown by name.
    const known = new Set(members.map(member => member.id));
    return [...members, ...schedule.members.filter(member => !known.has(member.id))];
  }, [members, schedule.members]);
  const { layout, byId, own } = useMemo(() => network(id, schedule.steps), [id, schedule.steps]);
  const names = useMemo(() => new Map(schedule.components.map(item => [item.id, item.name])), [schedule.components]);
  const componentName = useMemo(() => (key: string) => names.get(key) ?? "", [names]);
  const shownOwners = owners.map(owner => people.find(member => member.id === owner.memberId) ?? { id: owner.memberId ?? owner.name, name: owner.name });

  const delays = useMemo(() => new Map(plan.machines.flatMap(queue => queue.jobs.map(job => [job.stepId, job.late]))), [plan.machines]);

  /** Uses the latest version of the step, so one field never brings back an older value of another. */
  const withStep = (stepId: string, create: (step: Step) => ScheduleChange) => save(latest => create(latest.steps.find(step => step.id === stepId) ?? byId.get(stepId)!));
  return <div className="space-y-5">
    <div className="space-y-1">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <Link to={back} className="inline-flex items-center gap-1 rounded text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><IconArrowLeft className="size-4" aria-hidden="true" />{t("Schedule")}</Link>
        {!due && canEdit && <Button type="button" size="sm" disabled={busy} onClick={() => void save(() => ({ action: "planComponent", componentId: id }))}>{t("Create plan")}</Button>}
      </div>
      <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight break-words outline-none">{name}</h2>
      <div className="flex min-h-8 flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-sm">
        {due ? <>
          <span className="flex items-center gap-2.5"><span className="text-muted-foreground">{t("Finish by")}</span>
            {canEdit ? <ProjectDatePicker id="component-finish" label={t("Finish by")} value={due} inline required showYear onChange={date => { if (date && date !== due) void save(() => ({ action: "setDue", componentId: id, due: date })); }} />
              : projectDateLabel(due, language)}</span>
          <span className="flex items-center gap-2 tabular-nums"><span className="text-muted-foreground">{t("Slack")}</span><Slack days={plan.slack.get(id)} /></span>
        </> : <span className="text-muted-foreground">{t("Not planned yet")}</span>}
        {shownOwners.length > 0 && <AssigneeAvatars assigneeIds={shownOwners.map(owner => owner.id)} members={shownOwners} showNames showNamesAtAllSizes />}
        {project.access ? <Link to={`/projects/${project.id}?tab=design&component=${id}`} className="rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("Open design")}</Link>
          : <span className="text-muted-foreground">{project.name}</span>}
      </div>
    </div>
    {due && <>
      {own.length > 0 && <StepNetwork layout={layout} steps={byId} dates={plan.steps} componentId={id} componentName={componentName}
        onOpen={step => { if (step.componentId === id) titles.current.get(step.id)?.focus(); else onOpen(step.componentId); }} />}
      <StepTable steps={own} allSteps={schedule.steps} dates={plan.steps} delays={delays} members={people} eligible={people.filter(member => project.memberIds.includes(member.id))} canEdit={canEdit}
        canReport={step => canEdit || !schedule.closed && step.assigneeIds.includes(schedule.viewerId) && project.memberIds.includes(schedule.viewerId)}
        opensTasks={!!project.access} componentName={componentName} titles={titles}
        onEdit={(stepId, edit) => withStep(stepId, step => ({ action: "saveStep", id: step.id, expectedRevision: step.revision, fields: { ...fieldsOf(step), ...edit(step) } }))}
        onStatus={(stepId, status) => void withStep(stepId, step => ({ action: "setStatus", id: step.id, expectedRevision: step.revision, status }))}
        onAdd={title => save(() => ({ action: "addStep", componentId: id, id: crypto.randomUUID(), fields: { title, type: "manufacturing", days: 1, machine: "", waitsFor: [], assigneeIds: [] } }))}
        onRemove={stepId => save(latest => {
          const step = latest.steps.find(item => item.id === stepId);
          return step ? { action: "removeStep", id: stepId, expectedRevision: step.revision } : null;
        })} />
    </>}
  </div>;
}
