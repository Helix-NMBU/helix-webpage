import { Link } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { taskTypeName } from "../ProjectManagement/TaskFields";
import { STATUS_LABELS, type TaskStatus } from "../ProjectManagement/types";
import type { Plan } from "./plan";
import { canPlan, columnStatus, STEP_COLUMNS, type Schedule, type ScheduledComponent, type Step } from "./schedule";
import { Day, Slack } from "./Slack";

export const rowLink = "outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";
const isColumn = (step: Step) => (STEP_COLUMNS as readonly string[]).includes(step.type);

/** The status of a component's steps of one type, and when the last open one has to be finished. */
function Progress({ status, done = 0, total = 0, finish, late }: { status: TaskStatus; done?: number; total?: number; finish?: string; late?: boolean }) {
  const { t } = useMemberLanguage();
  return <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums" title={t(STATUS_LABELS[status])}>
    <TaskStatusIcon status={status} /><span className="sr-only">{t(STATUS_LABELS[status])}</span>
    {total > 1 && status !== "done" && <span className="text-muted-foreground">{done}/{total}</span>}
    {finish && <span className="text-muted-foreground"><Day date={finish} late={late} /></span>}
  </span>;
}

/** One row for each component. The ones with the least time to spare come first, and the ones without a plan last. */
export function ScheduleGrid({ schedule, plan, address, onPlan }: { schedule: Schedule; plan: Plan; address: (componentId: string) => string; onPlan: (componentId: string) => void }) {
  const { t, language } = useMemberLanguage();
  const projects = new Map(schedule.projects.map(project => [project.id, project.name]));
  const stepsOf = new Map<string, Step[]>();
  for (const step of schedule.steps) stepsOf.set(step.componentId, [...stepsOf.get(step.componentId) ?? [], step]);
  const hasOther = schedule.steps.some(step => !isColumn(step));
  const rank = ({ id, due }: ScheduledComponent) => due ? plan.slack.get(id) ?? 1e6 : 1e7;
  const rows = [...schedule.components].sort((a, b) => rank(a) - rank(b) || Number(!a.readyAt) - Number(!b.readyAt) || a.name.localeCompare(b.name));
  const cell = (steps: Step[]) => {
    const column = columnStatus(steps);
    if (!column) return null;
    const open = steps.flatMap(step => { const dates = plan.steps.get(step.id); return dates && dates.slack !== null ? [dates] : []; });
    return <Progress {...column} finish={open.map(item => item.latest).sort().reverse()[0]} late={open.some(item => item.slack! < 0)} />;
  };
  return <Table aria-label={t("Components")} className="[&_td]:h-9 [&_td]:py-0">
    <TableHeader><TableRow className="hover:bg-transparent">
      <TableHead className="w-full">{t("Component")}</TableHead>
      <TableHead className="min-w-24 text-right">{t("Slack")}</TableHead>
      <TableHead className="pr-6 text-right">{t("Finish by")}</TableHead>
      <TableHead>{t("Design")}</TableHead>
      {STEP_COLUMNS.map(type => <TableHead key={type} className="min-w-24">{taskTypeName(type, language)}</TableHead>)}
      {hasOther && <TableHead className="min-w-24">{t("Other")}</TableHead>}
    </TableRow></TableHeader>
    <TableBody>{rows.map(component => {
      const steps = stepsOf.get(component.id) ?? [];
      return <TableRow key={component.id} className="relative">
        <TableCell className="min-w-44 whitespace-normal break-words"><Link to={address(component.id)} className={rowLink}>
          <span className="font-medium">{component.name}</span> <span className="ml-1 text-muted-foreground">{projects.get(component.projectId)}</span></Link></TableCell>
        <TableCell className="text-right tabular-nums">{component.due ? <Slack days={plan.slack.get(component.id)} />
          : component.readyAt && canPlan(schedule, component) && <Button type="button" size="sm" variant="outline" className="relative z-10 h-7" aria-label={t("Plan {name}", { name: component.name })} onClick={() => onPlan(component.id)}>{t("Create plan")}</Button>}</TableCell>
        <TableCell className="pr-6 text-right tabular-nums">{component.due && <Day date={component.due} />}</TableCell>
        <TableCell><Progress status={component.readyAt ? "done" : "in_progress"} /></TableCell>
        {STEP_COLUMNS.map(type => <TableCell key={type}>{cell(steps.filter(step => step.type === type))}</TableCell>)}
        {hasOther && <TableCell>{cell(steps.filter(step => !isColumn(step)))}</TableCell>}
      </TableRow>;
    })}</TableBody>
  </Table>;
}

/** What waits for each shared machine, in the order it has to be done. */
export function MachineQueues({ schedule, plan, address }: { schedule: Schedule; plan: Plan; address: (componentId: string) => string }) {
  const { t } = useMemberLanguage();
  const steps = new Map(schedule.steps.map(step => [step.id, step]));
  const names = new Map(schedule.components.map(component => [component.id, component.name]));
  if (!plan.machines.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t("No steps wait for a machine")}</p>;
  return <div className="space-y-6">{plan.machines.map(({ machine, days, jobs }) => {
    const id = `machine-${encodeURIComponent(machine)}`;
    return <section key={machine} aria-labelledby={id} className="space-y-1">
      <h2 id={id} className="flex items-baseline gap-2 px-2 text-sm font-medium break-words">{machine}<span className="text-xs font-normal text-muted-foreground tabular-nums">{t(days === 1 ? "1 day" : "{count} days", { count: days })}</span></h2>
      <Table aria-labelledby={id} className="table-fixed [&_td]:h-9 [&_td]:py-0">
        <TableHeader><TableRow className="hover:bg-transparent">
          <TableHead>{t("Step")}</TableHead><TableHead className="w-1/4">{t("Component")}</TableHead><TableHead className="w-20 text-right">{t("Start")}</TableHead><TableHead className="w-20 text-right">{t("End")}</TableHead><TableHead className="w-28 text-right">{t("Delay")}</TableHead>
        </TableRow></TableHeader>
        <TableBody>{jobs.map(job => {
          const step = steps.get(job.stepId)!;
          return <TableRow key={job.stepId} className="relative">
            <TableCell><Link to={address(step.componentId)} className={`flex items-center gap-2 ${rowLink}`}><TaskStatusIcon status={step.status} /><span className="truncate">{step.title}</span></Link></TableCell>
            <TableCell className="truncate text-muted-foreground">{names.get(step.componentId)}</TableCell>
            <TableCell className="text-right tabular-nums"><Day date={job.start} /></TableCell>
            <TableCell className="text-right tabular-nums"><Day date={job.finish} /></TableCell>
            <TableCell className="text-right tabular-nums"><Slack days={job.late ? -job.late : null} /></TableCell>
          </TableRow>;
        })}</TableBody>
      </Table>
    </section>;
  })}</div>;
}
