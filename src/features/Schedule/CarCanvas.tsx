import { memo, useCallback, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { Link } from "react-router-dom";
import { IconFocusCentered, IconMinus, IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { cn } from "@libs/lib/utils";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { taskTypeName } from "../ProjectManagement/TaskFields";
import { STATUS_LABELS, type ProjectMember, type TaskStatus } from "../ProjectManagement/types";
import { CAR, carNetwork, chainOf, layoutCar, linePath, NODE, type CarLayout, type CarNode } from "./car-layout";
import { isFinished, type Plan } from "./plan";
import { canPlan, canReport, type Schedule, type ScheduledComponent, type Step } from "./schedule";
import { Day, Slack } from "./Slack";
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

interface Activities { components: Map<string, ScheduledComponent>; steps: Map<string, Step>; network: Map<string, string[]> }

const Network = memo(function Network({ layout, activities, plan, season, seasonEnd, far, selected, chain, active, onSelect }: {
  layout: CarLayout; activities: Activities; plan: Plan; season: string; seasonEnd: string | null; /** Zoomed out so far that only names can be read. */ far: boolean;
  selected: string | null; chain: Set<string> | null; active: string | undefined; onSelect: (id: string) => void;
}) {
  const { t } = useMemberLanguage();
  const { components, steps, network } = activities;
  // The activities that decide when the car is finished.
  const least = plan.slack.size ? Math.min(...plan.slack.values()) : null;
  const slackOf = (id: string) => components.has(id) ? plan.slack.get(id) ?? null : plan.steps.get(id)?.slack ?? null;
  const tight = (id: string) => least !== null && slackOf(id) === least;
  const nameOf = (id: string) => components.get(id)?.name ?? steps.get(id)?.title ?? "";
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
    <svg aria-hidden="true" width={layout.width} height={layout.height} fill="none" className="pointer-events-none absolute inset-0 overflow-visible">
      {links.map(({ from, to, points, strong, dimmed }) => {
        const [x, y] = points[points.length - 1];
        return <g key={`${from}-${to ?? "car"}`} strokeWidth={far ? 2.5 : 1.5} className={strong ? "stroke-foreground/70" : dimmed ? "stroke-foreground/10" : "stroke-foreground/20"}>
          {/* Steps are missing between a design and the car until the component is planned. */}
          <path d={linePath(points)} strokeDasharray={to === null && components.has(from) ? "4 5" : undefined} />
          <path d={`m${x - 6} ${y - 4} 5 4-5 4`} strokeLinecap="round" strokeLinejoin="round" />
        </g>;
      })}
    </svg>
    {layout.nodes.map(node => {
      const component = components.get(node.id), step = steps.get(node.id);
      const status: TaskStatus = step ? step.status : component!.readyAt ? "done" : "in_progress";
      const planned = step && plan.steps.get(step.id), slack = slackOf(node.id);
      const dimmed = !!chain && !chain.has(node.id), running = !dimmed && status === "in_progress";
      const before = step ? network.get(node.id)!.map(nameOf).join(", ") : "";
      return <button key={node.id} type="button" data-activity={node.id} title={nameOf(node.id)} tabIndex={node.id === active ? 0 : -1} aria-pressed={node.id === selected}
        aria-description={before ? `${t("Waits for")}: ${before}` : undefined} onClick={() => onSelect(node.id)}
        style={{ ...running && ripple, left: node.x, top: node.y, width: NODE.width, height: NODE.height }}
        className={cn("absolute flex flex-col justify-center gap-0.5 rounded-lg border px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring [&>span]:transition-opacity motion-reduce:[&>span]:transition-none",
          component ? "bg-muted hover:border-foreground/40" : "bg-card hover:bg-muted", !dimmed && tight(node.id) && "border-foreground/40",
          running && "activity-ripple border-[#E8C141] [--ripple:#E8C141]", !dimmed && slack !== null && slack < 0 && "border-destructive/60 [--ripple:var(--destructive)]", node.id === selected && "border-primary ring-1 ring-primary dark:border-ring dark:ring-ring", dimmed && "[&>span]:opacity-35")}>
        <span className="flex w-full items-center gap-1.5">
          <TaskStatusIcon status={status} /><span className="sr-only">{t(STATUS_LABELS[status])}</span>
          <span className={cn("min-w-0", far ? "line-clamp-2 text-base leading-tight" : "truncate text-sm", component ? "font-semibold" : "font-medium")}>{nameOf(node.id)}</span>
        </span>
        {!far && <span className="flex w-full justify-between gap-2 text-xs tabular-nums text-muted-foreground">
          {component ? component.due ? <><Day date={component.due} />{slack !== null && <Slack days={slack} />}</> : <span className="truncate">{t(component.readyAt ? "Not planned yet" : "Design")}</span>
            : isFinished(status) || !planned ? <span>{t(STATUS_LABELS[status])}</span>
              : <><span className="whitespace-nowrap"><Day date={planned.start} />{planned.finish !== planned.start && <> – <Day date={planned.finish} /></>}</span><Slack days={slack} /></>}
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

function Details({ schedule, plan, component, step, members, address, busy, onStatus, onPlan, onClose }: {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; step: Step | undefined; members: ProjectMember[]; address: (componentId: string) => string; busy: boolean;
  onStatus: (step: Step, status: TaskStatus) => void; onPlan: (componentId: string) => void; onClose: () => void;
}) {
  const { t, language } = useMemberLanguage();
  const dates = step && plan.steps.get(step.id);
  const name = step?.title ?? component.name;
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
      <div className="min-w-0 flex-1 pt-1"><h3 className="font-medium break-words">{name}</h3><p className="text-xs break-words text-muted-foreground">{step ? component.name : project?.name}</p></div>
      <MemberIconButton icon={IconX} label="Close" onClick={onClose} />
    </div>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5">
      {step && row("Task type", taskTypeName(step.type, language))}
      {step && row("Days", step.days)}
      {open && row("Start", <Day date={dates.start} />)}
      {step ? open && row("Finish by", <Day date={dates.latest} />) : component.due && row("Finish by", <Day date={component.due} />)}
      {step ? open && row("Slack", <Slack days={dates.slack} />) : component.due && row("Slack", <Slack days={plan.slack.get(component.id)} />)}
      {step?.machine && row("Machine", <span className="break-words">{step.machine}{!!late && <span className="text-destructive"> · {t(late === 1 ? "1 day late" : "{count} days late", { count: late })}</span>}</span>)}
      {people.length > 0 && row("People", <AssigneeAvatars assigneeIds={people} members={known} />)}
    </dl>
    <div className="flex gap-2">
      <Button asChild size="sm" variant="outline"><Link to={address(component.id)}>{t("Open component")}</Link></Button>
      {!step && !component.due && component.readyAt && canPlan(schedule, component) && <Button type="button" size="sm" disabled={busy} onClick={() => onPlan(component.id)}>{t("Create plan")}</Button>}
    </div>
  </section>;
}

/** What the canvas remembers while a component is open. */
export interface CanvasMemory { view: RefObject<CanvasView | null>; selected: string | null; onSelect: (id: string | null) => void }

/** Every activity in the car, from the design of each component to the finished car. */
export function CarCanvas({ schedule, plan, members, memory, address, busy, onStatus, onPlan }: {
  schedule: Schedule; plan: Plan; members: ProjectMember[]; memory: CanvasMemory; address: (componentId: string) => string; busy: boolean;
  onStatus: (step: Step, status: TaskStatus) => void; onPlan: (componentId: string) => void;
}) {
  const { t } = useMemberLanguage();
  const surface = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => layoutCar(schedule), [schedule]);
  const activities = useMemo<Activities>(() => ({
    components: new Map(schedule.components.map(item => [item.id, item])), steps: new Map(schedule.steps.map(item => [item.id, item])), network: carNetwork(schedule),
  }), [schedule]);
  const { view, gliding, dragging, handlers, zoom, fit, reveal } = useCanvas(surface, layout, memory.view);
  const { onSelect } = memory;
  // Somebody else can remove an activity while it is selected.
  const selected = memory.selected && activities.network.has(memory.selected) ? memory.selected : null;
  const chain = useMemo(() => selected ? chainOf(selected, activities.network) : null, [selected, activities]);
  const [focused, setFocused] = useState(selected);
  const active = layout.nodes.find(node => node.id === focused)?.id ?? layout.nodes[0]?.id;
  const choose = useCallback((id: string) => { setFocused(id); onSelect(id); }, [onSelect]);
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
  const component = selected ? activities.components.get(step?.componentId ?? selected) : undefined;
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
        <Network layout={layout} activities={activities} plan={plan} season={schedule.season} seasonEnd={schedule.seasonEnd} far={view.scale < READABLE_SCALE} selected={selected} chain={chain} active={active} onSelect={choose} />
      </div>
    </div>
    {component && <Details key={selected} schedule={schedule} plan={plan} component={component} step={step} members={members} address={address} busy={busy} onStatus={onStatus} onPlan={onPlan} onClose={close} />}
    <div role="group" aria-label={t("Zoom")} className="absolute bottom-3 left-3 flex rounded-lg border bg-background p-0.5">
      <MemberIconButton icon={IconMinus} label="Zoom out" onClick={() => zoom(0.8)} />
      <MemberIconButton icon={IconPlus} label="Zoom in" onClick={() => zoom(1.25)} />
      <MemberIconButton icon={IconFocusCentered} label="Show the whole car" onClick={fit} />
    </div>
  </div>;
}
