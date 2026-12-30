import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { AddToBom, PastedRows } from "./ComponentDialogs";
import { ChooseConcept, ConceptTable } from "./Concepts";
import {
  changesPlan, COMPONENT_DESCRIPTION_LIMIT, componentFields, ComponentInputError, componentPermissions, CONCEPT_NAME_LIMIT, conceptIsOpen, isUndecided, itemFields, MAX_CONCEPTS, placedParts,
  type ComponentChange, type ComponentConcept, type ComponentFields, type ComponentItem, type ItemFields, type ProjectComponent,
} from "./components";
import { isOpen, openAbout, type FeedbackComment } from "./feedback";
import { useOpenComments } from "./FeedbackCount";
import { FilesSection, type useComponentFiles } from "./FilesSection";
import { InlineField } from "./InlineField";
import { ItemTable } from "./ItemTable";
import type { NextStep } from "./next-step";
import type { useProjectComponents } from "./useProjectComponents";

type OpenDialog = { conceptId: string } & (
  | { kind: "rows"; text: string } | { kind: "choose" | "finish"; openComments: number } | { kind: "removeConcept" | "delete" | "bom" | "leaveBom" });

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

export interface ComponentDesign {
  component: ProjectComponent;
  conceptId: string;
  canEdit: boolean;
  /** Whether finished parts can be added to a car build by this member. */
  canPlace: boolean;
  /** Buttons for the top of the page. The one that is the next step stands out. */
  controls: (next: NextStep | null) => ReactNode;
  /** The description of the only concept. */
  about: ReactNode;
  sections: ReactNode;
  dialog: ReactNode;
  openConcept: (id: string) => void;
  addToBom: (trigger: HTMLButtonElement | null) => void;
}

/** The design part of a component's page. Null until it is loaded. */
export function useComponentDesign({ componentId, record, files, comments, heading, onPlanChanged, onDeleted }: {
  componentId: string; record: ReturnType<typeof useProjectComponents>; files: ReturnType<typeof useComponentFiles>; comments: FeedbackComment[]; heading: RefObject<HTMLHeadingElement | null>;
  /** The steps follow the concepts and the finished design. */ onPlanChanged: () => void; onDeleted: () => void;
}): ComponentDesign | null {
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState<OpenDialog>();
  const opener = useRef<HTMLElement | null>(null);
  const naming = useRef<HTMLTextAreaElement>(null);
  const [added, setAdded] = useState<string>();
  const openLabel = useOpenComments();
  const { data, busy } = record;
  const component = data?.components.find(item => item.id === componentId);
  const { concepts = [] } = component ?? {};
  const concept = concepts.find(item => item.id === params.get("concept")) ?? concepts.find(item => item.chosen) ?? concepts[0];
  const shown = concept?.id;
  useEffect(() => {
    if (!added || added !== shown) return;
    setAdded(undefined);
    naming.current?.focus();
    naming.current?.select();
  }, [added, shown]);
  if (!data || !component || !concept) return null;

  /** Builds the change from the latest version, so one field never brings back an older value of another. */
  async function change(create: (component: ProjectComponent) => ComponentChange | null) {
    let made: ComponentChange | null = null;
    const saved = await record.save(latest => {
      const current = latest.components.find(item => item.id === componentId);
      if (!current) throw new ComponentInputError("This component or item was removed. Reload the components.");
      return made = create(current);
    });
    if (saved && made && (changesPlan(made) || (made as ComponentChange).action === "deleteComponent")) onPlanChanged();
    return saved;
  }
  const { name, items: chosenItems, readyAt, budget } = component;
  const { id: conceptId, description, items } = concept;
  const { canEdit, canBuild } = componentPermissions(data, component);
  const several = concepts.length > 1, undecided = isUndecided(component);
  const designing = canEdit && !readyAt;
  const editing = canEdit && conceptIsOpen(component, concept);
  const conceptAddress = (id: string) => { const next = new URLSearchParams(params); next.set("concept", id); return `?${next}`; };
  const openConcept = (id: string) => setParams(new URLSearchParams(conceptAddress(id)), { replace: true, state });
  function show(next: OpenDialog, from: Element | null = document.activeElement) {
    opener.current = from instanceof HTMLElement ? from : null;
    setDialog(next);
  }
  async function submit(result: Promise<boolean>, done?: () => void) {
    if (await result) { setDialog(undefined); done?.(); }
  }
  /** The new concept opens with its name ready to be typed. */
  async function addConcept() {
    const id = crypto.randomUUID();
    if (!await change(current => ({ action: "addConcept", ...target(current), conceptId: id, name: `Concept ${current.concepts.length + 1}` }))) return;
    setAdded(id);
    openConcept(id);
  }
  const mayAdd = designing && (!several || undecided) && concepts.length < MAX_CONCEPTS;
  const addItems = (to: string, create: () => ItemFields[]) => change(current => ({ action: "saveItems", ...target(current), conceptId: to, items: create().map(item => ({ id: crypto.randomUUID(), ...itemFields({ ...item }) })) }));
  const update = (fields: Partial<ComponentFields>) => change(current => ({ action: "updateComponent", ...target(current), conceptId, ...componentFields({ ...conceptIn(current, conceptId), ...fields }) }));
  const setReady = (ready: boolean) => change(current => !!current.readyAt === ready ? null : { action: "setReady", ...target(current), ready });
  /** Open comments are a reminder, and never stop the owners. */
  function finish(trigger: HTMLButtonElement) {
    const openComments = comments.filter(isOpen).length;
    if (openComments) show({ kind: "finish", conceptId, openComments }, trigger); else void setReady(true);
  }
  const updateItem = (id: string, edit: (item: ComponentItem) => ComponentItem) => change(current => {
    const item = conceptIn(current, conceptId).items.find(candidate => candidate.id === id);
    if (!item) throw new ComponentInputError("This component or item was removed. Reload the components.");
    return { action: "saveItems", ...target(current), conceptId, items: [{ id, ...itemFields({ ...edit(item) }) }] };
  });
  const placed = placedParts(component).length, hasBuild = data.builds.length > 0;
  const waiting = canBuild && !!readyAt && placed < chosenItems.length;
  const changeable = canEdit && !budget && !placed;
  const addToBom = (trigger: HTMLButtonElement | null) => show({ kind: "bom", conceptId }, trigger);
  const opens = (kind: "leaveBom" | "delete" | "removeConcept") => (trigger: HTMLButtonElement | null) => show({ kind, conceptId }, trigger);
  const actions: MemberAction[] = [
    ...(data.managesCatalog ? [{ label: "Edit name and owners", onSelect: () => navigate(`${vehicleCatalogPath}?subsystem=${component.subsystemId}`) }] : []),
    ...(waiting && placed && hasBuild ? [{ label: "Add more parts", onSelect: addToBom }] : []),
    ...(mayAdd && !several ? [{ label: "Explore another concept", onSelect: () => void addConcept() }] : []),
    ...(designing && several && !undecided ? [{ label: "Reopen choice", onSelect: () => void change(current => ({ action: "reopenChoice", ...target(current) })) }] : []),
    ...(changeable && readyAt ? [{ label: "Reopen design", onSelect: () => void setReady(false) }] : []),
    ...(canBuild && placed ? [{ label: "Remove from bill of materials", destructive: true, onSelect: opens("leaveBom") }] : []),
    ...(changeable ? [{ label: "Delete", destructive: true, onSelect: opens("delete") }] : []),
  ];
  // The key keeps a draft from following along to another concept.
  const about = editing ? <InlineField key={`about-${conceptId}`} label={t("Description")} multiline placeholder={t("Add description…")} value={description} maxLength={COMPONENT_DESCRIPTION_LIMIT} className="-mx-1.5 w-[calc(100%+0.75rem)] leading-relaxed" onSave={value => update({ description: value })} />
    : description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{description}</p>;

  const subject = dialog && concepts.find(item => item.id === dialog.conceptId);
  return {
    component, conceptId, canEdit, canPlace: canBuild && hasBuild, openConcept, addToBom,
    about: !several && about,
    controls: next => <>
      {waiting && !placed && (hasBuild ? <Button type="button" size="sm" onClick={event => addToBom(event.currentTarget)}>{t("Add to bill of materials")}</Button>
        : data.managesCatalog ? <Button asChild size="sm" variant="outline"><Link to="/production/bom">{t("Create a car build")}</Link></Button>
          : <span className="px-2 text-sm text-muted-foreground">{t("Waiting for a car build")}</span>)}
      {designing && !undecided && <Button type="button" size="sm" variant={next?.kind === "finish" ? "default" : "outline"} onClick={event => finish(event.currentTarget)}>{t("Finish design")}</Button>}
      {actions.length > 0 && <MemberActionsMenu name={name} actions={actions} />}
    </>,
    sections: <>
      {several && <>
        <ConceptTable concepts={concepts} selected={conceptId} address={conceptAddress} onAdd={mayAdd ? () => void addConcept() : undefined} />
        <div className="space-y-1">
          <div className="flex min-h-8 items-center gap-3">
            {editing ? <InlineField key={conceptId} label={t("Concept name")} required inputRef={naming} value={concept.name} maxLength={CONCEPT_NAME_LIMIT} className="-ml-1.5 min-w-0 flex-1 text-base font-medium md:text-base" onSave={value => update({ name: value })} />
              : <h3 className="min-w-0 flex-1 text-base font-medium break-words">{concept.name}</h3>}
            {editing && undecided && <div className="flex items-center gap-1">
              <Button type="button" size="sm" variant="outline" data-next="choose" onClick={event => show({ kind: "choose", conceptId, openComments: openAbout(comments, conceptId) }, event.currentTarget)}>{t("Choose concept")}</Button>
              <MemberActionsMenu name={concept.name} actions={[{ label: "Remove", destructive: true, onSelect: opens("removeConcept") }]} />
            </div>}
          </div>
          {concept.chosen && concept.reason && <p className="text-sm break-words whitespace-pre-wrap"><span className="text-muted-foreground">{t("Chosen because")}</span> {concept.reason}</p>}
          {about}
        </div>
      </>}
      <ItemTable key={conceptId} items={items} editing={editing} canEdit={canEdit} onStage={(itemId, stage) => void change(current => ({ action: "setStage", componentId: current.id, itemId, stage }))} onChange={updateItem} onAdd={create => addItems(conceptId, create)} onPasteProblem={text => show({ kind: "rows", conceptId, text })}
        onRemove={id => change(current => conceptIn(current, conceptId).items.some(item => item.id === id) ? { action: "removeItem", ...target(current), conceptId, itemId: id } : null)} />
      <FilesSection record={files} conceptId={conceptId} items={items} canEdit={canEdit && (concept.chosen || undecided)} />
    </>,
    dialog: <Dialog open={!!dialog} onOpenChange={open => { if (!open && !busy) setDialog(undefined); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={event => {
        event.preventDefault();
        (opener.current?.isConnected ? opener.current : heading.current)?.focus();
      }}>
        {!dialog ? null : dialog.kind === "rows" ? <PastedRows initial={dialog.text} busy={busy} onSave={rows => void submit(addItems(dialog.conceptId, () => rows))} />
          : dialog.kind === "choose" ? subject && <ChooseConcept concept={subject} openComments={dialog.openComments} busy={busy}
            onChoose={reason => void submit(change(current => ({ action: "chooseConcept", ...target(current), conceptId: dialog.conceptId, reason })))} />
          : dialog.kind === "finish" ? <Confirm title={t("Finish design?")} text={openLabel(dialog.openComments)} action={t("Finish design")} safe busy={busy} onCancel={() => setDialog(undefined)} onConfirm={() => void submit(setReady(true))} />
          : dialog.kind === "removeConcept" ? subject && <Confirm title={t("Remove {name}?", { name: subject.name })} text={t("Its items are deleted too.")} action={t("Remove")} busy={busy} onCancel={() => setDialog(undefined)}
            onConfirm={() => void submit(change(current => ({ action: "removeConcept", ...target(current), conceptId: dialog.conceptId })))} />
          : dialog.kind === "bom" ? <AddToBom items={chosenItems.filter(item => !item.part)} builds={data.builds} busy={busy}
            onAdd={(buildId, itemIds) => void submit(change(current => ({ action: "addToBom", ...target(current), buildId, itemIds })))} />
          : dialog.kind === "leaveBom" ? <Confirm title={t("Remove {name} from the bill of materials?", { name })} text={t("Part numbers are kept, but the statuses are lost.")} action={t("Remove")} busy={busy}
            onCancel={() => setDialog(undefined)} onConfirm={() => void submit(change(current => ({ action: "removeFromBom", ...target(current) })))} />
          : <Confirm title={t("Delete {name}?", { name })} text={t("Its items, notes, feedback and the steps nobody has started are deleted too.")} action={t("Delete")} busy={busy}
            onCancel={() => setDialog(undefined)} onConfirm={() => void submit(change(current => ({ action: "deleteComponent", ...target(current) })), onDeleted)} />}
      </DialogContent>
    </Dialog>,
  };
}
