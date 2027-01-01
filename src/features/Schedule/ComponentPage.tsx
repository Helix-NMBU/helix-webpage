import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconCheck } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Switch } from "@libs/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { usePageRecord } from "../MemberPlatform/MemberPageRecord";
import { AllFiles } from "../ProjectComponents/AllFiles";
import { ComponentStatus, Owners } from "../ProjectComponents/ComponentStatus";
import { isUndecided } from "../ProjectComponents/components";
import { aboutConcepts, aboutDesign, aboutProduction, isOpen } from "../ProjectComponents/feedback";
import { Feedback } from "../ProjectComponents/FeedbackList";
import { fileRows } from "../ProjectComponents/files";
import { useComponentFiles } from "../ProjectComponents/FilesSection";
import { hasLastYear, LastYearSection, useLastYear } from "../ProjectComponents/LastYearSection";
import { nextStep, type NextStep } from "../ProjectComponents/next-step";
import { COMPONENT_VIEWS, useComponentDesign, type ComponentView } from "../ProjectComponents/useComponentDesign";
import { useFeedback } from "../ProjectComponents/useFeedback";
import { useProjectComponents } from "../ProjectComponents/useProjectComponents";
import { ProjectDatePicker } from "../ProjectManagement/ProjectDatePicker";
import { projectDateLabel, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import type { ProjectMember } from "../ProjectManagement/types";
import { ComponentPlan } from "./ComponentPlan";
import type { Plan } from "./plan";
import { canPlan, componentStages, inProduction, type Schedule, type ScheduleChange, type ScheduledComponent, type Step } from "./schedule";
import { stageName } from "./ScheduleGrid";
import { Slack } from "./Slack";
import { stepChanges } from "./step-changes";

type SaveSchedule = (create: (latest: Schedule) => ScheduleChange | null) => Promise<boolean>;
interface PageProps {
  schedule: Schedule; /** Also the steps that are not shown yet, for how far it has come. */ allSteps: Step[]; plan: Plan; component: ScheduledComponent; members: ProjectMember[]; heading: RefObject<HTMLHeadingElement | null>; /** The car without this component. */ back: string; busy: boolean;
  save: SaveSchedule; /** Something outside the schedule changed what it shows. */ onChanged: () => void;
}
/** The pages that a component is opened from, which the breadcrumb leads back to. */
const isOrigin = (from: unknown): from is string => typeof from === "string" && /^\/(projects\/|production\/(schedule|systems)([/?]|$))/.test(from);
const quietLink = "rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** What everybody in the season sees. The design comes in for those who can open the project. */
function useSharedParts({ component }: PageProps) {
  const feedback = useFeedback(component.id);
  const lastYear = useLastYear(component.id);
  const [lastYearOpen, setLastYearOpen] = useState(!component.readyAt);
  const [stepsOpen, setStepsOpen] = useState(true);
  const titles = useRef(new Map<string, HTMLElement>());
  return { feedback, lastYear, lastYearOpen, setLastYearOpen, stepsOpen, setStepsOpen, titles };
}

/** What is the same on every page of the component: where it is and how far it has come. */
function Header({ schedule, allSteps, plan, component, members, heading, back, save, tabs, controls, status }: PageProps & {
  tabs?: ReactNode; controls?: ReactNode; status?: ReactNode;
}) {
  const { t, language } = useMemberLanguage();
  const state = useLocation().state as { from?: unknown } | null;
  const { id, name, owners, due } = component;
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  // The shell does not know which page a relative address belongs to.
  const from = isOrigin(state?.from) ? state.from : `/production/systems${back}`;
  usePageRecord({ name, href: from, parent: from.startsWith("/projects/") ? project.name : t(from.startsWith("/production/schedule") ? "Schedule" : "Systems") });
  const canEdit = canPlan(schedule, component);
  const planned = inProduction(component, schedule.steps);
  const people = usePeople(schedule, members);
  const stage = componentStages(component, allSteps, plan.steps).find(item => item.status !== "done");
  return <div className="space-y-2">
    {/* The breadcrumb shows the name. */}
    <h2 ref={heading} tabIndex={-1} className="sr-only">{name}</h2>
    <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">{tabs}<div className="ml-auto flex items-center gap-1">{controls}</div></div>
    <div className="flex min-h-8 flex-wrap items-center gap-x-5 gap-y-1 text-sm">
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
  </div>;
}

function usePeople(schedule: Schedule, members: ProjectMember[]) {
  return useMemo(() => {
    // Directory members have a photo. Everybody else is shown by name.
    const known = new Set(members.map(member => member.id));
    return [...members, ...schedule.members.filter(member => !known.has(member.id))];
  }, [members, schedule.members]);
}

/** Shows last year beside the design. */
function LastYearSwitch({ parts, label }: { parts: ReturnType<typeof useSharedParts>; label: string }) {
  const { t } = useMemberLanguage();
  const id = useId();
  if (!hasLastYear(parts.lastYear.data) && !parts.lastYear.failed) return null;
  return <div className="mr-2 flex min-h-8 items-center gap-2 text-sm"><label htmlFor={id} className="cursor-pointer text-muted-foreground">{t(label)}</label><Switch id={id} size="sm" checked={parts.lastYearOpen} onCheckedChange={parts.setLastYearOpen} /></div>;
}

function Steps({ schedule, plan, component, members, heading, busy, save, parts }: PageProps & { parts: ReturnType<typeof useSharedParts> }) {
  const people = usePeople(schedule, members);
  const changes = useMemo(() => stepChanges(save), [save]);
  return inProduction(component, schedule.steps) && <ComponentPlan schedule={schedule} plan={plan} component={component} people={people} busy={busy} changes={changes} titles={parts.titles} heading={heading} open={parts.stepsOpen} onOpen={parts.setStepsOpen} />;
}

/** The one page of a component: what to do next, the design, its steps and what others say about it. Give it a key from the component. */
export function ComponentPage(props: PageProps) {
  const project = props.schedule.projects.find(item => item.id === props.component.projectId);
  return project?.access ? <DesignedPage {...props} /> : <PlannedPage {...props} />;
}

/** For members outside the project, who see the plan and can comment. */
function PlannedPage(props: PageProps) {
  const parts = useSharedParts(props);
  const { component, schedule, members, onChanged } = props;
  const several = component.concepts.length > 1;
  return <div className="space-y-6">
    <Header {...props} controls={<LastYearSwitch parts={parts} label="Last year's approach" />} />
    {parts.lastYearOpen && <div className="max-w-4xl"><LastYearSection record={parts.lastYear} /></div>}
    <Steps {...props} parts={parts} />
    <Feedback feedback={parts.feedback} concepts={several ? component.concepts : []} production="offered" current={several ? component.concepts.find(concept => concept.chosen)?.id ?? null : null} members={usePeople(schedule, members)} onChanged={onChanged} />
  </div>;
}

function DesignedPage(props: PageProps) {
  const { schedule, component: scheduled, members, heading, back, onChanged, save } = props;
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const parts = useSharedParts(props);
  const { feedback, lastYear, lastYearOpen, titles, setLastYearOpen, setStepsOpen } = parts;
  const record = useProjectComponents(scheduled.projectId);
  const files = useComponentFiles(scheduled.id);
  const [params] = useSearchParams();
  const { state } = useLocation();
  // The concepts come first until one is chosen. Choosing one does not move the member to another page.
  const planned = inProduction(scheduled, schedule.steps);
  const [initial] = useState<ComponentView>(() => params.has("step") ? planned ? "production" : "design" : params.has("concept") || isUndecided(scheduled) ? "concepts" : "design");
  const view = COMPONENT_VIEWS.find(item => item === params.get("section")) ?? initial;
  const address = useCallback((section: ComponentView, concept?: string) => {
    const next = new URLSearchParams(params);
    // A task links here with only its step.
    next.delete("step");
    next.set("component", scheduled.id);
    next.set("section", section);
    if (concept) next.set("concept", concept);
    return `?${next}`;
  }, [params, scheduled.id]);
  const show = (section: ComponentView, concept?: string) => {
    // Home leads to the next step once.
    const { next: _, ...rest } = (state ?? {}) as { next?: boolean };
    void navigate(address(section, concept), { replace: true, state: rest });
  };
  const design = useComponentDesign({ componentId: scheduled.id, view, conceptAddress: id => address("concepts", id), record, files, comments: feedback.data?.comments ?? [], heading, onPlanChanged: onChanged, onChosen: () => show("design"), onDeleted: () => void navigate(back, { replace: true }) });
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
  const linked = params.get("step");
  const [jump, setJump] = useState<{ step: NextStep; view: ComponentView } | undefined>(linked ? { step: { kind: "step", id: linked, title: "" }, view: "production" } : undefined);
  const conceptId = design?.conceptId;
  // Runs once the page and the concept it leads to are open.
  useEffect(() => {
    if (!jump || !design || !files.data || jump.view !== view || "conceptId" in jump.step && jump.step.conceptId !== conceptId) return;
    const { step } = jump;
    setJump(undefined);
    const labelled = (label: string) => [...root.current?.querySelectorAll<HTMLElement>("[aria-label]") ?? []].find(node => node.getAttribute("aria-label") === label);
    const inside = (selector: string) => root.current?.querySelector<HTMLElement>(selector);
    const { component } = design;
    const find = (): HTMLElement | null | undefined => {
      switch (step.kind) {
        case "lastYear": return labelled(t("Notes about last year"));
        case "describe": return labelled(t("Description"));
        case "cost": {
          const unpriced = component.concepts.find(concept => concept.id === step.conceptId)?.items.find(item => item.unitOre === null);
          return labelled(unpriced ? t("Price for {name}", { name: unpriced.description }) : t("New item"));
        }
        case "feedback": return inside('[data-part="feedback"]:not([hidden]) [role="checkbox"]');
        case "finish": return inside('[data-next="finish"]');
        case "choose": return inside('[data-next="choose"]');
        case "check": return inside('[data-supply="unchecked"]');
        case "order": return inside('[data-supply="order"]');
        case "delivery": return inside('[data-delivery="missing"] button');
        case "plan": return inside('[data-next="plan"] button');
        case "files": {
          const missing = fileRows(step.conceptId, component.items, files.data!).find(row => !row.complete);
          return missing && labelled(t("Attach file to {name}", { name: t(missing.label) }));
        }
        case "step": return titles.current.get(step.id);
      }
    };
    const found = find();
    found?.focus({ preventScroll: true });
    found?.scrollIntoView({ block: "center" });
  }, [jump, design, view, conceptId, files.data, titles, t]);
  const chosen = (design?.component ?? scheduled).concepts.find(concept => concept.chosen);
  const forDesign = aboutDesign(chosen?.id);
  /** Stays on this page when the step can be done here. */
  function placeOf(step: NextStep): ComponentView {
    if (step.kind === "choose") return "concepts";
    if (step.kind === "step" || step.kind === "plan") return "production";
    if (step.kind === "feedback") {
      const open = feedback.data?.comments.filter(isOpen) ?? [];
      if (open.every(aboutProduction)) return "production";
      return view !== "concepts" && open.some(forDesign) ? "design" : "concepts";
    }
    if ("conceptId" in step) return view === "concepts" && step.conceptId === conceptId || step.conceptId !== chosen?.id ? "concepts" : "design";
    return "design";
  }
  function start(step: NextStep) {
    if (step.kind === "lastYear") setLastYearOpen(true);
    if (step.kind === "step" || step.kind === "plan") setStepsOpen(true);
    const place = placeOf(step);
    show(place, "conceptId" in step ? step.conceptId : undefined);
    setJump({ step, view: place });
  }
  // Home says what to do next, and leads there.
  const [arriving, setArriving] = useState(!!(state as { next?: boolean } | null)?.next);
  const ready = !!design && !!lastYear.data && !!files.data && !!feedback.data;
  const arrive = useRef<() => void>(undefined);
  useEffect(() => { arrive.current = () => { if (next) start(next); }; });
  useEffect(() => {
    if (!arriving || !ready) return;
    setArriving(false);
    arrive.current?.();
  }, [arriving, ready]);
  const concepts = design?.component.concepts ?? [];
  const comparing = lastYearOpen && (hasLastYear(lastYear.data) || lastYear.failed);
  const fileCount = files.data && lastYear.data && files.data.files.length + (lastYear.data.previous?.files.length ?? 0) + Number(!!lastYear.data.link);
  const loading = record.failed ? <Button type="button" size="sm" variant="outline" onClick={() => void record.load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading subsystems")} columns={4} rows={4} />;
  const people = usePeople(schedule, members);

  return <div ref={root}>
    <Tabs value={view} onValueChange={value => show(value as ComponentView)} className="flex-col gap-6">
      <Header {...props} tabs={<TabsList aria-label={t("Subsystem pages")} className="group-data-horizontal/tabs:h-auto max-w-full shrink-0 flex-wrap gap-1 rounded-none bg-transparent p-0">
        {([["concepts", "Concepts", scheduled.concepts.length], ["design", "Design"], ["production", "Production"], ["files", "Files", fileCount]] as const).map(([value, label, count]) => <TabsTrigger key={value} value={value}
          className="h-8 flex-none rounded-full border-border bg-transparent px-3 py-0 text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground">
          {t(label)}{!!count && <span className="text-xs font-normal tabular-nums text-muted-foreground">{count}</span>}
          {value === "concepts" && chosen && <><IconCheck aria-hidden="true" className="size-3.5" /><span className="sr-only">{t("Chosen")}</span></>}</TabsTrigger>)}
      </TabsList>}
        controls={<>{view === "design" && <LastYearSwitch parts={parts} label="Compare with last year" />}{design?.controls(next)}</>} status={design?.component.readyAt && <ComponentStatus component={design.component} />} />
      <TabsContent value={view} className="space-y-6">
        {view === "concepts" ? <div className="max-w-4xl space-y-6">{design ? <>{design.cards}{design.body}</> : loading}</div>
          : view === "design" ? <>
            <div className="@container"><div className={comparing ? "grid gap-x-10 gap-y-6 @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "max-w-4xl"}>
              <div className="min-w-0 space-y-6">{!design ? loading : chosen ? design.body
                : <Link to={address("concepts")} replace state={state} className={`inline-flex min-h-8 items-center text-sm ${quietLink}`}>{t("Choose a concept first")}</Link>}</div>
              {comparing && <LastYearSection record={lastYear} current={chosen && design?.component.items} />}
            </div></div>
          </> : view === "production" ? <Steps {...props} save={saveSteps} parts={parts} /> : <div className="max-w-4xl">{files.data && design ? <AllFiles files={files.data} concepts={concepts} lastYear={lastYear.data} address={concept => concept.chosen ? address("design") : address("concepts", concept.id)} />
            : files.failed ? <Button type="button" size="sm" variant="outline" onClick={() => void files.load()}>{t("Try again")}</Button> : loading}</div>}
        {/* A comment that is being written is kept while another page is open. */}
        <div data-part="feedback" hidden={view !== "concepts" && view !== "design"}><Feedback feedback={feedback} concepts={view === "design" ? [] : concepts} includes={view === "design" ? forDesign : aboutConcepts}
          current={view === "design" ? chosen?.id ?? null : conceptId ?? null} members={people} onChanged={onChanged} /></div>
        <div data-part="feedback" hidden={view !== "production"}><Feedback feedback={feedback} concepts={[]} production="only" includes={aboutProduction} current={null} members={people} onChanged={onChanged} /></div>
      </TabsContent>
    </Tabs>
    {design?.dialog}
  </div>;
}
