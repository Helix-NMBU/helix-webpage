import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { Link, useLocation } from "react-router-dom";
import { IconChevronDown, IconFocusCentered, IconMinus, IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { cn } from "@libs/lib/utils";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ChosenMark } from "../ProjectComponents/Concepts";
import { OwnerPictures } from "../ProjectComponents/ComponentStatus";
import { FeedbackCount } from "../ProjectComponents/FeedbackCount";
import { STATUS_LABELS, type ProjectMember } from "../ProjectManagement/types";
import { CAR, cardHeight, carChain, layoutCar, linePath, NODE, stageId, type CarLayout, type CarNode } from "./car-layout";
import type { Plan } from "./plan";
import { canPlan, componentStages, type Schedule, type ScheduledComponent, type StageProgress, type Step } from "./schedule";
import { PHASE_COLORS, PhaseIcon, phaseIcon } from "./PhaseIcon";
import { Day, Slack } from "./Slack";
import { stageName } from "./ScheduleGrid";
import { StageSteps } from "./StageSteps";
import type { StepChanges } from "./step-changes";
import { EDITING_SCALE, READABLE_SCALE, useCanvas, type CanvasView } from "./useCanvas";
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

interface Activities { components: Map<string, ScheduledComponent>; stages: Map<string, StageProgress & { component: ScheduledComponent }> }
/** What the open cards need to edit their steps. */
interface Editing { schedule: Schedule; /** Also the steps that are not shown yet, for how far the car is. */ all: Step[]; members: ProjectMember[]; address: (componentId: string) => string; busy: boolean; changes: StepChanges }

const Network = memo(function Network({ layout, activities, plan, editing, far, open, selected, chain, active, onSelect, onFocus }: {
  layout: CarLayout; activities: Activities; plan: Plan; editing: Editing; /** Zoomed out so far that only names can be read. */ far: boolean; open: ReadonlyMap<string, number>;
  selected: string | null; chain: Set<string> | null; active: string | undefined; onSelect: (id: string) => void; onFocus: (id: string) => void;
}) {
  const { t, language } = useMemberLanguage();
  const { components, stages } = activities;
  const { season, seasonEnd } = editing.schedule;
  // The activities that decide when the car is finished.
  const least = plan.slack.size ? Math.min(...plan.slack.values()) : null;
  const slackOf = (id: string) => components.has(id) ? plan.slack.get(id) ?? null : stages.get(id)?.dates?.slack ?? null;
  const tight = (id: string) => least !== null && slackOf(id) === least;
  const nameOf = (id: string) => components.get(id)?.name ?? (stages.has(id) ? stageName(stages.get(id)!.stage, language) : "");
  const counted = editing.all.filter(step => step.status !== "cancelled");
  const done = counted.filter(step => step.status === "done").length;
  const links = layout.links.map(link => {
    const inChain = !!chain?.has(link.from) && (link.to === null || chain.has(link.to));
    return { ...link, strong: chain ? inChain : tight(link.from) && (link.to === null || tight(link.to)), dimmed: !!chain && !inChain };
  }).sort((a, b) => Number(a.strong) - Number(b.strong));
  return <>
    {layout.systems.map(({ name, count, x, y, width, height }) => <div key={name} className="absolute rounded-xl border bg-foreground/[0.02]" style={{ left: x, top: y, width, height }}>
      <h3 className={cn("flex h-11 items-center gap-2 px-5 whitespace-nowrap", far ? "text-[1.375rem] font-medium" : "text-sm font-medium")}>{name}<span className="font-normal tabular-nums text-muted-foreground">{count}</span></h3>
    </div>)}
    <svg aria-hidden="true" width={layout.width} height={layout.height} fill="none" className="pointer-events-none absolute inset-0 overflow-visible">
      {links.map(({ from, to, points, strong, dimmed }) => {
        const [x, y] = points[points.length - 1];
        return <g key={`${from}-${to ?? "car"}`} strokeWidth={far ? 2.5 : 1.5} className={strong ? "stroke-foreground/70" : dimmed ? "stroke-foreground/10" : "stroke-foreground/20"}>
          {/* Steps are missing on the way to the car until production is planned. */}
          <path d={linePath(points)} strokeDasharray={to === null && (stages.get(from)?.stage !== "assembly" || !stages.get(from)?.component.due) ? "4 5" : undefined} />
          <path d={`m${x - 6} ${y - 4} 5 4-5 4`} strokeLinecap="round" strokeLinejoin="round" />
        </g>;
      })}
    </svg>
    {layout.nodes.map(node => {
      const component = components.get(node.id), stage = stages.get(node.id);
      const status = stage?.status, opens = !!stage?.steps.length, isOpen = open.has(node.id), suggested = !!stage?.suggested;
      const slack = slackOf(node.id), dates = stage?.dates;
      const dimmed = !!chain && !chain.has(node.id), running = !dimmed && !isOpen && status === "in_progress";
      const concepts = stage?.stage === "concept" ? stage.component.concepts : undefined;
      const chosen = concepts?.find(item => item.chosen);
      const concept = concepts && (chosen?.name ?? t("{count} concepts", { count: concepts.length }));
      const late = !dimmed && slack !== null && slack < 0, waiting = suggested || status === "todo" || status === "backlog";
      const state = suggested ? t("Suggested") : status && t(STATUS_LABELS[status]);
      return <div key={node.id} data-card style={{ ...running && { ...ripple, "--ripple": late ? "var(--destructive)" : PHASE_COLORS[stage!.stage] }, left: node.x, top: node.y, width: node.width, height: node.height }}
        className={cn("absolute rounded-lg border", component ? "bg-muted hover:border-foreground/40" : "bg-card", !dimmed && tight(node.id) && "border-foreground/40",
          running && "activity-ripple border-(color:--ripple)", late && "border-destructive/60",
          suggested && "border-dashed", node.id === selected && "border-primary ring-1 ring-primary dark:border-ring dark:ring-ring")}>
        <button type="button" data-activity={node.id} title={nameOf(node.id)} tabIndex={node.id === active ? 0 : -1} aria-pressed={component ? node.id === selected : undefined} aria-expanded={opens ? isOpen : undefined}
          aria-label={stage && [stage.component.name, nameOf(node.id), state, concept, stage.total > 1 && `${stage.done}/${stage.total}`].filter(Boolean).join(", ") || undefined}
          onClick={() => onSelect(node.id)} style={{ height: NODE.height - 2 }}
          className={cn("flex w-full flex-col justify-center gap-0.5 rounded-[7px] px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring [&>span]:transition-opacity motion-reduce:[&>span]:transition-none",
            stage && "hover:bg-muted", isOpen && "rounded-b-none", dimmed && "[&>span]:opacity-35")}>
          <span className="flex w-full items-center gap-1.5">
            {stage && <><PhaseIcon phase={phaseIcon(stage)} className={cn(waiting && "opacity-50")} /><span className="sr-only">{state}</span></>}
            <span className={cn("min-w-0", far ? "line-clamp-2 text-base leading-tight" : "truncate text-sm", component ? "font-semibold" : "font-medium", waiting && "text-muted-foreground")}>{nameOf(node.id)}</span>
            {component && !far && <FeedbackCount count={component.openFeedback} className="ml-auto" />}
            {stage && !far && <span className="ml-auto flex items-center gap-1 text-xs tabular-nums text-muted-foreground">{suggested ? t("Suggested") : stage.total > 1 && status !== "done" && `${stage.done}/${stage.total}`}
              {opens && <IconChevronDown aria-hidden="true" className={cn("size-4 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} />}</span>}
          </span>
          {!far && <span className="flex w-full justify-between gap-2 text-xs tabular-nums text-muted-foreground">
            {component ? component.due ? <><Day date={component.due} />{slack !== null && <Slack days={slack} />}</> : <span className="truncate">{t("Not planned yet")}</span>
              : <>{chosen && <ChosenMark />}<span className="mr-auto truncate whitespace-nowrap">{concept ?? (dates ? <><Day date={dates.start} />{dates.finish !== dates.start && <> – <Day date={dates.finish} /></>}</>
                : t(stage?.readyForProduction ? "Ready for production" : STATUS_LABELS[status!]))}</span>{dates && slack !== null && <Slack days={slack} />}</>}
          </span>}
        </button>
        {isOpen && stage && <StageSteps schedule={editing.schedule} plan={plan} component={stage.component} progress={stage} members={editing.members} address={editing.address(stage.component.id)} busy={editing.busy} changes={editing.changes} onConfirmed={() => onFocus(node.id)} />}
      </div>;
    })}
    <section aria-label={t("{season} car", { season })} className="absolute flex flex-col justify-center gap-2 rounded-xl border border-foreground/70 bg-card px-4" style={{ left: layout.car.x, top: layout.car.y, width: CAR.width, height: CAR.height }}>
      <div className="flex items-baseline justify-between gap-2"><h3 className={cn("font-semibold whitespace-nowrap", far ? "text-[1.625rem]" : "text-lg")}>{t("{season} car", { season })}</h3>
        {seasonEnd && !far && <span className="text-xs text-muted-foreground"><Day date={seasonEnd} /></span>}</div>
      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-foreground/10"><div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${counted.length ? done / counted.length * 100 : 0}%` }} /></div>
      <p className={cn("flex justify-between gap-2 tabular-nums text-muted-foreground", far ? "text-[1.25rem]" : "text-xs")}><span className="whitespace-nowrap">{t("{done} of {total} steps", { done, total: counted.length })}</span>{least !== null && !far && <Slack days={least} />}</p>
    </section>
  </>;
});

function Details({ schedule, plan, component, members, address, busy, onPlan, onClose }: {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; members: ProjectMember[]; address: string; busy: boolean; onPlan: () => void; onClose: () => void;
}) {
  const { t } = useMemberLanguage();
  const { pathname, search } = useLocation();
  const { id, name, due, owners, concepts } = component;
  const project = schedule.projects.find(item => item.id === component.projectId);
  const row = (label: string, value: React.ReactNode) => <><dt className="text-muted-foreground">{t(label)}</dt><dd className="min-w-0 tabular-nums">{value}</dd></>;
  return <section aria-label={name} className="absolute top-3 right-3 max-h-[calc(100%-1.5rem)] w-72 max-w-[calc(100%-1.5rem)] space-y-3 overflow-y-auto rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-sm"
    onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); onClose(); } }}>
    <div className="flex items-start gap-1">
      <div className="min-w-0 flex-1 pt-1"><h3 className="font-medium break-words">{name}</h3><p className="text-xs break-words text-muted-foreground">{project?.name}</p></div>
      <MemberIconButton icon={IconX} label="Close" onClick={onClose} />
    </div>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5">
      {due && <>{row("Finish by", <Day date={due} />)}{row("Slack", <Slack days={plan.slack.get(id)} />)}</>}
      {owners.length > 0 && row("People", <OwnerPictures owners={owners} members={members} />)}
    </dl>
    {concepts.length > 1 && <div className="space-y-1"><h4 className="text-muted-foreground">{t("Concepts")}</h4>
      <ul aria-label={t("Concepts")} className="space-y-1">{concepts.map(concept => <li key={concept.id} className={cn("flex items-start gap-1.5", concepts.some(item => item.chosen) && !concept.chosen && "text-muted-foreground")}>
        {concept.chosen ? <ChosenMark className="mt-0.5" /> : <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded-full border" />}<span className="min-w-0 break-words">{concept.name}</span></li>)}</ul></div>}
    <div className="flex flex-wrap gap-2">
      <Button asChild size="sm" variant="outline"><Link to={address} state={{ from: pathname + search }}>{t("Open subsystem")}</Link></Button>
      {!due && canPlan(schedule, component) && <Button type="button" size="sm" disabled={busy} onClick={onPlan}>{t("Suggest plan")}</Button>}
    </div>
  </section>;
}

/** What the canvas remembers while a component is open. */
export interface CanvasMemory { view: RefObject<CanvasView | null>; selected: string | null; onSelect: (id: string | null) => void; /** Stages that show their steps. */ open: ReadonlySet<string>; onOpen: (open: ReadonlySet<string>) => void }

/** Every component on its way through the stages to the finished car. A stage opens in place to show and edit its steps. */
export function CarCanvas({ schedule, all, plan, members: directory, memory, address, busy, changes }: {
  schedule: Schedule; all: Step[]; plan: Plan; members: ProjectMember[]; memory: CanvasMemory; address: (componentId: string) => string; busy: boolean; changes: StepChanges;
}) {
  const { t } = useMemberLanguage();
  const surface = useRef<HTMLDivElement>(null);
  const { onSelect, open: opened, onOpen } = memory;
  const activities = useMemo<Activities>(() => ({
    components: new Map(schedule.components.map(item => [item.id, item])),
    stages: new Map(schedule.components.flatMap(component => componentStages(component, schedule.steps, plan.steps).map(stage => [stageId(component.id, stage.stage), { ...stage, component }]))),
  }), [schedule, plan]);
  /** The height of each open card. */
  const open = useMemo(() => new Map([...opened].flatMap(id => {
    const stage = activities.stages.get(id);
    return stage?.steps.length ? [[id, cardHeight(stage.steps.length + Number(stage.stage !== "concept" && canPlan(schedule, stage.component)))]] : [];
  })), [activities, opened, schedule]);
  const layout = useMemo(() => layoutCar(schedule, open), [schedule, open]);
  const members = useMemo(() => {
    // Directory members have a photo. Everybody else is shown by name.
    const known = new Set(directory.map(member => member.id));
    return [...directory, ...schedule.members.filter(member => !known.has(member.id))];
  }, [directory, schedule.members]);
  const { view, gliding, dragging, handlers, zoom, fit, reveal } = useCanvas(surface, layout, memory.view);
  // Somebody else can remove an activity while it is selected.
  const selected = memory.selected && (activities.components.has(memory.selected) || activities.stages.has(memory.selected)) ? memory.selected : null;
  const chain = useMemo(() => selected ? carChain(selected, schedule) : null, [selected, schedule]);
  const [focused, setFocused] = useState(selected);
  const active = layout.nodes.find(node => node.id === focused)?.id ?? layout.nodes[0]?.id;
  const [shown, setShown] = useState<string | null>(null);
  const choose = useCallback((id: string) => {
    setFocused(id);
    if (!activities.stages.get(id)?.steps.length) { onSelect(id); return; }
    const next = new Set(opened), closes = next.delete(id);
    if (!closes) { next.add(id); setShown(id); }
    onSelect(closes ? null : id);
    onOpen(next);
  }, [activities, onSelect, onOpen, opened]);
  useEffect(() => {
    const node = shown && open.has(shown) && layout.nodes.find(item => item.id === shown);
    if (!node) return;
    setShown(null);
    reveal(node, EDITING_SCALE);
  }, [layout, open, shown, reveal]);
  const focus = useCallback((id: string) => surface.current?.querySelector<HTMLElement>(`[data-activity="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }), []);
  const close = () => { if (selected) { focus(selected); onSelect(null); } };

  function onKeyDown(event: KeyboardEvent) {
    // Fields and menus in an open card use the same keys.
    if (!(event.target as Element).hasAttribute("data-activity") || event.altKey || event.ctrlKey || event.metaKey) return;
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

  const component = selected ? activities.components.get(selected) : undefined;
  const editing = useMemo<Editing>(() => ({ schedule, all, members, address, busy, changes }), [schedule, all, members, address, busy, changes]);
  const dots = DOTS * view.scale * (view.scale < 0.5 ? 2 : 1);
  return <div className="relative min-h-96 flex-1 overflow-clip rounded-lg border">
    <div ref={surface} role="group" aria-label={t("Activity network")} onKeyDown={onKeyDown} {...handlers} onClick={event => { const target = event.target as Element; if (event.currentTarget.contains(target) && !target.closest("[data-card]")) onSelect(null); }}
      onFocus={event => {
        const id = event.target.closest("[data-card]")?.querySelector("[data-activity]")?.getAttribute("data-activity");
        const node = layout.nodes.find(item => item.id === id);
        if (!node) return;
        setFocused(node.id);
        if (event.target.matches(":focus-visible")) reveal(node);
      }}
      className={cn("absolute inset-0 touch-none overflow-clip select-none", dragging ? "cursor-grabbing [&_button]:cursor-grabbing" : "cursor-grab", gliding && glide)}
      style={{ backgroundImage: "radial-gradient(circle, color-mix(in oklab, var(--foreground) 16%, transparent) 1px, transparent 1px)", backgroundSize: `${dots}px ${dots}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
      <div className={cn("absolute top-0 left-0 origin-top-left", gliding && glide)} style={{ width: layout.width, height: layout.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
        <Network layout={layout} activities={activities} plan={plan} editing={editing} far={view.scale < READABLE_SCALE} open={open} selected={selected} chain={chain} active={active} onSelect={choose} onFocus={focus} />
      </div>
    </div>
    {component && <Details key={selected} schedule={schedule} plan={plan} component={component} members={members} address={address(component.id)} busy={busy} onPlan={() => void changes.plan(component.id)} onClose={close} />}
    <div role="group" aria-label={t("Zoom")} className="absolute bottom-3 left-3 flex rounded-lg border bg-background p-0.5">
      <MemberIconButton icon={IconMinus} label="Zoom out" onClick={() => zoom(0.8)} />
      <MemberIconButton icon={IconPlus} label="Zoom in" onClick={() => zoom(1.25)} />
      <MemberIconButton icon={IconFocusCentered} label="Show the whole car" onClick={fit} />
    </div>
  </div>;
}
