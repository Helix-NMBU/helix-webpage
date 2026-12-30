import { Link } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { FeedbackCount } from "../ProjectComponents/FeedbackCount";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { taskTypeName } from "../ProjectManagement/TaskFields";
import type { PlatformLanguage } from "../MemberPlatform/MemberLanguage";
import { STATUS_LABELS, type TaskStatus } from "../ProjectManagement/types";
import { scheduleNorwegian } from "./copy";
import type { Plan } from "./plan";
import { canPlan, componentStages, STAGES, STAGE_LABELS, type Schedule, type ScheduledComponent, type Stage } from "./schedule";
import { Day, Slack } from "./Slack";

export const rowLink = "outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";
/** Assembly is work here, and not the noun from the bill of materials. */
export const stageName = (stage: Stage, language: PlatformLanguage) => stage === "assembly" ? taskTypeName(stage, language) : language === "nb" ? scheduleNorwegian[STAGE_LABELS[stage]] ?? STAGE_LABELS[stage] : STAGE_LABELS[stage];

/** The status of a component's steps in one stage, and when the last open one has to be finished. */
function Progress({ status, suggested, done = 0, total = 0, finish, late }: { status: TaskStatus; suggested?: boolean; done?: number; total?: number; finish?: string; late?: boolean }) {
  const { t } = useMemberLanguage();
  const name = suggested ? t("Suggested") : t(STATUS_LABELS[status]);
  return <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums" title={name}>
    <TaskStatusIcon status={suggested ? "backlog" : status} /><span className="sr-only">{name}</span>
    {!suggested && total > 1 && status !== "done" && <span className="text-muted-foreground">{done}/{total}</span>}
    {finish && <span className="text-muted-foreground"><Day date={finish} late={late} /></span>}
  </span>;
}

/** One row for each component. The ones with the least time to spare come first, and the ones without a plan last. */
export function ScheduleGrid({ schedule, plan, address, onPlan }: { schedule: Schedule; plan: Plan; address: (componentId: string) => string; onPlan: (componentId: string) => void }) {
  const { t, language } = useMemberLanguage();
  const projects = new Map(schedule.projects.map(project => [project.id, project.name]));
  const rank = ({ id, due }: ScheduledComponent) => due ? plan.slack.get(id) ?? 1e6 : 1e7;
  const rows = [...schedule.components].sort((a, b) => rank(a) - rank(b) || Number(!a.readyAt) - Number(!b.readyAt) || a.name.localeCompare(b.name));
  return <Table aria-label={t("Components")} className="[&_td]:h-9 [&_td]:py-0">
    <TableHeader><TableRow className="hover:bg-transparent">
      <TableHead className="w-full">{t("Component")}</TableHead>
      <TableHead className="min-w-24 text-right">{t("Slack")}</TableHead>
      <TableHead className="pr-6 text-right">{t("Finish by")}</TableHead>
      {STAGES.map(stage => <TableHead key={stage} className="min-w-24">{stageName(stage, language)}</TableHead>)}
    </TableRow></TableHeader>
    <TableBody>{rows.map(component => {
      const stages = new Map(componentStages(component, schedule.steps, plan.steps).map(item => [item.stage, item]));
      return <TableRow key={component.id} className="relative">
        <TableCell className="min-w-44 whitespace-normal break-words"><Link to={address(component.id)} className={rowLink}>
          <span className="font-medium">{component.name}</span> <span className="ml-1 text-muted-foreground">{projects.get(component.projectId)}</span> <FeedbackCount count={component.openFeedback} className="ml-1 align-middle" /></Link></TableCell>
        <TableCell className="text-right tabular-nums">{component.due ? <Slack days={plan.slack.get(component.id)} />
          : canPlan(schedule, component) && <Button type="button" size="sm" variant="outline" className="relative z-10 h-7" aria-label={t("Plan {name}", { name: component.name })} onClick={() => onPlan(component.id)}>{t("Suggest plan")}</Button>}</TableCell>
        <TableCell className="pr-6 text-right tabular-nums">{component.due && <Day date={component.due} />}</TableCell>
        {STAGES.map(stage => {
          const progress = stages.get(stage);
          return <TableCell key={stage}>{progress && <Progress {...progress} finish={progress.dates?.latest} late={!!progress.dates && progress.dates.slack < 0} />}</TableCell>;
        })}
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
