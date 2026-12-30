import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import type { ProjectWorkspace } from "../ProjectManagement/types";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { chosenConcept, readLocalComponents, type SavedComponent } from "./component-storage";
import { readLocalFeedback } from "./feedback-storage";
import { readLocalFiles } from "./files-storage";
import { parseLastYearChange, type LastYear, type LastYearRepository, type PreviousDesign } from "./last-year";
import { localNotes, saveLocalNotes } from "./last-year-storage";
import { localSubsystems } from "./local-catalog";
import { openLocalFeedback } from "./local-feedback";

/** The latest earlier season where the same subsystem got a chosen concept. The database follows the same rule. */
function previousDesign(workspace: ProjectWorkspace, component: SavedComponent): PreviousDesign | null {
  const seasons = createLocalProjectRepository().projectSeasons();
  const [latest] = readLocalComponents().flatMap((item, position) => {
    const season = seasons[item.projectId], concept = chosenConcept(item);
    return item.subsystemId === component.subsystemId && concept && season && season < workspace.season ? [{ item, concept, season, position }] : [];
  }).sort((a, b) => b.season.localeCompare(a.season) || Number(!a.item.readyAt) - Number(!b.item.readyAt) || b.position - a.position);
  if (!latest) return null;
  const { item, season, concept: { id, name, description, reason, items } } = latest;
  return {
    season, concept: name, description, reason, owners: localSubsystems({ ...workspace, season }).owners(item.subsystemId).map(owner => owner.name),
    items: items.map(({ revisionId: _, placementId: __, ...rest }) => rest),
    files: readLocalFiles(item).files.filter(file => file.conceptId === id).map(({ conceptId: _, ...file }) => file),
    comments: (readLocalFeedback()[item.id] ?? []).filter(comment => comment.conceptId === null || comment.conceptId === id)
      .map(comment => ({ id: comment.id, body: comment.body, event: comment.event, answer: comment.resolved?.answer ?? "" })),
  };
}

function read(componentId: string): LastYear {
  const { workspace, component, access } = openLocalFeedback(componentId);
  return { canEdit: access === "manage", ...localNotes(componentId), previous: previousDesign(workspace, component) };
}

export const localLastYear: LastYearRepository = {
  async load(componentId) { return read(componentId); },
  async change(componentId, input) {
    const { notes, link, expectedRevision } = parseLastYearChange(input);
    if (!read(componentId).canEdit) throw new ProjectRequestError("Only the owners and project leads can edit this.", 403);
    if (localNotes(componentId).revision !== expectedRevision) throw new ProjectRequestError("Somebody else changed this. Check the latest version.", 409);
    saveLocalNotes(componentId, { notes, link, revision: expectedRevision + 1 });
    return read(componentId);
  },
};
