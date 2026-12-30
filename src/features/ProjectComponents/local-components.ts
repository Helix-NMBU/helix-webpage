import { loadLocalBom } from "../Bom/local-repository";
import { readLocalProjectLinks, saveLocalBom, saveLocalProjectLinks } from "../Bom/local-storage";
import { BomError, placementQuantities } from "../Bom/model";
import { localStockMovements } from "../Bom/stock/storage";
import { localPlacementSupply } from "../Bom/supply/local-read";
import { localSupply } from "../Bom/supply/storage";
import type { BomWorkspace } from "../Bom/types";
import { createLocalProjectBudgetRepository, localBudgetEntryStage } from "../Finance/project-budget-local";
import { formatOre } from "../Finance/money";
import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { canManageVehicleCatalog } from "../VehicleCatalog/access";
import { followLocalComponent, localSchedule, removeLocalPlan } from "../Schedule/local-schedule";
import { canPlan } from "../Schedule/schedule";
import { addItemsToBom, removeItemsFromBom } from "./bom-transfer";
import { localOpenFeedback, saveLocalFeedback } from "./feedback-storage";
import { saveLocalNotes } from "./last-year-storage";
import { removeLocalFiles } from "./files-storage";
import { localProjectAccess, localSubsystems } from "./local-catalog";
import { localFiles } from "./local-files";
import { localLastYear } from "./local-last-year";
import { nextStep } from "./next-step";
import { chosenConcept, chosenItems, newConcept, readLocalComponents, saveLocalComponents, type SavedComponent } from "./component-storage";
import {
  changesPlan, componentPermissions, componentTotals, isUndecided, MAX_COMPONENT_ITEMS, MAX_CONCEPTS, parseComponentChange, placedParts,
  type ComponentBudgetChoice, type ComponentChange, type ComponentConcept, type ComponentsRepository, type ItemPart, type ProjectComponent, type ProjectComponents,
} from "./components";

const fail = (message: string, status: number): never => { throw new ProjectRequestError(message, status); };

const budgetStage = ({ entryId, extraEntryId }: SavedComponent) => localBudgetEntryStage(entryId) ?? localBudgetEntryStage(extraEntryId);

/** Reads where parts stand. A part that was removed from the bill of materials gives null. */
function parts(bom: BomWorkspace) {
  const supply = localPlacementSupply(bom);
  return (placementId?: string): ItemPart | null => {
    const placement = bom.placements.find(item => item.id === placementId);
    const revision = bom.revisions.find(item => item.id === placement?.revisionId);
    if (!placement || !revision) return null;
    const { committed = 0, received = 0 } = supply[placement.id] ?? {};
    return {
      placementId: placement.id, buildId: placement.buildId, number: revision.partNumber, revision: revision.revision, stage: bom.stages[placement.id] ?? "designed",
      required: placementQuantities(bom, placement.buildId).get(placement.id)!, committed, received,
    };
  };
}

/** Loading the workspace rechecks the dedicated loopback mode and which projects the viewer can open. */
async function open(projectId: string) {
  const workspace = await createLocalProjectRepository().load();
  const project = workspace.projects.find(item => item.id === projectId) ?? fail("You do not have access to these components.", 403);
  const { access } = localProjectAccess(workspace, project);
  const catalog = localSubsystems(workspace);
  const { workspace: bom } = await loadLocalBom();
  const managesCatalog = canManageVehicleCatalog({ viewerId: workspace.viewerId, departments: workspace.departments, canManageProjects: workspace.canManage });
  const view = (saved: SavedComponent[], current = bom): ProjectComponents => {
    const part = parts(current);
    const components = saved.filter(item => item.projectId === projectId);
    return {
      projectId, viewerId: workspace.viewerId, access, closed: false, managesCatalog, builds: current.builds, choices: catalog.choices(projectId, access, components.map(item => item.subsystemId)),
      components: components.map(item => {
        const { id, subsystemId, readyAt, revision } = item;
        const concepts = item.concepts.map(({ stepId: _, items, ...concept }): ComponentConcept =>
          ({ ...concept, items: items.map(({ placementId, revisionId = null, ...rest }) => ({ ...rest, revisionId, part: part(placementId) })) }));
        const { description = "", link = null, items = [] } = concepts.find(concept => concept.chosen) ?? {};
        return { id, subsystemId, readyAt, revision, concepts, description, link, items, name: catalog.name(subsystemId), owners: catalog.owners(subsystemId), budget: budgetStage(item) };
      }),
    };
  };
  return { view, bom };
}

type BomComponentChange = Extract<ComponentChange, { action: "addToBom" | "removeFromBom" | "setStage" }>;
/** Returns the new bill of materials, after the same checks as the server. */
function changeBom(before: BomWorkspace, projectId: string, saved: SavedComponent, component: ProjectComponent, change: BomComponentChange): BomWorkspace {
  if (change.action === "setStage") {
    const { part } = component.items.find(item => item.id === change.itemId) ?? {};
    if (!part) return fail("This component or item was removed. Reload the components.", 404);
    return { ...before, stages: { ...before.stages, [part.placementId]: change.stage } };
  }
  const links = readLocalProjectLinks(before.season);
  const { placementIds = [], linkVersion = 0, byTask = {} } = links[projectId] ?? {};
  if (change.action === "addToBom") {
    if (!component.readyAt) fail("Finish the design first.", 409);
    const { bom, items, placements } = addItemsToBom(before, component, change.buildId, change.itemIds);
    const added = new Map(items.map(({ itemId, ...part }) => [itemId, part]));
    const concept = chosenConcept(saved)!;
    concept.items = concept.items.map(item => ({ ...item, ...added.get(item.id) }));
    saveLocalProjectLinks(before.season, { ...links, [projectId]: { byTask, linkVersion: linkVersion + 1, placementIds: [...placementIds, ...placements.map(item => item.id)] } });
    return bom;
  }
  const { bom, placementIds: removed } = removeItemsFromBom(before, component);
  if (Object.values(byTask).flat().some(id => removed.includes(id))) fail("Unlink this placement from its tasks first.", 409);
  if (localSupply(before.season).some(item => removed.includes(item.placementId) && (item.binding || item.allocations.length))) fail("Settle outstanding supply and unlink the budget entry first.", 409);
  const moved = before.builds.flatMap(build => localStockMovements(before.season, build.id)).some(item => item.placementId && removed.includes(item.placementId));
  const elsewhere = Object.entries(links).some(([id, link]) => id !== projectId && link.placementIds.some(placement => removed.includes(placement)));
  if (moved || elsewhere) fail("This item has linked records. Check its references before saving.", 409);
  saveLocalProjectLinks(before.season, { ...links, [projectId]: { byTask, linkVersion: linkVersion + 1, placementIds: placementIds.filter(id => !removed.includes(id)) } });
  return bom;
}

async function addToBudget(projectId: string, saved: SavedComponent[], names: Map<string, string>, choices: ComponentBudgetChoice[]) {
  const budgets = createLocalProjectBudgetRepository();
  const budget = (await budgets.load({ projectId })).budgets[0] ?? fail("Create the project budget before adding components.", 409);
  if (budget.pendingStage !== "draft") fail("The budget is not open for editing.", 409);
  async function addEntry(description: string, total: bigint, systemId: string, ordinaryPriority: ComponentBudgetChoice["priority"]) {
    const before = await budgets.detail(budget.id);
    const known = new Set(before.pendingVersion?.entries.map(entry => entry.entryId));
    await budgets.mutate({ action: "saveProjectBudgetEntry", requestId: crypto.randomUUID(), projectBudgetId: budget.id, expectedRevision: before.revision,
      entry: { systemId, ordinaryPriority, category: "material", reuseStatus: "new", status: "planned", description, plannedNok: formatOre(total) } });
    return (await budgets.detail(budget.id)).pendingVersion?.entries.find(entry => !known.has(entry.entryId))?.entryId;
  }
  for (const { componentId, expectedRevision, systemId, priority, extraPriority } of choices) {
    const component = saved.find(item => item.id === componentId && item.projectId === projectId) ?? fail("This component or item was removed. Reload the components.", 404);
    if (component.revision !== expectedRevision || !component.readyAt || budgetStage(component)) fail("Someone else changed this component. Check the latest version and try again.", 409);
    const items = chosenItems(component), totals = componentTotals(items);
    const name = names.get(componentId)!;
    component.entryId = items.some(item => !item.extra) ? await addEntry(name, totals.expected, systemId, priority) : undefined;
    component.extraEntryId = totals.hasExtra ? await addEntry(`${name}: possible extra`, totals.extra, systemId, extraPriority) : undefined;
    component.revision++;
  }
}

type ConceptChange = Extract<ComponentChange, { action: "updateComponent" | "saveItems" | "removeItem" | "addConcept" | "removeConcept" | "chooseConcept" | "reopenChoice" }>;
/** Changes the concepts of a component that is still being designed, after the same checks as the server. */
function changeConcept(component: SavedComponent, change: ConceptChange) {
  const { concepts } = component;
  const decided = concepts.length > 1 && !isUndecided(component);
  if (change.action === "reopenChoice") {
    if (!decided) fail("This component or item was removed. Reload the components.", 404);
    for (const concept of concepts) concept.chosen = false;
    return;
  }
  const concept = concepts.find(item => item.id === change.conceptId);
  if (decided && (!concept?.chosen || change.action === "removeConcept" || change.action === "chooseConcept")) fail("A concept is already chosen. Reopen the choice first.", 409);
  if (change.action === "addConcept") {
    if (concepts.length >= MAX_CONCEPTS) fail("This list is full.", 400);
    component.concepts = [...concepts.map(item => ({ ...item, chosen: false, name: item.name || "Concept 1" })), newConcept(change.conceptId, { name: change.name })];
    return;
  }
  if (!concept) return fail("This component or item was removed. Reload the components.", 404);
  switch (change.action) {
    case "updateComponent": Object.assign(concept, { description: change.description, link: change.link, name: change.name || concept.name }); break;
    case "removeItem": concept.items = concept.items.filter(item => item.id !== change.itemId); break;
    case "saveItems": {
      const changed = new Map(change.items.map(item => [item.id, item]));
      const existing = concept.items.map(item => ({ ...item, ...changed.get(item.id) }));
      const known = new Set(existing.map(item => item.id));
      concept.items = [...existing, ...change.items.filter(item => !known.has(item.id))];
      if (concept.items.length > MAX_COMPONENT_ITEMS) fail("This list is full.", 400);
      break;
    }
    case "removeConcept":
      if (concepts.length < 2) fail("This component or item was removed. Reload the components.", 404);
      component.concepts = concepts.filter(item => item !== concept);
      // One concept leaves nothing to choose between.
      if (component.concepts.length === 1) component.concepts[0].chosen = true;
      break;
    case "chooseConcept":
      if (concepts.length < 2) fail("This component or item was removed. Reload the components.", 404);
      Object.assign(concept, { chosen: true, reason: change.reason });
  }
}

async function save(projectId: string, change: ComponentChange) {
  const { view, bom } = await open(projectId);
  const saved = readLocalComponents();
  const scope = view(saved);
  if (change.action === "addToBudget") {
    await addToBudget(projectId, saved, new Map(scope.components.map(item => [item.id, item.name])), change.components);
    saveLocalComponents(saved);
    return view(saved);
  }
  if (scope.access === "view") fail("You cannot make this change to the component.", 403);
  const component = saved.find(item => item.id === change.componentId && item.projectId === projectId);
  if (change.action !== "createComponent") {
    if (!component) return fail("This component or item was removed. Reload the components.", 404);
    const shown = scope.components.find(item => item.id === component.id)!;
    const { canEdit, canBuild } = componentPermissions(scope, shown);
    if (!(change.action === "addToBom" || change.action === "removeFromBom" ? canBuild : canEdit)) fail("You cannot make this change to the component.", 403);
    if (change.action !== "setStage" && component.revision !== change.expectedRevision) fail("Someone else changed this component. Check the latest version and try again.", 409);
    if (component.readyAt && ["saveItems", "removeItem", "updateComponent", "addConcept", "removeConcept", "chooseConcept", "reopenChoice"].includes(change.action)) fail("The design is finished. Reopen it before changing it.", 409);
    if ((change.action === "setReady" || change.action === "deleteComponent") && budgetStage(component))
      fail("This component is in the project budget. The project lead must remove it there first.", 409);
    if ((change.action === "setReady" || change.action === "deleteComponent") && placedParts(shown).length)
      fail("This component is in the bill of materials. Remove it there first.", 409);
    if (change.action === "addToBom" || change.action === "removeFromBom" || change.action === "setStage") {
      if (change.action !== "setStage") component.revision++;
      try {
        const next = changeBom(bom, projectId, component, shown, change);
        saveLocalBom(next);
        saveLocalComponents(saved);
        return view(saved, next);
      } catch (error) {
        if (error instanceof BomError) return fail(error.message, error.status);
        throw error;
      }
    }
    component.revision++;
  }
  // The same steps as the server, before the change.
  const before = component && structuredClone(component);
  if (change.action === "createComponent") {
    const { componentId, subsystemId } = change;
    if (scope.components.some(item => item.subsystemId === subsystemId)) fail("This component is already in the project.", 409);
    if (!scope.choices.some(item => item.id === subsystemId)) fail("You cannot add this component. Reload the components.", 400);
    saved.push({ id: componentId, projectId, subsystemId, readyAt: null, revision: 1, concepts: [newConcept(crypto.randomUUID(), { chosen: true })] });
  } else if (component && change.action === "deleteComponent") {
    saved.splice(saved.indexOf(component), 1);
    saveLocalFeedback(component.id, []);
    saveLocalNotes(component.id);
    removeLocalFiles(component.id);
    if (component.milestoneId) removeLocalPlan(component.milestoneId);
  } else if (component && change.action === "setReady") {
    const items = chosenItems(component);
    if (change.ready && isUndecided(component)) fail("Choose a concept first.", 409);
    if (change.ready && !items.length) fail("Add what the component needs before finishing the design.", 400);
    if (change.ready && items.some(item => item.unitOre === null)) fail("Add the missing prices before finishing the design.", 400);
    component.readyAt = change.ready ? new Date().toISOString() : null;
  } else if (component && change.action !== "deleteComponent" && change.action !== "setReady") changeConcept(component, change);
  saveLocalComponents(saved);
  if (changesPlan(change)) await followLocalComponent(change.componentId, before);
  return view(readLocalComponents());
}

async function localNextStep({ id, projectId }: SavedComponent) {
  const [{ view }, schedule, lastYear, files] = await Promise.all([open(projectId), localSchedule.load(), localLastYear.load(id), localFiles.load(id)]);
  const { components, builds } = view(readLocalComponents());
  const component = components.find(item => item.id === id), scheduled = schedule.components.find(item => item.id === id);
  return component && scheduled && canPlan(schedule, scheduled) ? nextStep({ component, scheduled, steps: schedule.steps, lastYear, files, hasBuild: builds.length > 0 }) : null;
}

export const localComponents: ComponentsRepository = {
  async load(projectId) { return (await open(projectId)).view(readLocalComponents()); },
  async change(projectId, input) {
    const change = parseComponentChange(input);
    // Other tabs change the bill of materials and the tasks under the same lock.
    return changesPlan(change) || ["addToBom", "removeFromBom", "setStage", "deleteComponent"].includes(change.action)
      ? navigator.locks.request("helix-local-bom", () => save(projectId, change)) : save(projectId, change);
  },
  async mine() {
    const workspace = await createLocalProjectRepository().load();
    const { projects, viewerId } = workspace;
    const catalog = localSubsystems(workspace);
    const part = parts((await loadLocalBom()).workspace);
    const names = new Map(projects.map(project => [project.id, project.name]));
    const own = readLocalComponents().filter(item => names.has(item.projectId) && catalog.ownerIds(item.subsystemId).includes(viewerId));
    const next = new Map(await Promise.all(own.map(async item => [item.id, await localNextStep(item)] as const)));
    return own.map(item => ({ id: item.id, name: catalog.name(item.subsystemId), projectId: item.projectId, projectName: names.get(item.projectId)!, readyAt: item.readyAt, openFeedback: localOpenFeedback(item.id),
      parts: chosenItems(item).flatMap(({ placementId }) => part(placementId) ?? []), next: next.get(item.id) ?? null }))
      .sort((a, b) => Number(!!a.readyAt) - Number(!!b.readyAt) || a.projectName.localeCompare(b.projectName));
  },
};
