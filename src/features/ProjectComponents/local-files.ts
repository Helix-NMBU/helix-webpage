import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { readLocalComponents } from "./component-storage";
import { isUndecided } from "./components";
import { MAX_COMPONENT_FILES, parseFilesChange, type ComponentFilesChange, type ComponentFilesRepository } from "./files";
import { readLocalFiles, saveLocalFiles } from "./files-storage";
import { localProjectAccess, localSubsystems } from "./local-catalog";

const fail = (message: string, status: number): never => { throw new ProjectRequestError(message, status); };

/** Loading the workspace rechecks the dedicated loopback mode and which projects the viewer can open. */
async function open(componentId: string) {
  const workspace = await createLocalProjectRepository().load();
  const component = readLocalComponents().find(item => item.id === componentId);
  const project = workspace.projects.find(item => item.id === component?.projectId);
  if (!component || !project) return fail("You do not have access to these files.", 403);
  const { access } = localProjectAccess(workspace, project);
  const canEdit = access === "manage" || access === "member" && localSubsystems(workspace).ownerIds(component.subsystemId).includes(workspace.viewerId);
  return { component, canEdit };
}

async function save(componentId: string, change: ComponentFilesChange) {
  const { component, canEdit } = await open(componentId);
  if (!canEdit) fail("You cannot change the files of this subsystem.", 403);
  const { conceptId } = change;
  const concept = component.concepts.find(item => item.id === conceptId) ?? fail("This file or concept was removed. Reload the page.", 404);
  if (!concept.chosen && !isUndecided(component)) fail("A concept is already chosen. Reopen the choice first.", 409);
  const { files, notNeeded } = readLocalFiles(component);
  if (change.action === "removeFile") {
    if (!files.some(file => file.id === change.fileId && file.conceptId === conceptId)) fail("This file or concept was removed. Reload the page.", 404);
    return saveLocalFiles(componentId, { files: files.filter(file => file.id !== change.fileId), notNeeded });
  }
  const { kind } = change;
  const own = files.filter(file => file.conceptId === conceptId);
  const others = notNeeded.filter(item => item.conceptId !== conceptId || item.kind !== kind);
  if (change.action === "attachFile") {
    if (own.some(file => file.url === change.url)) fail("This file is already attached.", 409);
    if (own.length >= MAX_COMPONENT_FILES) fail("This list is full.", 400);
    return saveLocalFiles(componentId, { files: [...files, { id: crypto.randomUUID(), conceptId, kind, title: change.title, url: change.url }], notNeeded: others });
  }
  if (!change.needed && own.some(file => file.kind === kind)) fail("Someone added a file here. Remove it first.", 409);
  saveLocalFiles(componentId, { files, notNeeded: change.needed ? others : [...others, { conceptId, kind }] });
}

export const localFiles: ComponentFilesRepository = {
  async load(componentId) { return readLocalFiles((await open(componentId)).component); },
  async change(componentId, input) {
    await save(componentId, parseFilesChange(input));
    return readLocalFiles((await open(componentId)).component);
  },
};
