import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconArrowLeft, IconExternalLink } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { cn } from "@libs/lib/utils";
import { formatNok } from "../Finance/money";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { TaskStatusIcon } from "../ProjectManagement/TaskStatus";
import type { ProjectMember } from "../ProjectManagement/types";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import type { WorkspaceDirectory, WorkspaceProject } from "../Workspace/types";
import { AddComponent, AddToBom, PastedRows } from "./ComponentDialogs";
import { ChooseConcept, ConceptTable } from "./Concepts";
import { Cost } from "./Cost";
import {
  COMPONENT_DESCRIPTION_LIMIT, COMPONENT_STAGES, componentFields, ComponentInputError, componentPermissions, componentProgress, componentTotals, CONCEPT_NAME_LIMIT, conceptIsOpen, isUndecided, itemFields,
  MAX_CONCEPTS, placedParts, type ComponentChange, type ComponentConcept, type ComponentFields, type ComponentItem, type ComponentOwner, type ComponentsRepository, type ItemFields, type ProjectComponent,
} from "./components";
import { Feedback } from "./FeedbackList";
import { isOpen, openAbout } from "./feedback";
import { useOpenComments } from "./FeedbackCount";
import { InlineField } from "./InlineField";
import { ItemTable } from "./ItemTable";
import { LastYearSection } from "./LastYearSection";
import { useFeedback } from "./useFeedback";
import { useProjectComponents } from "./useProjectComponents";

const stages = { draft: "In budget", review: "Budget in review", approved: "Budget approved" } as const;
export function ComponentStatus({ component }: { component: ProjectComponent }) {
  const { t } = useMemberLanguage();
  const { stage, done, total } = componentProgress(component.readyAt, placedParts(component));
  const { label, icon } = COMPONENT_STAGES[stage];
  return <span className="flex items-center gap-2 whitespace-nowrap"><TaskStatusIcon status={icon} />{t(stage === "ready" && component.budget ? stages[component.budget] : label)}
    {stage === "in_production" && <span className="tabular-nums text-muted-foreground">{done}/{total}</span>}</span>;
}

function Owners({ owners, members, showNames }: { owners: ComponentOwner[]; members: ProjectMember[]; showNames?: boolean }) {
  // Directory members have a photo. Everybody else is shown by name.
  const people = owners.map(({ memberId, name }) => members.find(member => member.id === memberId) ?? { id: memberId ?? name, name });
  return people.length > 0 && <AssigneeAvatars assigneeIds={people.map(person => person.id)} members={people} showNames={showNames} showNamesAtAllSizes={showNames} />;
}

type OpenDialog = { kind: "rows"; component: ProjectComponent; conceptId: string; text: string } | { kind: "choose"; component: ProjectComponent; concept: ComponentConcept; openComments: number } | { kind: "removeConcept"; component: ProjectComponent; concept: ComponentConcept } | { kind: "finish"; component: ProjectComponent; openComments: number } | { kind: "delete" | "bom" | "leaveBom"; component: ProjectComponent };

/** Give this a key from its project, so one project never shows another's components. */
export function ProjectComponents({ project, directory, repository }: { project: WorkspaceProject; directory: WorkspaceDirectory; repository?: ComponentsRepository }) {
  const { t } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { data, failed, busy, load, save } = useProjectComponents(project.id, repository);
  const [dialog, setDialog] = useState<OpenDialog>();
  const opener = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const componentId = params.get("component");
  const shown = useRef(componentId);
  const component = data?.components.find(item => item.id === componentId);
  useEffect(() => {
    if (shown.current === componentId || !data) return;
    shown.current = componentId;
    heading.current?.focus();
  }, [componentId, data]);

  const address = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("component", id); else next.delete("component");
    next.delete("concept");
    return `?${next}`;
  };
  const leave = () => setParams(new URLSearchParams(address(null)), { replace: true, state: location.state });
  function show(next: OpenDialog, from = document.activeElement) {
    opener.current = from instanceof HTMLElement ? from : null;
    setDialog(next);
  }
  /** Builds the change from the latest version, so one field never brings back an older value of another. */
  function change(id: string, create: (component: ProjectComponent) => ComponentChange | null) {
    return save(latest => {
      const current = latest.components.find(item => item.id === id);
      if (!current) throw new ComponentInputError("This component or item was removed. Reload the components.");
      return create(current);
    });
  }
  async function add(subsystemId: string) {
    const id = crypto.randomUUID();
    if (await save(() => ({ action: "createComponent", componentId: id, subsystemId }))) setParams(new URLSearchParams(address(id)), { state: location.state });
  }
  async function submit(result: Promise<boolean>, done?: () => void) {
    if (await result) { setDialog(undefined); done?.(); }
  }
  const addItems = (id: string, conceptId: string, create: () => ItemFields[]) => change(id, current =>
    ({ action: "saveItems", ...target(current), conceptId, items: create().map(item => ({ id: crypto.randomUUID(), ...itemFields({ ...item }) })) }));

  const openComments = useOpenComments();
  const totals = componentTotals(data?.components.flatMap(item => item.items) ?? []);

  return (
    <section aria-label={t("Design")} aria-busy={busy} className="max-w-4xl">
      {!data ? failed
        ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button>
        : <RowsSkeleton label={t("Loading components")} columns={4} rows={4} />
        : component ? <ComponentPage key={component.id} component={component} {...componentPermissions(data, component)} managesCatalog={data.managesCatalog} hasBuild={data.builds.length > 0} members={directory.members} heading={heading}
          back={address(null)} from={location.state} change={create => change(component.id, create)} addItems={(conceptId, create) => addItems(component.id, conceptId, create)} onShow={show} />
        : <div className="space-y-4">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h2 ref={heading} tabIndex={-1} className="flex items-baseline gap-2 text-base font-medium outline-none">{t("Components")}
              {data.components.length > 0 && <span className="text-xs font-normal tabular-nums text-muted-foreground">{data.components.length}</span>}</h2>
            {!data.closed && (data.choices.length > 0 || data.managesCatalog && data.access === "manage") && <AddComponent choices={data.choices} managesCatalog={data.managesCatalog} onAdd={id => void add(id)} />}
          </div>
          {data.components.length ? <Table aria-label={t("Components")} className="[&_td]:h-10 [&_td]:py-0">
            <TableHeader><TableRow className="hover:bg-transparent">
              <TableHead className="w-full">{t("Name")}</TableHead><TableHead>{t("Owners")}</TableHead><TableHead>{t("Status")}</TableHead><TableHead className="text-right">{t("Cost")}</TableHead>
            </TableRow></TableHeader>
            <TableBody>{data.components.map(item => <TableRow key={item.id} className="relative">
              <TableCell className="min-w-32 whitespace-normal break-words font-medium"><Link to={address(item.id)} state={location.state} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{item.name}</Link></TableCell>
              <TableCell><Owners owners={item.owners} members={directory.members} /></TableCell>
              <TableCell className="pr-6"><ComponentStatus component={item} /></TableCell>
              <TableCell className="text-right tabular-nums"><Cost items={item.items} /></TableCell>
            </TableRow>)}</TableBody>
            {totals.expected > 0n && <TableFooter className="bg-transparent"><TableRow className="hover:bg-transparent">
              <TableCell colSpan={3}>{t("Total")}</TableCell><TableCell className="text-right tabular-nums">{formatNok(totals.expected).replace(/,00$/, "")}</TableCell>
            </TableRow></TableFooter>}
          </Table> : <div className="py-10 text-center text-sm text-muted-foreground">
            <p>{t("No components yet")}</p>
            {data.access === "member" && !data.choices.length && <p>{t("Management assigns them in Vehicle systems.")}</p>}
          </div>}
        </div>}
      <Dialog open={!!dialog} onOpenChange={open => { if (!open && !busy) setDialog(undefined); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={event => {
          event.preventDefault();
          (opener.current?.isConnected ? opener.current : heading.current)?.focus();
        }}>
          {dialog?.kind === "rows" ? <PastedRows initial={dialog.text} busy={busy} onSave={items => void submit(addItems(dialog.component.id, dialog.conceptId, () => items))} />
            : dialog?.kind === "choose" ? <ChooseConcept concept={dialog.concept} openComments={dialog.openComments} busy={busy}
              onChoose={reason => void submit(change(dialog.component.id, current => ({ action: "chooseConcept", ...target(current), conceptId: dialog.concept.id, reason })))} />
            : dialog?.kind === "finish" ? <Confirm title={t("Finish design?")} text={openComments(dialog.openComments)} action={t("Finish design")} safe busy={busy} onCancel={() => setDialog(undefined)}
              onConfirm={() => void submit(change(dialog.component.id, current => current.readyAt ? null : { action: "setReady", ...target(current), ready: true }))} />
            : dialog?.kind === "removeConcept" ? <Confirm title={t("Remove {name}?", { name: dialog.concept.name })} text={t("Its items are deleted too.")} action={t("Remove")} busy={busy} onCancel={() => setDialog(undefined)}
              onConfirm={() => void submit(change(dialog.component.id, current => ({ action: "removeConcept", ...target(current), conceptId: dialog.concept.id })))} />
            : dialog?.kind === "bom" && data ? <AddToBom items={dialog.component.items.filter(item => !item.part)} builds={data.builds} busy={busy}
              onAdd={(buildId, itemIds) => void submit(change(dialog.component.id, current => ({ action: "addToBom", ...target(current), buildId, itemIds })))} />
            : dialog?.kind === "leaveBom" ? <Confirm title={t("Remove {name} from the bill of materials?", { name: dialog.component.name })} text={t("Part numbers are kept, but the statuses are lost.")} action={t("Remove")} busy={busy}
              onCancel={() => setDialog(undefined)} onConfirm={() => void submit(change(dialog.component.id, current => ({ action: "removeFromBom", ...target(current) })))} />
            : dialog?.kind === "delete" ? <Confirm title={t("Delete {name}?", { name: dialog.component.name })} text={t("Its items, notes, feedback and the steps nobody has started are deleted too.")} action={t("Delete")} busy={busy}
              onCancel={() => setDialog(undefined)} onConfirm={() => void submit(change(dialog.component.id, current => ({ action: "deleteComponent", ...target(current) })), leave)} />
            : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
function Confirm({ title, text, action, safe, busy, onCancel, onConfirm }: { title: string; text: string; action: string; /** Nothing is lost. */ safe?: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useMemberLanguage();
  return <>
    <DialogHeader><DialogTitle className="break-words">{title}</DialogTitle><DialogDescription>{text}</DialogDescription></DialogHeader>
    <DialogFooter>
      <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{t("Cancel")}</Button>
      <Button type="button" variant={safe ? "default" : "destructive"} disabled={busy} onClick={onConfirm}>{action}</Button>
    </DialogFooter>
  </>;
}
const target = ({ id, revision }: ProjectComponent) => ({ componentId: id, expectedRevision: revision });

function conceptIn(component: ProjectComponent, id: string): ComponentConcept {
  const concept = component.concepts.find(item => item.id === id);
  if (!concept) throw new ComponentInputError("This component or item was removed. Reload the components.");
  return concept;
}

function ComponentPage({ component, canEdit, canBuild, hasBuild, managesCatalog, members, heading, back, from, change, addItems, onShow }: {
  component: ProjectComponent; canEdit: boolean; canBuild: boolean; hasBuild: boolean; managesCatalog: boolean; members: ProjectMember[]; heading: React.Ref<HTMLHeadingElement>; back: string; from: unknown;
  change: (create: (component: ProjectComponent) => ComponentChange | null) => Promise<boolean>; addItems: (conceptId: string, create: () => ItemFields[]) => Promise<boolean>;
  onShow: (dialog: OpenDialog, from?: Element | null) => void;
}) {
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const naming = useRef<HTMLTextAreaElement>(null);
  const [added, setAdded] = useState<string>();
  const feedback = useFeedback(component.id);
  const comments = feedback.data?.comments ?? [];
  const { name, owners, items: chosenItems, readyAt, budget, concepts } = component;
  const concept = concepts.find(item => item.id === params.get("concept")) ?? concepts.find(item => item.chosen) ?? concepts[0];
  const { id: conceptId, description, link, items } = concept;
  const several = concepts.length > 1, undecided = isUndecided(component);
  const designing = canEdit && !readyAt;
  const editing = canEdit && conceptIsOpen(component, concept);
  const conceptAddress = (id: string) => { const next = new URLSearchParams(params); next.set("concept", id); return `?${next}`; };
  useEffect(() => {
    if (added !== conceptId) return;
    setAdded(undefined);
    naming.current?.focus();
    naming.current?.select();
  }, [added, conceptId]);
  /** The new concept opens with its name ready to be typed. */
  async function addConcept() {
    const id = crypto.randomUUID();
    if (!await change(current => ({ action: "addConcept", ...target(current), conceptId: id, name: `Concept ${current.concepts.length + 1}` }))) return;
    setAdded(id);
    setParams(new URLSearchParams(conceptAddress(id)), { replace: true, state: from });
  }
  const mayAdd = designing && (!several || undecided) && concepts.length < MAX_CONCEPTS;
  const update = (fields: Partial<ComponentFields>) => change(current => ({ action: "updateComponent", ...target(current), conceptId, ...componentFields({ ...conceptIn(current, conceptId), ...fields }) }));
  const setReady = (ready: boolean) => void change(current => !!current.readyAt === ready ? null : { action: "setReady", ...target(current), ready });
  /** Open comments are a reminder, and never stop the owners. */
  function finish(trigger: HTMLButtonElement) {
    const openComments = comments.filter(isOpen).length;
    if (openComments) onShow({ kind: "finish", component, openComments }, trigger); else setReady(true);
  }
  const updateItem = (id: string, edit: (item: ComponentItem) => ComponentItem) => change(current => {
    const item = conceptIn(current, conceptId).items.find(candidate => candidate.id === id);
    if (!item) throw new ComponentInputError("This component or item was removed. Reload the components.");
    return { action: "saveItems", ...target(current), conceptId, items: [{ id, ...itemFields({ ...edit(item) }) }] };
  });
  const placed = placedParts(component).length;
  const waiting = canBuild && !!readyAt && placed < chosenItems.length;
  const changeable = canEdit && !budget && !placed;
  const addToBom = (trigger: HTMLButtonElement | null) => onShow({ kind: "bom", component }, trigger);
  const actions: MemberAction[] = [
    ...(managesCatalog ? [{ label: "Edit name and owners", onSelect: () => navigate(`${vehicleCatalogPath}?subsystem=${component.subsystemId}`) }] : []),
    ...(waiting && placed && hasBuild ? [{ label: "Add more parts", onSelect: addToBom }] : []),
    ...(mayAdd && !several ? [{ label: "Explore another concept", onSelect: () => void addConcept() }] : []),
    ...(designing && several && !undecided ? [{ label: "Reopen choice", onSelect: () => void change(current => ({ action: "reopenChoice", ...target(current) })) }] : []),
    ...(changeable && readyAt ? [{ label: "Reopen design", onSelect: () => setReady(false) }] : []),
    ...(canBuild && placed ? [{ label: "Remove from bill of materials", destructive: true, onSelect: (trigger: HTMLButtonElement | null) => onShow({ kind: "leaveBom", component }, trigger) }] : []),
    ...(changeable ? [{ label: "Delete", destructive: true, onSelect: (trigger: HTMLButtonElement | null) => onShow({ kind: "delete", component }, trigger) }] : []),
  ];
  // The key keeps a draft from following along to another concept.
  const about = editing ? <InlineField key={`about-${conceptId}`} label={t("Description")} multiline placeholder={t("Add description…")} value={description} maxLength={COMPONENT_DESCRIPTION_LIMIT} className="-mx-1.5 w-[calc(100%+0.75rem)] leading-relaxed" onSave={value => update({ description: value })} />
    : description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{description}</p>;
  const cad = (editing || link) && <div className="flex min-w-0 items-center">
    {editing && <InlineField key={conceptId} label={t("CAD link")} placeholder={t("CAD link…")} value={link ?? ""} maxLength={2048} className={cn(several && "-ml-1.5", link ? "w-0 min-w-48 max-w-48 max-h-7 overflow-hidden whitespace-nowrap" : "w-28")} onSave={value => update({ link: value })} />}
    {link && <a href={link} target="_blank" rel="noopener noreferrer" aria-label={t("Open CAD")} className="inline-flex items-center gap-1 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{!editing && t("CAD")}<IconExternalLink className="size-4" aria-hidden="true" /></a>}
  </div>;
  return <div className="space-y-5">
    <div className="space-y-1">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <Link to={back} state={from} className="inline-flex items-center gap-1 rounded text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><IconArrowLeft className="size-4" aria-hidden="true" />{t("Components")}</Link>
        {(actions.length > 0 || waiting) && <div className="flex items-center gap-1">
          {waiting && !placed && (hasBuild ? <Button type="button" size="sm" onClick={event => addToBom(event.currentTarget)}>{t("Add to bill of materials")}</Button>
            : managesCatalog ? <Button asChild size="sm" variant="outline"><Link to="/production/bom">{t("Create a car build")}</Link></Button>
              : <span className="px-2 text-sm text-muted-foreground">{t("Waiting for a car build")}</span>)}
          {designing && !undecided && <Button type="button" size="sm" onClick={event => finish(event.currentTarget)}>{t("Finish design")}</Button>}
          {actions.length > 0 && <MemberActionsMenu name={name} actions={actions} />}
        </div>}
      </div>
      <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight break-words outline-none">{name}</h2>
      {!several && about}
      <div className="flex min-h-8 flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm">
        <ComponentStatus component={component} />
        <Owners owners={owners} members={members} showNames />
        <Link to={`/production/schedule?component=${component.id}`} className="rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("Schedule")}</Link>
        {!several && cad}
      </div>
    </div>
    <LastYearSection componentId={component.id} designing={!readyAt} />
    {several && <>
      <ConceptTable concepts={concepts} selected={conceptId} address={conceptAddress} onAdd={mayAdd ? () => void addConcept() : undefined} />
      <div className="space-y-1">
        <div className="flex min-h-8 items-center gap-3">
          {editing ? <InlineField key={conceptId} label={t("Concept name")} required inputRef={naming} value={concept.name} maxLength={CONCEPT_NAME_LIMIT} className="-ml-1.5 min-w-0 flex-1 text-base font-medium md:text-base" onSave={value => update({ name: value })} />
            : <h3 className="min-w-0 flex-1 text-base font-medium break-words">{concept.name}</h3>}
          {editing && undecided && <div className="flex items-center gap-1">
            <Button type="button" size="sm" onClick={event => onShow({ kind: "choose", component, concept, openComments: openAbout(comments, conceptId) }, event.currentTarget)}>{t("Choose concept")}</Button>
            <MemberActionsMenu name={concept.name} actions={[{ label: "Remove", destructive: true, onSelect: trigger => onShow({ kind: "removeConcept", component, concept }, trigger) }]} />
          </div>}
        </div>
        {concept.chosen && concept.reason && <p className="text-sm break-words whitespace-pre-wrap"><span className="text-muted-foreground">{t("Chosen because")}</span> {concept.reason}</p>}
        {about}
        {(editing || link) && <div className="flex min-h-8 items-center text-sm">{cad}</div>}
      </div>
    </>}
    <ItemTable key={conceptId} items={items} editing={editing} canEdit={canEdit} onStage={(itemId, stage) => void change(current => ({ action: "setStage", componentId: current.id, itemId, stage }))} onChange={updateItem} onAdd={create => addItems(conceptId, create)} onPasteProblem={text => onShow({ kind: "rows", component, conceptId, text })}
      onRemove={id => change(current => conceptIn(current, conceptId).items.some(item => item.id === id) ? { action: "removeItem", ...target(current), conceptId, itemId: id } : null)} />
    <Feedback feedback={feedback} concepts={concepts} current={conceptId} members={members} />
  </div>;
}
