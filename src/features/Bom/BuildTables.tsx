import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useRestoreProjectFocus } from "../Workspace/ProjectLink";
import { PlacementProjectProvider, PlacementProjects, PlacementStage, PlacementSupply } from "./PlacementProjects";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { MemberActionsMenu } from "../MemberPlatform/MemberActionsMenu";
import { canEditSubsystem, drawingHref } from "./model";
import type { SaveBom } from "./useBomSave";
import { revisionLabel } from "./BomForms";
import type { BuildSummary, PlacementNode } from "./build-summary";
import { FeedbackCount } from "../ProjectComponents/FeedbackCount";
import { OwnerPictures } from "../ProjectComponents/ComponentStatus";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import type { ProjectMember } from "../ProjectManagement/types";
import type { Plan } from "../Schedule/plan";
import { componentStages, inProduction, type Schedule, type ScheduledComponent, type Step } from "../Schedule/schedule";
import { ConceptNames, stageName } from "../Schedule/ScheduleGrid";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { Chevron, Count, GroupHeading } from "./GroupHeading";
import { PlacementActions, RemovePlacement } from "./PlacementActions";
import type { BomRevision, BomSubsystem, BomWorkspace, PartStage } from "./types";
import { SubsystemWeight, WeightValue } from "./weight/Weight";
import type { BuildWeights } from "./weight/useBuildWeights";

export function RevisionName({ item, count, children }: { item: BomRevision; count?: number; /** Beside the details. */ children?: ReactNode }) {
  const { t } = useMemberLanguage();
  const href = drawingHref(item);
  return <div className="min-w-0 space-y-0.5 whitespace-normal [overflow-wrap:anywhere]">
    {count ? <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-1.5 rounded text-left font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring">
      <Chevron /> {revisionLabel(item)} <Count value={count} />
    </CollapsibleTrigger> : <p className="font-medium">{revisionLabel(item)}</p>}
    <div className={"flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" + (count ? " pl-5" : "")}><p>
      {item.kind === "assembly" && t("Assembly") + " · "}{t(item.source === "buy" ? "Buy" : "Make")}
      {href && <> · <a className="underline underline-offset-2"
        href={href} target="_blank" rel="noopener noreferrer">{t("Drawing")}</a></>}
    </p>{children}</div>
  </div>;
}

type PlacementProps = {
  data: BomWorkspace;
  save: SaveBom;
  reload?: () => void;
};
const columns = "grid grid-cols-[minmax(0,1fr)_4.5rem_1.5rem_2rem] items-center gap-3 border-b px-2 [overflow-wrap:anywhere] ";
const rowColumns = (weights: BuildWeights) => columns + (weights.enabled
  ? "@3xl:grid-cols-[minmax(0,1fr)_8rem_7rem_9rem_2rem] @5xl:grid-cols-[minmax(0,1fr)_11rem_7rem_10rem_2rem]" : "@3xl:grid-cols-[minmax(0,1fr)_7rem_10rem_2rem]");

const header = " h-8 text-xs text-muted-foreground";

type Editor = { id: string; action: "edit" | "remove"; trigger: HTMLButtonElement | null };

function PlacementRow({ node, depth, own, people, members, data, save, edit, weights }: {
  weights: BuildWeights;
  data: BomWorkspace; save: SaveBom; edit: (editor: Editor) => void;
  node: PlacementNode; depth: number; own?: string; people: Map<string, string>; members: ProjectMember[];
}) {
  const { t } = useMemberLanguage();
  const { placement, revision, quantity, children } = node;
  const canEdit = canEditSubsystem(data, placement.subsystemId);
  function setStage(stage: PartStage) {
    void save({ action: "set_stage", id: placement.id, stage, season: data.season, expectedVersion: data.version }, () => setStage(stage));
  }
  const row = <div role="row" id={"bom-placement-" + placement.id} data-placement={placement.id} tabIndex={-1}
    className={rowColumns(weights) + " py-1.5 hover:bg-muted/50 focus:bg-muted focus:ring-2 focus:ring-inset focus:ring-ring"}>
    <div role="cell" style={{ paddingLeft: Math.min(depth, 8) * 16 + (children.length ? 0 : 20) + 12 }}>
      <RevisionName item={revision} count={children.length}><PlacementProjects placementId={placement.id} buildId={placement.buildId} own={own} /></RevisionName>
      <div className={children.length ? "pl-5" : undefined}>
        {placement.parentId && <p className="mt-1 text-xs text-muted-foreground">{t("{count} per assembly", { count: `${placement.quantity} ${placement.unit}` })}</p>}
        <PlacementSupply id={placement.id} required={quantity} unit={placement.unit} />
        {weights.enabled && <div className="mt-1 text-xs @3xl:hidden"><WeightValue total={weights.placement(placement.id)} /></div>}
      </div>
    </div>
    {weights.enabled && <div role="cell" className="hidden text-right @3xl:block"><WeightValue total={weights.placement(placement.id)} /></div>}
    <div role="cell" className="@3xl:pl-3">{placement.ownerId ? <OwnerPictures owners={[{ memberId: placement.ownerId, name: people.get(placement.ownerId) ?? t("Unknown member") }]} members={members} />
      : <span className="sr-only text-muted-foreground @3xl:not-sr-only">{t("Unassigned")}</span>}</div>
    <div role="cell"><PlacementStage id={placement.id} stage={data.stages[placement.id] ?? "designed"} required={quantity}
      name={`${revisionLabel(revision)} · ${placement.id.slice(0, 8)}`} canEdit={canEdit} onChange={setStage} /></div>
    <div role="cell">{canEdit && <MemberActionsMenu name={`${revisionLabel(revision)} · ${placement.id.slice(0, 8)}`} actions={[
      { label: "Edit", onSelect: trigger => edit({ id: placement.id, action: "edit", trigger }) },
      ...(weights.canEdit(placement) ? [{ label: "Edit weight", onSelect: (trigger: HTMLButtonElement | null) => weights.edit({ trigger, revision, unit: placement.unit }) }] : []),
      // An assembly has to be empty first.
      ...(children.length ? [] : [{ label: "Remove", destructive: true, onSelect: (trigger: HTMLButtonElement | null) => edit({ id: placement.id, action: "remove", trigger }) }]),
    ]} />}</div>
  </div>;
  if (!children.length) return row;
  return <Collapsible role="presentation" defaultOpen>
    {row}
    <CollapsibleContent role="presentation">
      {children.map(child => <PlacementRow key={child.placement.id} data={data} save={save} edit={edit} weights={weights} node={child} depth={depth + 1} own={own} people={people} members={members} />)}
    </CollapsibleContent>
  </Collapsible>;
}

function EmptyBuild() {
  const { t } = useMemberLanguage();
  return <p className="py-10 text-center text-sm text-muted-foreground">{t("No parts in the car yet")}</p>;
}

/** How far a subsystem has come, in the same words as on its page. It is not done while a stage is left that is too early to plan. */
function SubsystemStage({ component, allSteps, plan }: { component: ScheduledComponent; allSteps: Step[]; plan: Plan }) {
  const { t, language } = useMemberLanguage();
  const stage = componentStages(component, allSteps, plan.steps).find(item => item.status !== "done");
  const planned = inProduction({ ...component, readyAt: null }, allSteps);
  const label = stage ? stageName(stage.stage, language) : t(planned ? "Done" : "Design locked");
  return <span className="flex items-center gap-2 whitespace-nowrap"><TaskStatusIcon status={stage ? stage.suggested ? "backlog" : stage.status : planned ? "done" : "todo"} /><span className="sr-only @3xl:not-sr-only">{label}</span></span>;
}

type System = { name: string; subsystems: BomSubsystem[] };
/** The whole car, also what nobody has started on. A subsystem opens to show its parts, and its name leads to its page. */
export function Placements({ summary, weights, onDenied, members, schedule, allSteps, plan, address, toggled, onToggled, ...props }: PlacementProps & {
  weights: BuildWeights; summary: BuildSummary; onDenied: (status: number) => void;
  /** With their pictures. */
  members: ProjectMember[];
  schedule: Schedule; allSteps: Step[]; plan: Plan; address: (componentId: string) => string; toggled: ReadonlySet<string>; onToggled: (toggled: ReadonlySet<string>) => void;
}) {
  const { t } = useMemberLanguage();
  // Keep the form outside the branch. A refresh can move a still-open row.
  const [editor, setEditor] = useState<Editor | null>(null);
  const { data } = props;
  const active = editor && data.placements.find(item => item.id === editor.id);
  const Dialog = editor?.action === "remove" ? RemovePlacement : PlacementActions;
  const people = new Map(data.members.map(item => [item.id, item.name]));
  const [params] = useSearchParams();
  const all = params.get("parts") === "1", target = params.get("placement");
  const branches = useMemo(() => new Map([...summary.systems.values()].flatMap(system => [...system.branches])), [summary]);
  const systems = useMemo(() => {
    const found = new Map<string, System>();
    for (const subsystem of data.subsystems) {
      if (subsystem.archived && !branches.has(subsystem.id)) continue;
      const system = found.get(subsystem.systemId) ?? { name: subsystem.systemName, subsystems: [] };
      system.subsystems.push(subsystem);
      found.set(subsystem.systemId, system);
    }
    for (const { subsystems } of found.values()) subsystems.sort((a, b) => a.name.localeCompare(b.name));
    return [...found].sort(([, a], [, b]) => a.name.localeCompare(b.name));
  }, [data.subsystems, branches]);
  const components = useMemo(() => new Map(schedule.components.map(component => [component.subsystemId, component])), [schedule]);
  const isOpen = (id: string) => toggled.has(id) !== all;
  function toggle(id: string) {
    const next = new Set(toggled);
    if (!next.delete(id)) next.add(id);
    onToggled(next);
  }
  const table = useRef<HTMLDivElement>(null);
  const shown = useRef<string>(undefined);
  useEffect(() => {
    if (!target || shown.current === target) return;
    const row = Array.from(table.current?.querySelectorAll<HTMLElement>("[data-placement]") ?? []).find(item => item.dataset.placement === target);
    if (row) {
      shown.current = target;
      row.focus();
      row.scrollIntoView({ block: "center" });
      return;
    }
    // A link to a part opens its subsystem first.
    const subsystemId = data.placements.find(item => item.id === target)?.subsystemId;
    if (subsystemId && toggled.has(subsystemId) === all) onToggled(all ? new Set([...toggled].filter(id => id !== subsystemId)) : new Set([...toggled, subsystemId]));
  }, [target, all, toggled, onToggled, data.placements]);
  useRestoreProjectFocus();
  if (!systems.length) return <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("No subsystems yet")}</p>
    {data.canManage && <Button asChild size="sm" variant="outline" className="mt-3"><Link to={vehicleCatalogPath}>{t("Edit systems")}</Link></Button>}</div>;
  return <div className="@container">
    {editor && active && canEditSubsystem(data, active.subsystemId) && <Dialog {...props}
      placement={active} revision={data.revisions.find(item => item.id === active.revisionId)!}
      trigger={editor.trigger} close={() => setEditor(null)} />}
    <PlacementProjectProvider data={data} onDenied={onDenied}>
      <div ref={table} role="table" className="text-sm tabular-nums" aria-label={t("Parts")}>
        <div role="row" className={rowColumns(weights) + header}>
          <div role="columnheader">{t("Subsystem")}</div>
          {weights.enabled && <div role="columnheader" className="hidden text-right @3xl:block">{t("Weight")}</div>}
          <div role="columnheader" className="@3xl:pl-3">{t("Responsible")}</div>
          <div role="columnheader"><span className="sr-only @3xl:not-sr-only">{t("Status")}</span></div>
          <div role="columnheader"><span className="sr-only">{t("Actions")}</span></div>
        </div>
        {systems.map(([id, system]) => <Collapsible key={id} defaultOpen role="presentation">
          <div role="row" className="py-1"><div role="cell" aria-colspan={4 + Number(weights.enabled)}><GroupHeading title={system.name} count={system.subsystems.length} bar /></div></div>
          <CollapsibleContent role="presentation">{system.subsystems.map(subsystem => {
            const { name } = subsystem, component = components.get(subsystem.id), branch = branches.get(subsystem.id), open = !!branch && isOpen(subsystem.id);
            return <Collapsible key={subsystem.id} open={open} onOpenChange={() => toggle(subsystem.id)} role="presentation">
              <div role="row" data-subsystem={subsystem.id} className={rowColumns(weights) + " min-h-9 py-1 hover:bg-muted/50"}>
                <div role="cell" className="flex min-w-0 items-center gap-1 pl-1">
                  {branch ? <CollapsibleTrigger className="group grid size-6 shrink-0 cursor-pointer place-items-center rounded outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" aria-label={t("Parts in {name}", { name })}><Chevron /></CollapsibleTrigger> : <span aria-hidden="true" className="size-6 shrink-0" />}
                  {component ? <Link to={address(component.id)} className="rounded font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{name}</Link> : <span className={branch ? "font-medium" : "text-muted-foreground"}>{name}</span>}
                  {branch && <Count value={branch.count} />}
                  {component && <FeedbackCount count={component.openFeedback} className="ml-1" />}
                  {component && <span className="ml-2 hidden min-w-0 text-xs @3xl:block"><ConceptNames concepts={component.concepts} /></span>}
                </div>
                {weights.enabled && <div role="cell" className="hidden text-right @3xl:block"><SubsystemWeight total={weights.subsystem(subsystem.id)} /></div>}
                <div role="cell" className="@3xl:pl-3"><OwnerPictures owners={subsystem.owners} members={members} /></div>
                <div role="cell">{component ? <SubsystemStage component={component} allSteps={allSteps} plan={plan} /> : !branch && <span className="sr-only text-muted-foreground @3xl:not-sr-only">{t("Not started")}</span>}</div>
                <div role="cell" />
              </div>
              <CollapsibleContent role="presentation">{branch?.roots.map(node => <PlacementRow key={node.placement.id} data={data} save={props.save} edit={setEditor} weights={weights} node={node} depth={1} own={component?.projectId} people={people} members={members} />)}</CollapsibleContent>
            </Collapsible>;
          })}</CollapsibleContent>
        </Collapsible>)}
      </div>
    </PlacementProjectProvider>
  </div>;
}

const totalColumns = (weights: BuildWeights) => "grid items-center gap-3 px-2 " + (weights.enabled ? "grid-cols-[minmax(0,1fr)_5rem_11rem_9rem]" : "grid-cols-[minmax(0,1fr)_5rem_9rem]");

export function BuildTotals({ summary, weights }: { summary: BuildSummary; weights: BuildWeights }) {
  const { t } = useMemberLanguage();
  if (!summary.totals.length) return <EmptyBuild />;
  return <div role="table" aria-label={t("Totals")} className="text-sm tabular-nums [overflow-wrap:anywhere]">
    <div role="row" className={totalColumns(weights) + " border-b" + header}>
      <div role="columnheader">{t("Part or assembly")}</div>
      <div role="columnheader" className="text-right">{t("Per car")}</div>
      {weights.enabled && <div role="columnheader" className="text-right">{t("Weight")}</div>}
      <div role="columnheader" className="pl-3">{t("Placements")}</div>
    </div>
    {summary.totals.map(({ revision, unit, quantity, uses }) =>
      <Collapsible key={revision.id + ":" + unit} role="rowgroup" className="border-b">
        <div role="row" className={totalColumns(weights) + " py-2 hover:bg-muted/50"}>
          <div role="cell"><RevisionName item={revision} /></div>
          <div role="cell" className="text-right">{quantity} {unit}</div>
          {weights.enabled && <div role="cell" className="text-right"><WeightValue total={weights.uses(uses)} /></div>}
          <div role="cell"><CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="group gap-1.5 font-normal text-muted-foreground" aria-label={t("Where used · {name} ({count})", { name: revisionLabel(revision), count: uses.length })}>
              <Chevron /> {t("Where used")} <Count value={uses.length} />
            </Button>
          </CollapsibleTrigger></div>
        </div>
        <CollapsibleContent role="presentation">
          {uses.map(node => <div role="row" key={node.placement.id} className={totalColumns(weights) + " bg-muted/30 py-1.5 text-xs text-muted-foreground"}>
            <div role="cell" className="pl-4 [overflow-wrap:anywhere]">{summary.location(node)}</div>
            <div role="cell" className="text-right">{node.quantity} {unit}</div>
            {weights.enabled && <div role="cell" className="text-right"><WeightValue total={weights.placement(node.placement.id)} /></div>}
            <div role="cell" className="pl-5">{node.placement.id.slice(0, 8)}</div>
          </div>)}
        </CollapsibleContent>
      </Collapsible>)}
  </div>;
}
