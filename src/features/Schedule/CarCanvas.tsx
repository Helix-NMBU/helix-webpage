import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { Link } from "react-router-dom";
import { IconChevronDown, IconFocusCentered, IconMinus, IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { cn } from "@libs/lib/utils";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { taskTypeName } from "../ProjectManagement/TaskFields";
import { STATUS_LABELS, type ProjectMember, type TaskStatus } from "../ProjectManagement/types";
import { CAR, carChain, layoutCar, linePath, NODE, stageId, type CarLayout, type CarNode } from "./car-layout";
import { isFinished, type Plan } from "./plan";
import { canPlan, canReport, componentStages, isUndecided, stageOf, type Schedule, type ScheduledComponent, type StageProgress, type Step } from "./schedule";
import { Day, Slack } from "./Slack";
import { stageName } from "./ScheduleGrid";
import { StatusSelect } from "./StepTable";
import { READABLE_SCALE, useCanvas, type CanvasView } from "./useCanvas";
import "./activity-ripple.css";

const DOTS = 24;
const RIPPLE = 8;
const ripple = { "--ripple-x": 1 + 2 * RIPPLE / NODE.width, "--ripple-y": 1 + 2 * RIPPLE / NODE.height } as CSSProperties;
const glide = "transition-[transform,background-position,background-size] duration-200 ease-out motion-reduce:transition-none";

/** The closest box in the direction of an arrow key. */
function neighbor(nodes: CarNode[], from: CarNode, key: string): CarNode | undefined {
  const across = key === "ArrowLeft" || key === "ArrowRight", sign = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
  let best: CarNode | undefined, least = Infinity;
  for (const node of nodes) {
    const dx = node.x - from.x, dy = node.y - from.y;
    const ahead = (across ? dx : dy) * sign, aside = Math.abs(across ? dy : dx);
    if (ahead <= 0 || ahead + aside * 3 >= least) continue;
    best = node;
    least = ahead + aside * 3;
  }
  return best;
}

interface Activities { components: Map<string, ScheduledComponent>; stages: Map<string, StageProgress & { component: ScheduledComponent }>; steps: Map<string, Step> }

const Network = memo(function Network({ layout, activities, plan, season, seasonEnd, far, open, selected, chain, active, onSelect }: {
  layout: CarLayout; activities: Activities; plan: Plan; season: string; seasonEnd: string | null; /** Zoomed out so far that only names can be read. */ far: boolean; open: ReadonlySet<string>;
  selected: string | null; chain: Set<string> | null; active: string | undefined; onSelect: (id: string) => void;
}) {
  const { t, language } = useMemberLanguage();
  const { components, stages, steps } = activities;
  // The activities that decide when the car is finished.
  const least = plan.slack.size ? Math.min(...plan.slack.values()) : null;
  const slackOf = (id: string) => components.has(id) ? plan.slack.get(id) ?? null : stages.has(id) ? stages.get(id)!.dates?.slack ?? null : plan.steps.get(id)?.slack ?? null;
  const tight = (id: string) => least !== null && slackOf(id) === least;
  const nameOf = (id: string) => components.get(id)?.name ?? (stages.has(id) ? stageName(stages.get(id)!.stage, language) : undefined) ?? steps.get(id)?.title ?? "";
  const counted = [...steps.values()].filter(step => step.status !== "cancelled");
  const done = counted.filter(step => step.status === "done").length;
  const links = layout.links.map(link => {
    const inChain = !!chain?.has(link.from) && (link.to === null || chain.has(link.to));
    return { ...link, strong: chain ? inChain : tight(link.from) && (link.to === null || tight(link.to)), dimmed: !!chain && !inChain };
  }).sort((a, b) => Number(a.strong) - Number(b.strong));
  return <>
    {layout.systems.map(({ name, count, x, y, width, height }) => <div key={name} className="absolute rounded-xl border bg-foreground/[0.02]" style={{ left: x, top: y, width, height }}>
      <h3 className={cn("flex h-11 items-center gap-2 px-5 whitespace-nowrap", far ? "text-[1.375rem] font-medium" : "text-sm font-medium")}>{name}<span className="font-normal tabular-nums text-muted-foreground">{count}</span></h3>
    </div>)}
    {layout.frames.map(({ stageId: id, x, y, width, height }) => <div key={id} className="absolute rounded-xl border bg-foreground/[0.03]" style={{ left: x, top: y, width, height }} />)}
    <svg aria-hidden="true" width={layout.width} height={layout.height} fill="none" className="pointer-events-none absolute inset-0 overflow-visible">
      {links.map(({ from, to, points, strong, dimmed }) => {
        const [x, y] = points[points.length - 1];
        return <g key={`${from}-${to ?? "car"}`} strokeWidth={far ? 2.5 : 1.5} className={strong ? "stroke-foreground/70" : dimmed ? "stroke-foreground/10" : "stroke-foreground/20"}>
          {/* Steps are missing between a design and the car until the component is planned. */}
          <path d={linePath(points)} strokeDasharray={to === null && !stages.get(from)?.component.due ? "4 5" : undefined} />
          <path d={`m${x - 6} ${y - 4} 5 4-5 4`} strokeLinecap="round" strokeLinejoin="round" />
        </g>;
      })}
    </svg>
    {layout.nodes.map(node => {
      const component = components.get(node.id), stage = stages.get(node.id), step = steps.get(node.id);
      const status = stage?.status ?? step?.status, opens = !!stage?.steps.length, isOpen = opens && open.has(node.id);
      const slack = slackOf(node.id), dates = stage ? stage.dates : step && !isFinished(step.status) ? plan.steps.get(step.id) : undefined;
      const dimmed = !!chain && !chain.has(node.id), running = !dimmed && !isOpen && status === "in_progress";
      const before = step ? step.waitsFor.map(nameOf).filter(Boolean).join(", ") : "";
      const concepts = stage?.stage === "design" && stage.component.concepts.length > 1 ? stage.component.concepts : undefined;
      const concept = concepts && (concepts.find(item => item.chosen)?.name ?? t("{count} concepts", { count: concepts.length }));
      return <button key={node.id} type="button" data-activity={node.id} title={nameOf(node.id)} tabIndex={node.id === active ? 0 : -1} aria-pressed={node.id === selected} aria-expanded={opens ? isOpen : undefined}
        aria-label={stage && [stage.component.name, nameOf(node.id), t(STATUS_LABELS[stage.status]), concept, stage.total > 1 && `${stage.done}/${stage.total}`].filter(Boolean).join(", ") || undefined}
        aria-description={before ? `${t("Waits for")}: ${before}` : undefined} onClick={() => onSelect(node.id)}
        style={{ ...running && ripple, left: node.x, top: node.y, width: NODE.width, height: NODE.height }}
        className={cn("absolute flex flex-col justify-center gap-0.5 rounded-lg border px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring [&>span]:transition-opacity motion-reduce:[&>span]:transition-none",
          component ? "bg-muted hover:border-foreground/40" : "bg-card hover:bg-muted", !dimmed && tight(node.id) && "border-foreground/40",
          running && "activity-ripple border-[#E8C141] [--ripple:#E8C141]", !dimmed && slack !== null && slack < 0 && "border-destructive/60 [--ripple:var(--destructive)]", node.id === selected && "border-primary ring-1 ring-primary dark:border-ring dark:ring-ring", dimmed && "[&>span]:opacity-35")}>
        <span className="flex w-full items-center gap-1.5">
          {status && <><TaskStatusIcon status={status} /><span className="sr-only">{t(STATUS_LABELS[status])}</span></>}
          <span className={cn("min-w-0", far ? "line-clamp-2 text-base leading-tight" : "truncate text-sm", component ? "font-semibold" : "font-medium")}>{nameOf(node.id)}</span>
          {stage && !far && <span className="ml-auto flex items-center gap-1 text-xs tabular-nums text-muted-foreground">{stage.total > 1 && status !== "done" && `${stage.done}/${stage.total}`}
            {opens && <IconChevronDown aria-hidden="true" className={cn("size-4 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} />}</span>}
        </span>
        {!far && <span className="flex w-full justify-between gap-2 text-xs tabular-nums text-muted-foreground">
          {component ? component.due ? <><Day date={component.due} />{slack !== null && <Slack days={slack} />}</> : <span className="truncate">{t("Not planned yet")}</span>
            : <><span className="truncate whitespace-nowrap">{concept ?? (dates ? <><Day date={dates.start} />{dates.finish !== dates.start && <> – <Day date={dates.finish} /></>}</>
              : t(stage?.readyForProduction ? "Ready for production" : STATUS_LABELS[status!]))}</span>{dates && slack !== null && <Slack days={slack} />}</>}
        </span>}
      </button>;
    })}
    <section aria-label={t("{season} car", { season })} className="absolute flex flex-col justify-center gap-2 rounded-xl border border-foreground/70 bg-card px-4" style={{ left: layout.car.x, top: layout.car.y, width: CAR.width, height: CAR.height }}>
      <div className="flex items-baseline justify-between gap-2"><h3 className={cn("font-semibold whitespace-nowrap", far ? "text-[1.625rem]" : "text-lg")}>{t("{season} car", { season })}</h3>
        {seasonEnd && !far && <span className="text-xs text-muted-foreground"><Day date={seasonEnd} /></span>}</div>
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-foreground/10"><div className="h-full rounded-full bg-success" style={{ width: `${counted.length ? done / counted.length * 100 : 0}%` }} /></div>
      <p className={cn("flex justify-between gap-2 tabular-nums text-muted-foreground", far ? "text-[1.25rem]" : "text-xs")}><span className="whitespace-nowrap">{t("{done} of {total} steps", { done, total: counted.length })}</span>{least !== null && !far && <Slack days={least} />}</p>
    </section>
  </>;
});

function Details({ schedule, plan, component, stage, step, members, address, busy, onSelect, onStatus, onPlan, onClose }: {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; stage: StageProgress | undefined; step: Step | undefined; members: ProjectMember[]; address: (componentId: string) => string; busy: boolean;
  onSelect: (step: Step) => void; onStatus: (step: Step, status: TaskStatus) => void; onPlan: (componentId: string) => void; onClose: () => void;
}) {
  const { t, language } = useMemberLanguage();
  const dates = step && plan.steps.get(step.id);
  const name = step?.title ?? (stage ? stageName(stage.stage, language) : component.name);
  const isDesign = (step ? stageOf(step) : stage?.stage) === "design";
  const chosen = component.concepts.length > 1 ? component.concepts.find(concept => concept.chosen) : undefined;
  const choice = isUndecided(component) && component.choiceStepId ? plan.steps.get(component.choiceStepId) : undefined;
  const people = step ? step.assigneeIds : component.owners.map(owner => owner.memberId ?? owner.name);
  const known = [...members, ...schedule.members, ...component.owners.map(owner => ({ id: owner.memberId ?? owner.name, name: owner.name }))];
  const project = schedule.projects.find(item => item.id === component.projectId);
  const open = dates && dates.slack !== null;
  const late = step && plan.machines.flatMap(queue => queue.jobs).find(job => job.stepId === step.id)?.late;
  const row = (label: string, value: React.ReactNode) => <><dt className="text-muted-foreground">{t(label)}</dt><dd className="min-w-0 tabular-nums">{value}</dd></>;
  return <section aria-label={name} className="absolute top-3 right-3 max-h-[calc(100%-1.5rem)] w-72 max-w-[calc(100%-1.5rem)] space-y-3 overflow-y-auto rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-sm"
    onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); onClose(); } }}>
    <div className="flex items-start gap-1">
      {step && <StatusSelect step={step} canChange={canReport(schedule, step)} onChange={status => onStatus(step, status)} />}
      <div className="min-w-0 flex-1 pt-1"><h3 className="font-medium break-words">{name}</h3><p className="text-xs break-words text-muted-foreground">{step || stage ? component.name : project?.name}</p></div>
      <MemberIconButton icon={IconX} label="Close" onClick={onClose} />
    </div>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5">
      {stage && <>
        {isDesign && chosen && row("Concept", <span className="break-words">{chosen.name}</span>)}
        {isDesign && choice && row("Choose by", <Day date={choice.latest} late={choice.slack !== null && choice.slack < 0} />)}
        {stage.dates && <>{row("Start", <Day date={stage.dates.start} />)}{row("Finish by", <Day date={stage.dates.latest} />)}{row("Slack", <Slack days={stage.dates.slack} />)}</>}
      </>}
      {step && row("Task type", taskTypeName(step.type, language))}
      {step && row("Days", step.days)}
      {open && row("Start", <Day date={dates.start} />)}
      {step ? open && row("Finish by", <Day date={dates.latest} />) : !stage && component.due && row("Finish by", <Day date={component.due} />)}
      {step ? open && row("Slack", <Slack days={dates.slack} />) : !stage && component.due && row("Slack", <Slack days={plan.slack.get(component.id)} />)}
      {step?.machine && row("Machine", <span className="break-words">{step.machine}{!!late && <span className="text-destructive"> · {t(late === 1 ? "1 day late" : "{count} days late", { count: late })}</span>}</span>)}
      {!stage && people.length > 0 && row("People", <AssigneeAvatars assigneeIds={people} members={known} />)}
    </dl>
    {stage && stage.steps.length > 0 && <ul aria-label={t("Steps")}>{[...stage.steps].sort((a, b) => (plan.steps.get(a.id)?.latest ?? "").localeCompare(plan.steps.get(b.id)?.latest ?? "")).map(item => <li key={item.id} className="flex items-center gap-1">
      <StatusSelect step={item} canChange={canReport(schedule, item)} onChange={status => onStatus(item, status)} />
      <button type="button" onClick={() => onSelect(item)} className={cn("min-w-0 flex-1 truncate rounded px-1 py-1 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", item.status === "cancelled" && "text-muted-foreground")}>{item.title}</button>
    </li>)}</ul>}
    <div className="flex flex-wrap gap-2">
      {isDesign && project?.access && <Button asChild size="sm" variant="outline"><Link to={`/projects/${project.id}?tab=design&component=${component.id}`}>{t("Open design")}</Link></Button>}
      <Button asChild size="sm" variant="outline"><Link to={address(component.id)}>{t("Open component")}</Link></Button>
      {!step && !component.due && canPlan(schedule, component) && <Button type="button" size="sm" disabled={busy} onClick={() => onPlan(component.id)}>{t("Create plan")}</Button>}
    </div>
  </section>;
}

/** What the canvas remembers while a component is open. */
export interface CanvasMemory { view: RefObject<CanvasView | null>; selected: string | null; onSelect: (id: string | null) => void; /** Stages that show their steps. */ open: ReadonlySet<string>; onOpen: (open: ReadonlySet<string>) => void }

/** Every component on its way through the stages to the finished car. A stage opens to show its steps. */
export function CarCanvas({ schedule, plan, members, memory, address, busy, onStatus, onPlan }: {
  schedule: Schedule; plan: Plan; members: ProjectMember[]; memory: CanvasMemory; address: (componentId: string) => string; busy: boolean;
  onStatus: (step: Step, status: TaskStatus) => void; onPlan: (componentId: string) => void;
}) {
  const { t } = useMemberLanguage();
  const surface = useRef<HTMLDivElement>(null);
  const { onSelect, open, onOpen } = memory;
  const layout = useMemo(() => layoutCar(schedule, open), [schedule, open]);
  const activities = useMemo<Activities>(() => ({
    components: new Map(schedule.components.map(item => [item.id, item])), steps: new Map(schedule.steps.map(item => [item.id, item])),
    stages: new Map(schedule.components.flatMap(component => componentStages(component, schedule.steps, plan.steps).map(stage => [stageId(component.id, stage.stage), { ...stage, component }]))),
  }), [schedule, plan]);
  const { view, gliding, dragging, handlers, zoom, fit, reveal } = useCanvas(surface, layout, memory.view);
  // Somebody else can remove an activity while it is selected.
  const selected = memory.selected && (activities.components.has(memory.selected) || activities.stages.has(memory.selected) || activities.steps.has(memory.selected)) ? memory.selected : null;
  const chain = useMemo(() => selected ? carChain(selected, schedule) : null, [selected, schedule]);
  const [focused, setFocused] = useState(selected);
  const active = layout.nodes.find(node => node.id === focused)?.id ?? layout.nodes[0]?.id;
  const [opened, setOpened] = useState<string | null>(null);
  const choose = useCallback((id: string) => {
    setFocused(id);
    onSelect(id);
    if (!activities.stages.get(id)?.steps.length) return;
    // The first click selects a stage and shows its steps. Another one hides them.
    const next = new Set(open);
    if (selected === id && open.has(id)) next.delete(id); else { next.add(id); if (!open.has(id)) setOpened(id); }
    onOpen(next);
  }, [activities, onSelect, onOpen, open, selected]);
  const showStep = (step: Step) => { onOpen(new Set([...open, stageId(step.componentId, stageOf(step))])); setFocused(step.id); onSelect(step.id); };
  useEffect(() => {
    const frame = layout.frames.find(item => item.stageId === opened);
    if (!frame) return;
    setOpened(null);
    reveal(frame);
  }, [layout, opened, reveal]);
  const focus = (id: string) => surface.current?.querySelector<HTMLElement>(`[data-activity="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  const close = () => { if (selected) { focus(selected); onSelect(null); } };

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.startsWith("Arrow")) {
      const from = layout.nodes.find(node => node.id === active);
      const next = from && neighbor(layout.nodes, from, event.key);
      event.preventDefault();
      if (next) { setFocused(next.id); focus(next.id); }
    } else if (event.key === "Escape") { if (selected) { event.preventDefault(); onSelect(null); } }
    else if (event.key === "+" || event.key === "=") zoom(1.25);
    else if (event.key === "-") zoom(0.8);
    else if (event.key === "0") fit();
  }

  const step = selected ? activities.steps.get(selected) : undefined;
  const stage = selected ? activities.stages.get(selected) : undefined;
  const component = stage?.component ?? (selected ? activities.components.get(step?.componentId ?? selected) : undefined);
  const dots = DOTS * view.scale * (view.scale < 0.5 ? 2 : 1);
  return <div className="relative min-h-96 flex-1 overflow-clip rounded-lg border">
    <div ref={surface} role="group" aria-label={t("Activity network")} onKeyDown={onKeyDown} {...handlers} onClick={event => { if (!(event.target as Element).closest("[data-activity]")) onSelect(null); }}
      onFocus={event => {
        const node = layout.nodes.find(item => item.id === event.target.getAttribute("data-activity"));
        if (!node) return;
        setFocused(node.id);
        if (event.target.matches(":focus-visible")) reveal({ ...node, ...NODE });
      }}
      className={cn("absolute inset-0 touch-none overflow-clip select-none", dragging ? "cursor-grabbing [&_button]:cursor-grabbing" : "cursor-grab", gliding && glide)}
      style={{ backgroundImage: "radial-gradient(circle, color-mix(in oklab, var(--foreground) 16%, transparent) 1px, transparent 1px)", backgroundSize: `${dots}px ${dots}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
      <div className={cn("absolute top-0 left-0 origin-top-left", gliding && glide)} style={{ width: layout.width, height: layout.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
        <Network layout={layout} activities={activities} plan={plan} season={schedule.season} seasonEnd={schedule.seasonEnd} far={view.scale < READABLE_SCALE} open={open} selected={selected} chain={chain} active={active} onSelect={choose} />
      </div>
    </div>
    {component && <Details key={selected} schedule={schedule} plan={plan} component={component} stage={stage} step={step} members={members} address={address} busy={busy} onSelect={showStep} onStatus={onStatus} onPlan={onPlan} onClose={close} />}
    <div role="group" aria-label={t("Zoom")} className="absolute bottom-3 left-3 flex rounded-lg border bg-background p-0.5">
      <MemberIconButton icon={IconMinus} label="Zoom out" onClick={() => zoom(0.8)} />
      <MemberIconButton icon={IconPlus} label="Zoom in" onClick={() => zoom(1.25)} />
      <MemberIconButton icon={IconFocusCentered} label="Show the whole car" onClick={fit} />
    </div>
  </div>;
}
