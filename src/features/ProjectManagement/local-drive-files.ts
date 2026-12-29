import {
  driveFileTitle, driveFolderLink, driveLink, type DriveFile, type DriveFiles, type DriveFilesRepository, type DriveFileTarget,
} from "./drive-files";
import { createLocalProjectRepository } from "./local-repository";
import { ProjectRequestError } from "./repository";

const KEY = "helix-member-local-drive-files-v1";
interface Saved { folders: Record<string, string>; files: Record<string, DriveFile[]> }
const read = () => JSON.parse(localStorage.getItem(KEY) ?? '{"folders":{},"files":{}}') as Saved;

/** Loading the workspace rechecks the dedicated loopback mode and which tasks the viewer can open. */
async function open(target: DriveFileTarget) {
  const workspace = await createLocalProjectRepository().load();
  const projectId = "projectId" in target ? target.projectId
    : workspace.tasks.find(task => task.id === target.taskId && task.kind === "task")?.projectId;
  if (!projectId) throw new ProjectRequestError("You do not have access to these files.", 403);
  return { projectId, owner: "projectId" in target ? projectId : target.taskId };
}
const view = (saved: Saved, projectId: string, owner: string): DriveFiles =>
  ({ projectId, folderUrl: saved.folders[projectId] ?? null, files: saved.files[owner] ?? [] });

export const localDriveFiles: DriveFilesRepository = {
  async load(target) {
    const { projectId, owner } = await open(target);
    return view(read(), projectId, owner);
  },
  async change(target, action) {
    const { projectId, owner } = await open(target);
    const saved = read();
    const files = saved.files[owner] ?? [];
    if (action.action === "attachFile") {
      const { url } = driveLink(action.url);
      if (files.some(file => file.url === url)) throw new ProjectRequestError("This file is already attached.", 409);
      saved.files[owner] = [...files, { id: crypto.randomUUID(), title: driveFileTitle(action.title), url }];
    } else if (action.action === "removeFile") {
      saved.files[owner] = files.filter(file => file.id !== action.fileId);
      if (saved.files[owner].length === files.length) throw new ProjectRequestError("This file was already removed.", 404);
    } else {
      if (!("projectId" in target)) throw new ProjectRequestError("Check the file details.", 400);
      if ((saved.folders[projectId] ?? null) !== action.expectedUrl)
        throw new ProjectRequestError("Someone else changed the Drive folder. Check it before saving again.", 409);
      if (action.url === null) delete saved.folders[projectId];
      else saved.folders[projectId] = driveFolderLink(action.url);
    }
    localStorage.setItem(KEY, JSON.stringify(saved));
    return view(saved, projectId, owner);
  },
};
