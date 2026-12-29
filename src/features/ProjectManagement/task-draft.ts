import { dropSessionValue, keepSessionValue, readSessionValue } from "../MemberPlatform/member-session-state";
import { canAddTask, canManageProjectWork } from "./permissions";
import { compatibleMilestones, updateTaskDraft } from "./progress";
import type { ProjectWorkspace, TaskInput } from "./types";

export type KeptTaskDraft = {
  id: string;
  draft: TaskInput;
  /** What the composer started with, so a different opener can be told apart from the member's own edits. */
  opened: TaskInput;
  details: boolean;
};

export function keepTaskDraft(key: string, kept: KeptTaskDraft): void {
  if (kept.draft.title.trim() || kept.draft.description.trim()) keepSessionValue(key, kept);
  else dropTaskDraft(key, kept.id);
}

/** Drops the draft only if it is still the one identified, so a late save cannot remove newer text. */
export function dropTaskDraft(key: string, id: string): void {
  if (readSessionValue<KeptTaskDraft>(key)?.id === id) dropSessionValue(key);
}

/** The kept draft, limited to records the member can still use. */
export function restoreTaskDraft(key: string, opened: TaskInput, workspace: ProjectWorkspace): KeptTaskDraft | undefined {
  const kept = readSessionValue<KeptTaskDraft>(key);
  if (!kept) return undefined;
  let draft = kept.draft;
  // Opening from another board column or person is a newer choice than the draft.
  if (opened.status !== kept.opened.status) draft = { ...draft, status: opened.status };
  if (opened.priority !== kept.opened.priority) draft = { ...draft, priority: opened.priority };
  if (opened.assigneeIds.join() !== kept.opened.assigneeIds.join()) draft = { ...draft, assigneeIds: opened.assigneeIds };
  if (opened.milestoneId && opened.milestoneId !== kept.opened.milestoneId && draft.kind === "task")
    draft = updateTaskDraft(draft, "milestoneId", opened.milestoneId, workspace.tasks);

  const project = workspace.projects.find(item => item.id === draft.projectId);
  if (draft.projectId && (!project || project.category !== draft.category || !(draft.kind === "milestone" ? canManageProjectWork : canAddTask)(project, workspace)))
    draft = { ...draft, category: opened.category, projectId: opened.projectId, milestoneId: opened.milestoneId };
  if (draft.milestoneId && !compatibleMilestones(workspace.tasks, draft).some(item => item.id === draft.milestoneId))
    draft = { ...draft, milestoneId: null };
  const members = new Set(workspace.members.map(member => member.id));
  return { ...kept, opened, draft: { ...draft, assigneeIds: draft.assigneeIds.filter(id => members.has(id)) } };
}
