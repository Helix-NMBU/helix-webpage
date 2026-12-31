import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { PastedRows } from "./ComponentDialogs";
import { ChooseConcept, ConceptCards } from "./Concepts";
import {
  changesPlan, COMPONENT_DESCRIPTION_LIMIT, componentFields, ComponentInputError, componentPermissions, CONCEPT_NAME_LIMIT, conceptIsOpen, isUndecided, itemFields, MAX_CONCEPTS,
  type ComponentChange, type ComponentConcept, type ComponentFields, type ComponentItem, type ItemFields, type ProjectComponent,
} from "./components";
import { aboutConcepts, isOpen, type FeedbackComment } from "./feedback";
import { useOpenComments } from "./FeedbackCount";
import { FilesSection, type useComponentFiles } from "./FilesSection";
import { InlineField } from "./InlineField";
import { ItemTable } from "./ItemTable";
import type { NextStep } from "./next-step";
import type { useProjectComponents } from "./useProjectComponents";

type OpenDialog = { conceptId: string } & (
  | { kind: "rows"; text: string } | { kind: "choose" | "finish" | "removeConcept" | "delete" | "reopen" });

function Confirm({ title, text, action, safe, busy, onCancel, onConfirm }: { title: string; text: ReactNode; action: string; /** Nothing is lost. */ safe?: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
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
  if (!concept) throw new ComponentInputError("This subsystem or item was removed. Reload the subsystems.");
  return concept;
}

/** The pages of a component. Its design is the chosen concept. */
export const COMPONENT_VIEWS = ["concepts", "design", "production", "files"] as const;
export type ComponentView = typeof COMPONENT_VIEWS[number];

export interface ComponentDesign {
  component: ProjectComponent;
  conceptId: string;
  canEdit: boolean;
  /** Buttons for the top of the page. The one that is the next step stands out. */
  controls: (next: NextStep | null) => ReactNode;
  /** The cards for choosing which concept to show. */
  cards: ReactNode;
  /** The concept that is shown: its description, parts and files. */
  body: ReactNode;
  dialog: ReactNode;
}

/** The design part of a component's page. Null until it is loaded. */
export function useComponentDesign({ componentId, view, conceptAddress, record, files, comments, heading, onPlanChanged, onChosen, onDeleted }: {
  componentId: string; view: ComponentView; conceptAddress: (id: string) => string; record: ReturnType<typeof useProjectComponents>; files: ReturnType<typeof useComponentFiles>; comments: FeedbackComment[]; heading: RefObject<HTMLHeadingElement | null>;
  /** The steps follow the concepts and the finished design. */ onPlanChanged: () => void; /** The chosen concept is the design from now on. */ onChosen: () => void; onDeleted: () => void;
}): ComponentDesign | null {
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const notify = useNotify();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const [dialog, setDialog] = useState<OpenDialog>();
  const opener = useRef<HTMLElement | null>(null);
  const naming = useRef<HTMLTextAreaElement>(null);
  const [added, setAdded] = useState<string>();
  const openLabel = useOpenComments();
  const { data, busy } = record;
  const component = data?.components.find(item => item.id === componentId);
  const { concepts = [] } = component ?? {};
  const chosen = concepts.find(item => item.chosen);
  const concept = view === "design" && chosen || (concepts.find(item => item.id === params.get("concept")) ?? chosen ?? concepts[0]);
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
      if (!current) throw new ComponentInputError("This subsystem or item was removed. Reload the subsystems.");
      return made = create(current);
    });
    if (saved && made && (changesPlan(made) || ["deleteComponent", "setSupply"].includes((made as ComponentChange).action))) onPlanChanged();
    return saved;
  }
  const { name, readyAt, budget } = component;
  const { id: conceptId, description, items } = concept;
  const { canEdit } = componentPermissions(data, component);
  const several = concepts.length > 1, undecided = isUndecided(component);
  const designing = canEdit && !readyAt;
  const editing = canEdit && conceptIsOpen(component, concept);
  function show(next: OpenDialog, from: Element | null = document.activeElement) {
    opener.current = from instanceof HTMLElement ? from : null;
    setDialog(next);
  }
  async function submit(result: Promise<boolean>, done?: () => void) {
    if (await result) { done?.(); setDialog(undefined); }
  }
  /** The new concept opens with its name ready to be typed. */
  async function addConcept() {
    const id = crypto.randomUUID();
    if (!await change(current => ({ action: "addConcept", ...target(current), conceptId: id, name: `Concept ${current.concepts.length + 1}` }))) return;
    setAdded(id);
    void navigate(conceptAddress(id), { replace: true, state });
  }
  const mayAdd = designing && (!several || undecided) && concepts.length < MAX_CONCEPTS;
  const addItems = (to: string, create: () => ItemFields[]) => change(current => ({ action: "saveItems", ...target(current), conceptId: to, items: create().map(item => ({ id: crypto.randomUUID(), ...itemFields({ ...item }) })) }));
  const update = (fields: Partial<ComponentFields>) => change(current => ({ action: "updateComponent", ...target(current), conceptId, ...componentFields({ ...conceptIn(current, conceptId), ...fields }) }));
  const setReady = (ready: boolean) => change(current => !!current.readyAt === ready ? null : { action: "setReady", ...target(current), ready });
  /** What is missing is said before anybody is asked to confirm. The server checks the same. */
  function finish(trigger: HTMLButtonElement) {
    const missing = !items.length ? "Add what the subsystem needs before locking the design." : items.some(item => item.unitOre === null) ? "Add the missing prices before locking the design." : null;
    if (missing) notify(t("Could not save the subsystem"), t(missing), { variant: "error", href: null });
    else show({ kind: "finish", conceptId }, trigger);
  }
  // A reminder, which never stops the owners.
  const openComments = comments.filter(comment => isOpen(comment) && aboutConcepts(comment)).length;
  const updateItem = (id: string, edit: (item: ComponentItem) => ComponentItem) => change(current => {
    const item = conceptIn(current, conceptId).items.find(candidate => candidate.id === id);
    if (!item) throw new ComponentInputError("This subsystem or item was removed. Reload the subsystems.");
    return { action: "saveItems", ...target(current), conceptId, items: [{ id, ...itemFields({ ...edit(item) }) }] };
  });
  const changeable = canEdit && !budget;
  // Order status and part numbers stay with the items. The status of what is made does not.
  const started = component.items.some(({ source, part }) => source === "make" && part && part.stage !== "designed" && part.stage !== "ordered");
  const opens = (kind: "reopen" | "delete" | "removeConcept") => (trigger: HTMLButtonElement | null) => show({ kind, conceptId }, trigger);
  const actions: MemberAction[] = [
    ...(data.managesCatalog ? [{ label: "Edit name and owners", onSelect: () => navigate(`${vehicleCatalogPath}?subsystem=${component.subsystemId}`) }] : []),
    ...(designing && several && !undecided ? [{ label: "Reopen choice", onSelect: () => void change(current => ({ action: "reopenChoice", ...target(current) })) }] : []),
    ...(changeable && readyAt ? [{ label: "Unlock design", onSelect: started ? opens("reopen") : () => void setReady(false) }] : []),
    ...(changeable && !readyAt ? [{ label: "Delete", destructive: true, onSelect: opens("delete") }] : []),
  ];
  // The key keeps a draft from following along to another concept.
  const about = editing ? <InlineField key={`about-${conceptId}`} label={t("Description")} multiline placeholder={t("Add description…")} value={description} maxLength={COMPONENT_DESCRIPTION_LIMIT} className="-mx-1.5 w-[calc(100%+0.75rem)] leading-relaxed" onSave={value => update({ description: value })} />
    : description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{description}</p>;

  const subject = dialog && concepts.find(item => item.id === dialog.conceptId);
  return {
    component, conceptId, canEdit,
    controls: next => <>
      {view === "design" && designing && !undecided && <Button type="button" size="sm" data-next="finish" variant={next?.kind === "finish" ? "default" : "outline"} onClick={event => finish(event.currentTarget)}>{t("Lock design")}</Button>}
      {view === "concepts" && designing && undecided && <Button type="button" size="sm" data-next="choose" variant={next?.kind === "choose" ? "default" : "outline"} onClick={event => show({ kind: "choose", conceptId }, event.currentTarget)}>{t("Choose concept")}</Button>}
      {actions.length > 0 && <MemberActionsMenu name={name} actions={actions} />}
    </>,
    // While a component is designed there is always room for another idea.
    cards: <ConceptCards concepts={concepts} selected={conceptId} comments={comments} address={conceptAddress} onAdd={mayAdd ? () => void addConcept() : undefined} />,
    body: <>
      {!several && about}
      {several && <div className="space-y-1">
        <div className="flex min-h-8 items-center gap-3">
          {editing ? <InlineField key={conceptId} label={t("Concept name")} required inputRef={naming} value={concept.name} maxLength={CONCEPT_NAME_LIMIT} className="-ml-1.5 min-w-0 flex-1 text-base font-medium md:text-base" onSave={value => update({ name: value })} />
            : <h3 className="min-w-0 flex-1 text-base font-medium break-words">{concept.name}</h3>}
          {editing && undecided && <MemberActionsMenu name={concept.name} actions={[{ label: "Remove", destructive: true, onSelect: opens("removeConcept") }]} />}
        </div>
        {concept.chosen && concept.reason && <p className="text-sm break-words whitespace-pre-wrap"><span className="text-muted-foreground">{t("Chosen because")}</span> {concept.reason}</p>}
        {about}
      </div>}
      <ItemTable key={conceptId} items={items} editing={editing} ordering={view === "design" && !!readyAt && concept.chosen} canEdit={canEdit && view === "design"} onSupply={(itemId, supply, deliveryOn) => void change(current => ({ action: "setSupply", componentId: current.id, itemId, supply, deliveryOn }))} onStage={(itemId, stage) => void change(current => ({ action: "setStage", componentId: current.id, itemId, stage }))} onChange={updateItem} onAdd={create => addItems(conceptId, create)} onPasteProblem={text => show({ kind: "rows", conceptId, text })}
        onRemove={id => change(current => conceptIn(current, conceptId).items.some(item => item.id === id) ? { action: "removeItem", ...target(current), conceptId, itemId: id } : null)} />
      <FilesSection record={files} conceptId={conceptId} items={items} canEdit={canEdit && (concept.chosen || undecided)} />
    </>,
    dialog: <Dialog open={!!dialog} onOpenChange={open => { if (!open && !busy) setDialog(undefined); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={event => {
        event.preventDefault();
        (opener.current?.isConnected ? opener.current : heading.current)?.focus();
      }}>
        {!dialog ? null : dialog.kind === "rows" ? <PastedRows initial={dialog.text} busy={busy} onSave={rows => void submit(addItems(dialog.conceptId, () => rows))} />
          : dialog.kind === "choose" ? <ChooseConcept concepts={concepts} selected={dialog.conceptId} comments={comments} busy={busy}
            onChoose={(id, reason) => void submit(change(current => ({ action: "chooseConcept", ...target(current), conceptId: id, reason })), onChosen)} />
          : dialog.kind === "finish" ? <Confirm title={t("Lock design?")} text={<>{t("Its parts join the car and can be ordered. Unlock it to change the design.")}{openComments > 0 && <span className="mt-2 block font-medium text-foreground">{openLabel(openComments)}</span>}</>} action={t("Lock design")} safe busy={busy} onCancel={() => setDialog(undefined)} onConfirm={() => void submit(setReady(true))} />
          : dialog.kind === "removeConcept" ? subject && <Confirm title={t("Remove {name}?", { name: subject.name })} text={t("Its items are deleted too.")} action={t("Remove")} busy={busy} onCancel={() => setDialog(undefined)}
            onConfirm={() => void submit(change(current => ({ action: "removeConcept", ...target(current), conceptId: dialog.conceptId })))} />
          : dialog.kind === "reopen" ? <Confirm title={t("Unlock the design of {name}?", { name })} text={t("The status of made parts is lost.")} action={t("Unlock design")} busy={busy}
            onCancel={() => setDialog(undefined)} onConfirm={() => void submit(setReady(false))} />
          : <Confirm title={t("Delete {name}?", { name })} text={t("Its items, notes, feedback and the steps nobody has started are deleted too.")} action={t("Delete")} busy={busy}
            onCancel={() => setDialog(undefined)} onConfirm={() => void submit(change(current => ({ action: "deleteComponent", ...target(current) })), onDeleted)} />}
      </DialogContent>
    </Dialog>,
  };
}
