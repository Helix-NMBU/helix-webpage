import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconArrowLeft } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ComponentStatus, Owners } from "../ProjectComponents/ComponentStatus";
import { Feedback } from "../ProjectComponents/FeedbackList";
import { fileRows } from "../ProjectComponents/files";
import { useComponentFiles } from "../ProjectComponents/FilesSection";
import { LastYearSection, useLastYear } from "../ProjectComponents/LastYearSection";
import { NEXT_STEPS, nextStep, type NextStep } from "../ProjectComponents/next-step";
import { useComponentDesign } from "../ProjectComponents/useComponentDesign";
import { useFeedback } from "../ProjectComponents/useFeedback";
import { useProjectComponents } from "../ProjectComponents/useProjectComponents";
import { ProjectDatePicker } from "../ProjectManagement/ProjectDatePicker";
import { projectDateLabel, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import type { ProjectMember } from "../ProjectManagement/types";
import { ComponentPlan } from "./ComponentPlan";
import type { Plan } from "./plan";
import { canPlan, componentStages, inProduction, type Schedule, type ScheduleChange, type ScheduledComponent } from "./schedule";
import { stageName } from "./ScheduleGrid";
import { Slack } from "./Slack";
import { stepChanges } from "./step-changes";

type SaveSchedule = (create: (latest: Schedule) => ScheduleChange | null) => Promise<boolean>;
interface PageProps {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; members: ProjectMember[]; heading: RefObject<HTMLHeadingElement | null>; /** The car without this component. */ back: string; busy: boolean;
  save: SaveSchedule; /** Something outside the schedule changed what it shows. */ onChanged: () => void;
}
/** Where the page was opened from. */
const backLabel = (from = "") => from.startsWith("/projects/") ? "Design" : from.startsWith("/production/schedule") ? "Schedule" : "Systems";
const quietLink = "rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** What everybody in the season sees. The design comes in for those who can open the project. */
function useSharedParts({ component }: PageProps) {
  const [params] = useSearchParams();
  const feedback = useFeedback(component.id);
  const lastYear = useLastYear(component.id);
  const [lastYearOpen, setLastYearOpen] = useState(!component.readyAt);
  // While a component is designed, the steps would only push the design down.
  const [stepsOpen, setStepsOpen] = useState(!!component.readyAt || params.has("step"));
  const titles = useRef(new Map<string, HTMLElement>());
  return { feedback, lastYear, lastYearOpen, setLastYearOpen, stepsOpen, setStepsOpen, titles };
}

function Layout({ schedule, plan, component, members, heading, back, busy, save, onChanged, parts, controls, status, about, next, design, current }: PageProps & {
  parts: ReturnType<typeof useSharedParts>; controls?: ReactNode; status?: ReactNode; about?: ReactNode; next?: ReactNode; design?: ReactNode; /** The concept a new comment is about. */ current: string | null;
}) {
  const { t, language } = useMemberLanguage();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const { id, name, owners, due, concepts } = component;
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  const canEdit = canPlan(schedule, component);
  const planned = inProduction(component, schedule.steps);
  const people = useMemo(() => {
    // Directory members have a photo. Everybody else is shown by name.
    const known = new Set(members.map(member => member.id));
    return [...members, ...schedule.members.filter(member => !known.has(member.id))];
  }, [members, schedule.members]);
  const changes = useMemo(() => stepChanges(save), [save]);
  const stage = componentStages(component, schedule.steps, plan.steps).find(item => item.status !== "done");
  return <div className="space-y-6">
    <div className="max-w-4xl space-y-1">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <Link to={from ?? back} className={`inline-flex items-center gap-1 text-sm ${quietLink}`}><IconArrowLeft className="size-4" aria-hidden="true" />{t(backLabel(from))}</Link>
        {controls && <div className="flex items-center gap-1">{controls}</div>}
      </div>
      <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight break-words outline-none">{name}</h2>
      {about}
      <div className="flex min-h-8 flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-sm">
        {stage && <span className="flex items-center gap-2 whitespace-nowrap"><span className="text-muted-foreground">{t("Current stage")}</span><TaskStatusIcon status={stage.suggested ? "backlog" : stage.status} />{stageName(stage.stage, language)}
          {stage.total > 1 && !stage.suggested && <span className="tabular-nums text-muted-foreground">{stage.done}/{stage.total}</span>}</span>}
        {status}
        {/* The schedule starts when the design is finished. */}
        {!planned ? null : due ? <>
          <span className="flex items-center gap-2.5"><span className="text-muted-foreground">{t("Finish by")}</span>
            {canEdit ? <ProjectDatePicker id="component-finish" label={t("Finish by")} value={due} inline required showYear onChange={date => { if (date && date !== due) void save(() => ({ action: "setDue", componentId: id, due: date })); }} />
              : projectDateLabel(due, language)}</span>
          <span className="flex items-center gap-2 tabular-nums"><span className="text-muted-foreground">{t("Slack")}</span><Slack days={plan.slack.get(id)} /></span>
        </> : <span className="text-muted-foreground">{t("Not planned yet")}</span>}
        <Owners owners={owners} members={people} showNames />
        {project.access ? <Link to={`/projects/${project.id}?tab=design`} className={quietLink}>{project.name}</Link> : <span className="text-muted-foreground">{project.name}</span>}
      </div>
      {next}
    </div>
    <div className="max-w-4xl space-y-6">
      <LastYearSection record={parts.lastYear} open={parts.lastYearOpen} onOpen={parts.setLastYearOpen} />
      {design}
    </div>
    {planned && <ComponentPlan schedule={schedule} plan={plan} component={component} people={people} busy={busy} changes={changes} titles={parts.titles} heading={heading} open={parts.stepsOpen} onOpen={parts.setStepsOpen} />}
    <div className="max-w-4xl">
      <div data-part="feedback"><Feedback feedback={parts.feedback} concepts={concepts} current={current} members={people} onChanged={onChanged} /></div>
    </div>
  </div>;
}

/** The one page of a component: what to do next, the design, its steps and what others say about it. Give it a key from the component. */
export function ComponentPage(props: PageProps) {
  const project = props.schedule.projects.find(item => item.id === props.component.projectId);
  return project?.access ? <DesignedPage {...props} /> : <PlannedPage {...props} />;
}

/** For members outside the project, who see the plan and can comment. */
function PlannedPage(props: PageProps) {
  return <Layout {...props} parts={useSharedParts(props)} current={props.component.concepts.find(concept => concept.chosen)?.id ?? null} />;
}

function DesignedPage(props: PageProps) {
  const { schedule, component: scheduled, heading, back, onChanged, save } = props;
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const parts = useSharedParts(props);
  const { feedback, lastYear, titles, setLastYearOpen, setStepsOpen } = parts;
  const record = useProjectComponents(scheduled.projectId);
  const files = useComponentFiles(scheduled.id);
  const design = useComponentDesign({ componentId: scheduled.id, record, files, comments: feedback.data?.comments ?? [], heading, onPlanChanged: onChanged, onDeleted: () => void navigate(back, { replace: true }) });
  const { load } = record;
  const saveSteps = useMemo((): SaveSchedule => async create => {
    let made: ScheduleChange | null = null;
    const saved = await save(latest => made = create(latest));
    // Finished steps bring the parts in the bill of materials on.
    if (saved && (made as ScheduleChange | null)?.action === "setStatus") void load(true);
    return saved;
  }, [save, load]);

  const next = design?.canEdit && lastYear.data && files.data && feedback.data
    ? nextStep({ component: design.component, scheduled: { ...scheduled, openFeedback: feedback.data.comments.filter(comment => !comment.resolved).length }, steps: schedule.steps, lastYear: lastYear.data, files: files.data }) : null;
  const root = useRef<HTMLDivElement>(null);
  const [params] = useSearchParams();
  const linked = params.get("step");
  // A task leads to its step, which is below the design.
  const [jump, setJump] = useState<NextStep | undefined>(linked ? { kind: "step", id: linked, title: "" } : undefined);
  const conceptId = design?.conceptId;
  // Runs once the concept it leads to is open.
  useEffect(() => {
    if (!jump || !design || !files.data || "conceptId" in jump && jump.conceptId !== conceptId) return;
    setJump(undefined);
    const labelled = (label: string) => [...root.current?.querySelectorAll<HTMLElement>("[aria-label]") ?? []].find(node => node.getAttribute("aria-label") === label);
    const inside = (selector: string) => root.current?.querySelector<HTMLElement>(selector);
    const { component } = design;
    const find = (): HTMLElement | null | undefined => {
      switch (jump.kind) {
        case "lastYear": return labelled(t("Notes about last year"));
        case "describe": return labelled(t("Description"));
        case "cost": {
          const unpriced = component.concepts.find(concept => concept.id === jump.conceptId)?.items.find(item => item.unitOre === null);
          return labelled(unpriced ? t("Price for {name}", { name: unpriced.description }) : t("New item"));
        }
        case "feedback": return inside('[data-part="feedback"] [role="checkbox"]');
        case "choose": return inside('[data-next="choose"]');
        case "check": return inside('[data-supply="unchecked"]');
        case "order": return inside('[data-supply="order"]');
        case "delivery": return inside('[data-delivery="missing"] button');
        case "plan": return inside('[data-next="plan"] button');
        case "files": {
          const missing = fileRows(jump.conceptId, component.items, files.data!).find(row => !row.complete);
          return missing && labelled(t("Attach file to {name}", { name: t(missing.label) }));
        }
        case "step": return titles.current.get(jump.id);
      }
    };
    const found = find();
    found?.focus({ preventScroll: true });
    found?.scrollIntoView({ block: "center" });
  }, [jump, design, conceptId, files.data, titles, t]);
  function start(step: NextStep) {
    // What is folded away has to be there before the focus can move to it.
    if (step.kind === "lastYear") flushSync(() => setLastYearOpen(true));
    if (step.kind === "step" || step.kind === "plan") flushSync(() => setStepsOpen(true));
    if ("conceptId" in step && step.conceptId !== conceptId) design!.openConcept(step.conceptId);
    setJump(step);
  }
  // The button at the top says it already.
  const shown = next?.kind !== "finish" ? next : null;

  return <div ref={root}>
    <Layout {...props} save={saveSteps} parts={parts} current={conceptId ?? null} controls={design?.controls(next)} about={design?.about} status={scheduled.readyAt && design && <ComponentStatus component={design.component} />}
      next={shown && <p className="flex min-h-8 items-center gap-3 pt-1 text-sm"><span className="text-muted-foreground">{t("Next step")}</span>
        <Button type="button" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal text-left" onClick={() => start(shown)}>{shown.kind === "step" ? shown.title : t(NEXT_STEPS[shown.kind])}</Button></p>}
      design={design ? design.sections : record.failed ? <Button type="button" size="sm" variant="outline" onClick={() => void record.load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading subsystems")} columns={4} rows={4} />} />
    {design?.dialog}
  </div>;
}
