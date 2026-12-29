import { IconChevronRight } from "@tabler/icons-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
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
import { PlacementActions, RemovePlacement } from "./PlacementActions";
import type { BomRevision, BomWorkspace, PartStage } from "./types";

function Heading({ title, count, detail, children }: { title: string; count: number; detail?: string; children: ReactNode }) {
  return <Collapsible defaultOpen role="presentation">
    <div role="row" className="border-b bg-muted/40">
      <div role="cell" aria-colspan={6}>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className={"group h-auto w-full justify-start rounded-none px-2 py-2 text-left whitespace-normal [overflow-wrap:anywhere]" + (detail ? " pl-6" : "")}>
            <Chevron />{title} <span className="text-muted-foreground">({count})</span>
            {detail && <span className="ml-auto font-normal text-muted-foreground">{detail}</span>}
          </Button>
        </CollapsibleTrigger>
      </div>
    </div>
    <CollapsibleContent role="presentation">{children}</CollapsibleContent>
  </Collapsible>;
}

function Chevron() {
  return <IconChevronRight aria-hidden="true" className="size-4 shrink-0 transition-transform group-aria-expanded:rotate-90" />;
}

export function RevisionName({ item, count }: { item: BomRevision; count?: number }) {
  const { t } = useMemberLanguage();
  const href = drawingHref(item);
  return <div className="min-w-0 space-y-1 whitespace-normal [overflow-wrap:anywhere]">
    {count ? <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-1 rounded text-left font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring">
      <Chevron /> {revisionLabel(item)} <span className="text-muted-foreground">({count})</span>
    </CollapsibleTrigger> : <p className="font-medium">{revisionLabel(item)}</p>}
    <p className="text-xs text-muted-foreground">
      {t(item.kind === "assembly" ? "Assembly" : "Part")} · {t(item.source === "buy" ? "Buy" : "Make")}
      {href && <> · <a className="underline underline-offset-2"
        href={href} target="_blank" rel="noopener noreferrer">{t("Drawing")}</a></>}
    </p>
  </div>;
}

type PlacementProps = {
  data: BomWorkspace;
  save: SaveBom;
  reload?: () => void;
};
const columns = "grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_1.5rem_2rem] @3xl:grid-cols-[minmax(0,1fr)_9rem_8rem_10rem_9rem_2rem] items-center gap-2 border-b p-2 [overflow-wrap:anywhere]";

type Editor = { id: string; action: "edit" | "remove"; trigger: HTMLButtonElement | null };

function PlacementRow({ node, depth, people, data, save, edit }: {
  data: BomWorkspace; save: SaveBom; edit: (editor: Editor) => void;
  node: PlacementNode; depth: number; people: Map<string, string>;
}) {
  const { t } = useMemberLanguage();
  const { placement, revision, quantity, children } = node;
  const owner = placement.ownerId ? people.get(placement.ownerId) ?? t("Unknown member") : t("Unassigned");
  const canEdit = canEditSubsystem(data, placement.subsystemId);
  function setStage(stage: PartStage) {
    void save({ action: "set_stage", id: placement.id, stage, season: data.season, expectedVersion: data.version }, () => setStage(stage));
  }
  const row = <div role="row" id={"bom-placement-" + placement.id} data-placement={placement.id} tabIndex={-1}
    className={columns + " hover:bg-muted/50 focus:bg-muted focus:ring-2 focus:ring-inset focus:ring-ring"}>
    <div role="cell" style={{ paddingLeft: Math.min(depth, 8) * 16 + (children.length ? 0 : 20) }}>
      <RevisionName item={revision} count={children.length} />
      <PlacementSupply id={placement.id} required={quantity} unit={placement.unit} />
      <PlacementProjects placementId={placement.id} buildId={placement.buildId} />
      <p className="mt-1 text-xs text-muted-foreground @3xl:hidden">{t("Placement owner")} · {owner}</p>
    </div>
    <div role="cell">{placement.quantity} {placement.unit}</div>
    <div role="cell" className="font-medium">{quantity} {placement.unit}</div>
    <div role="cell" className="hidden @3xl:block">{owner}</div>
    <div role="cell"><PlacementStage id={placement.id} stage={data.stages[placement.id] ?? "designed"} required={quantity}
      name={`${revisionLabel(revision)} · ${placement.id.slice(0, 8)}`} canEdit={canEdit} onChange={setStage} /></div>
    <div role="cell">{canEdit && <MemberActionsMenu name={`${revisionLabel(revision)} · ${placement.id.slice(0, 8)}`} actions={[
      { label: "Edit", onSelect: trigger => edit({ id: placement.id, action: "edit", trigger }) },
      // An assembly has to be empty first.
      ...(children.length ? [] : [{ label: "Remove", destructive: true, onSelect: (trigger: HTMLButtonElement | null) => edit({ id: placement.id, action: "remove", trigger }) }]),
    ]} />}</div>
  </div>;
  if (!children.length) return row;
  return <Collapsible role="presentation" defaultOpen>
    {row}
    <CollapsibleContent role="presentation">
      {children.map(child => <PlacementRow key={child.placement.id} data={data} save={save} edit={edit} node={child} depth={depth + 1} people={people} />)}
    </CollapsibleContent>
  </Collapsible>;
}

function EmptyBuild() {
  const { t } = useMemberLanguage();
  return <p className="py-10 text-center text-sm text-muted-foreground">{t("This build has no placements yet.")}</p>;
}

export function Placements({ summary, onDenied, ...props }: PlacementProps & { summary: BuildSummary; onDenied: (status: number) => void }) {
  const { t } = useMemberLanguage();
  // Keep the form outside the branch. A refresh can move a still-open row.
  const [editor, setEditor] = useState<Editor | null>(null);
  const { data } = props;
  const active = editor && data.placements.find(item => item.id === editor.id);
  const Dialog = editor?.action === "remove" ? RemovePlacement : PlacementActions;
  const people = new Map(data.members.map(item => [item.id, item.name]));
  const [params] = useSearchParams();
  const target = params.get("placement");
  const table = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!target) return;
    const row = Array.from(table.current?.querySelectorAll<HTMLElement>("[data-placement]") ?? [])
      .find(item => item.dataset.placement === target);
    row?.focus();
    row?.scrollIntoView({ block: "center" });
  }, [target]);
  useRestoreProjectFocus();
  if (!summary.systems.size) return <EmptyBuild />;
  return <div className="@container">
    {editor && active && canEditSubsystem(data, active.subsystemId) && <Dialog {...props}
      placement={active} revision={data.revisions.find(item => item.id === active.revisionId)!}
      trigger={editor.trigger} close={() => setEditor(null)} />}
    <PlacementProjectProvider data={data} onDenied={onDenied}>
      <div ref={table} role="table" className="text-sm tabular-nums" aria-label={t("Placements")}>
        <div role="row" className={columns + " font-medium"}>
          {["Part or assembly", "Quantity per parent", "Build quantity"].map(title =>
            <div role="columnheader" key={title}>{t(title)}</div>)}
          <div role="columnheader" className="hidden @3xl:block">{t("Placement owner")}</div>
          <div role="columnheader"><span className="sr-only @3xl:not-sr-only">{t("Status")}</span></div>
          <div role="columnheader"><span className="sr-only">{t("Actions")}</span></div>
        </div>
        {[...summary.systems].map(([id, system]) => <Heading key={id} title={system.name} count={system.count}>
          {[...system.branches.values()].map(({ subsystem, roots, count }) =>
            <Heading key={subsystem.id} title={subsystem.name} count={count}
              detail={t("Responsible") + " · " + (subsystem.owners.map(person => person.name).join(", ") || t("Unassigned"))}>
              {roots.map(node => <PlacementRow key={node.placement.id} data={data} save={props.save} edit={setEditor} node={node} depth={1} people={people} />)}
            </Heading>)}
        </Heading>)}
      </div>
    </PlacementProjectProvider>
  </div>;
}

export function BuildTotals({ summary }: { summary: BuildSummary }) {
  const { t } = useMemberLanguage();
  if (!summary.totals.length) return <EmptyBuild />;
  return <div role="table" aria-label={t("Totals")} className="text-sm tabular-nums [overflow-wrap:anywhere]">
    <div role="row" className="grid grid-cols-[1fr_8rem_10rem] gap-2 border-b p-2 font-medium">
      {["Part or assembly", "Build quantity", "Placements"].map(title => <div role="columnheader" key={title}>{t(title)}</div>)}
    </div>
    {summary.totals.map(({ revision, unit, quantity, uses }) =>
      <Collapsible key={revision.id + ":" + unit} role="rowgroup" className="border-b">
        <div role="row" className="grid grid-cols-[1fr_8rem_10rem] items-center gap-2 p-2">
          <div role="cell"><RevisionName item={revision} /></div>
          <div role="cell" className="font-medium">{quantity} {unit}</div>
          <div role="cell"><CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="group" aria-label={t("Where used · {name} ({count})", { name: revisionLabel(revision), count: uses.length })}>
              <Chevron /> {t("Where used")} ({uses.length})
            </Button>
          </CollapsibleTrigger></div>
        </div>
        <CollapsibleContent role="presentation">
          {uses.map(node => <div role="row" key={node.placement.id} className="grid grid-cols-[1fr_8rem_10rem] gap-2 bg-muted/40 p-2 text-muted-foreground">
            <div role="cell" className="pl-4 [overflow-wrap:anywhere]">{summary.location(node)}</div>
            <div role="cell">{node.quantity} {unit}</div>
            <div role="cell">{node.placement.id.slice(0, 8)}</div>
          </div>)}
        </CollapsibleContent>
      </Collapsible>)}
  </div>;
}
