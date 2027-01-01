import { Link, useLocation } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ChosenMark } from "../ProjectComponents/Concepts";
import { FeedbackCount } from "../ProjectComponents/FeedbackCount";
import { ListGroup, useListGroups } from "../ProjectManagement/ListGroup";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { taskTypeName } from "../ProjectManagement/TaskFields";
import type { PlatformLanguage } from "../MemberPlatform/MemberLanguage";
import { STATUS_LABELS, type TaskStatus } from "../ProjectManagement/types";
import { scheduleNorwegian } from "./copy";
import type { Plan } from "./plan";
import { canPlan, componentStages, PHASE_LABELS, STAGES, type Phase, type Schedule, type ScheduledComponent, type ScheduledConcept } from "./schedule";
import { PhaseIcon } from "./PhaseIcon";
import { Day, Slack } from "./Slack";

export const rowLink = "outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";
/** Assembly is work here, and not the noun from the bill of materials. */
export const stageName = (stage: Phase, language: PlatformLanguage) => stage === "assembly" ? taskTypeName(stage, language) : language === "nb" ? scheduleNorwegian[PHASE_LABELS[stage]] ?? PHASE_LABELS[stage] : PHASE_LABELS[stage];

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

/** The chosen concept, or the ones that are still explored. A component with one concept has nothing to choose. */
export function ConceptNames({ concepts }: { concepts: ScheduledConcept[] }) {
  if (concepts.length < 2) return null;
  const chosen = concepts.find(concept => concept.chosen);
  return chosen ? <span className="flex min-w-0 items-center gap-1.5"><ChosenMark /><span className="truncate" title={chosen.name}>{chosen.name}</span></span>
    : <span className="line-clamp-2 break-words text-muted-foreground">{concepts.map(concept => concept.name).join(", ")}</span>;
}

/** Every design is finished here. */
const MADE_STAGES = STAGES.filter(stage => stage !== "design");
/** The page of a subsystem leads back to the view it was opened from. */
export function useReturnState() {
  const { pathname, search } = useLocation();
  return { from: pathname + search };
}
export const GROUPINGS = [{ value: "", label: "No grouping" }, { value: "system", label: "System" }, { value: "project", label: "Project" }] as const;
export type Grouping = typeof GROUPINGS[number]["value"];

/** One row for each component. The ones with the least time to spare come first, also in a group, and the ones without a plan last. */
export function ScheduleGrid({ schedule, plan, grouping, address, onPlan }: { schedule: Schedule; plan: Plan; grouping: Grouping; address: (componentId: string) => string; onPlan: (componentId: string) => void }) {
  const { t, language } = useMemberLanguage();
  const opened = useReturnState();
  const projects = new Map(schedule.projects.map(project => [project.id, project.name]));
  const rank = ({ id, due }: ScheduledComponent) => due ? plan.slack.get(id) ?? 1e6 : 1e7;
  const rows = [...schedule.components].sort((a, b) => rank(a) - rank(b) || Number(!a.readyAt) - Number(!b.readyAt) || a.name.localeCompare(b.name));
  const disclosure = useListGroups();
  const groups = new Map<string, ScheduledComponent[]>();
  for (const component of rows) {
    const name = grouping === "system" ? component.system : grouping === "project" ? projects.get(component.projectId) ?? "" : "";
    groups.set(name, [...groups.get(name) ?? [], component]);
  }
  const explored = rows.some(component => component.concepts.length > 1);
  const columns = 3 + Number(explored) + MADE_STAGES.length;
  return <Table aria-label={t("Subsystems")} className="[&_td]:h-9 [&_td]:py-0">
    <TableHeader><TableRow className="hover:bg-transparent">
      <TableHead className="w-full">{t("Subsystem")}</TableHead>
      {explored && <TableHead className="min-w-40">{t("Concept")}</TableHead>}
      <TableHead className="min-w-24 text-right">{t("Slack")}</TableHead>
      <TableHead className="pr-6 text-right">{t("Finish by")}</TableHead>
      {MADE_STAGES.map(stage => <TableHead key={stage} className="min-w-24"><span className="flex items-center gap-1.5"><PhaseIcon phase={stage} />{stageName(stage, language)}</span></TableHead>)}
    </TableRow></TableHeader>
    {[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([name, components]) => {
      // The list of closed groups is separated by commas.
      const id = encodeURIComponent(name);
      return <TableBody key={id}>
        {grouping && <TableRow className="hover:bg-transparent"><TableCell colSpan={columns} className="p-0!"><ListGroup id={id} groups={disclosure} count={components.length}>{name}</ListGroup></TableCell></TableRow>}
        {(!grouping || disclosure.isOpen(id)) && components.map(component => {
          const stages = new Map(componentStages(component, schedule.steps, plan.steps).map(item => [item.stage, item]));
          return <TableRow key={component.id} className="relative">
            <TableCell className="min-w-44 whitespace-normal break-words"><Link to={address(component.id)} state={opened} className={rowLink}>
              <span className="font-medium">{component.name}</span> <span className="ml-1 text-muted-foreground">{grouping !== "project" && projects.get(component.projectId)}</span> <FeedbackCount count={component.openFeedback} className="ml-1 align-middle" /></Link></TableCell>
            {explored && <TableCell className="max-w-56 whitespace-normal"><ConceptNames concepts={component.concepts} /></TableCell>}
            <TableCell className="text-right tabular-nums">{component.due ? <Slack days={plan.slack.get(component.id)} />
              : canPlan(schedule, component) && <Button type="button" size="sm" variant="outline" className="relative z-10 h-7" aria-label={t("Plan {name}", { name: component.name })} onClick={() => onPlan(component.id)}>{t("Suggest plan")}</Button>}</TableCell>
            <TableCell className="pr-6 text-right tabular-nums">{component.due && <Day date={component.due} />}</TableCell>
            {MADE_STAGES.map(stage => {
              const progress = stages.get(stage);
              return <TableCell key={stage}>{progress && <Progress {...progress} finish={progress.dates?.latest} late={!!progress.dates && progress.dates.slack < 0} />}</TableCell>;
            })}
          </TableRow>;
        })}
      </TableBody>;
    })}
  </Table>;
}

/** What waits for each shared machine, in the order it has to be done. */
export function MachineQueues({ schedule, plan, address }: { schedule: Schedule; plan: Plan; address: (componentId: string) => string }) {
  const { t } = useMemberLanguage();
  const opened = useReturnState();
  const steps = new Map(schedule.steps.map(step => [step.id, step]));
  const names = new Map(schedule.components.map(component => [component.id, component.name]));
  if (!plan.machines.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t("No steps wait for a machine")}</p>;
  return <div className="space-y-6">{plan.machines.map(({ machine, days, jobs }) => {
    const id = `machine-${encodeURIComponent(machine)}`;
    return <section key={machine} aria-labelledby={id} className="space-y-1">
      <h2 id={id} className="flex items-baseline gap-2 px-2 text-sm font-medium break-words">{machine}<span className="text-xs font-normal text-muted-foreground tabular-nums">{t(days === 1 ? "1 day" : "{count} days", { count: days })}</span></h2>
      <Table aria-labelledby={id} className="table-fixed [&_td]:h-9 [&_td]:py-0">
        <TableHeader><TableRow className="hover:bg-transparent">
          <TableHead>{t("Step")}</TableHead><TableHead className="w-1/4">{t("Subsystem")}</TableHead><TableHead className="w-20 text-right">{t("Start")}</TableHead><TableHead className="w-20 text-right">{t("End")}</TableHead><TableHead className="w-28 text-right">{t("Delay")}</TableHead>
        </TableRow></TableHeader>
        <TableBody>{jobs.map(job => {
          const step = steps.get(job.stepId)!;
          return <TableRow key={job.stepId} className="relative">
            <TableCell><Link to={address(step.componentId)} state={opened} className={`flex items-center gap-2 ${rowLink}`}><TaskStatusIcon status={step.status} /><span className="truncate">{step.title}</span></Link></TableCell>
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
