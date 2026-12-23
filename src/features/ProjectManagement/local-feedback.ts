import { feedbackTitle, type MemberFeedback } from "../MemberPlatform/feedback-model";
import { progressEvent } from "./progress";
import type { ProjectWorkspace, Task } from "./types";

const projectId = "00000000-0000-4000-8000-000000000104";
const milestoneId = "00000000-0000-4000-8000-000000000019";
const department = "Software & Autonomous";
type Fixture = ProjectWorkspace & { feedbackReceipts?: Record<string, string> };

// Keep the local receipt alongside the fixture, outside the returned workspace.
export function recordLocalFeedback(workspace: Fixture, input: MemberFeedback): number {
  const key = workspace.viewerId + ":" + input.submissionId.toLowerCase();
  const content = JSON.stringify([feedbackTitle(input), input.description]);
  const prior = workspace.feedbackReceipts?.[key];
  if (prior) return prior === content ? 200 : 409;
  if (workspace.season !== "S27") return 503;
  const now = new Date().toISOString();
  const task: Task = {
    id: crypto.randomUUID(), creatorId: workspace.viewerId, season: workspace.season,
    projectId, milestoneId, category: "operations", kind: "task", status: "backlog",
    title: feedbackTitle(input), description: input.description, priority: "normal",
    assigneeIds: [], deadline: null, startDate: null, partnerName: "", blockedReason: "",
    revision: 1, createdAt: now, updatedAt: now, completedAt: null,
  };

  // Provision the fictional pair once for both existing and fresh loopback fixtures.
  if (!workspace.feedbackReceipts) {
    if (workspace.projects.some(p => p.id === projectId) || workspace.tasks.some(t => t.id === milestoneId)) return 503;
    workspace.projects.push({ id: projectId, moduleKeys: [], season: workspace.season, category: "operations",
      name: "Roll Out the Team's Internal Tools", description: "", departments: [department],
      leadIds: [workspace.viewerId], status: "in_progress", deadline: null, revision: 1 });
    const milestone: Task = { ...task, id: milestoneId, title: "Member pilot reviewed",
      description: "", kind: "milestone", milestoneId: null, status: "todo", deadline: "2027-06-30" };
    workspace.tasks.push(milestone);
    workspace.progressEvents.push(progressEvent(milestone, now));
    workspace.feedbackReceipts = {};
  }
  const project = workspace.projects.find(p => p.id === projectId);
  const milestone = workspace.tasks.find(t => t.id === milestoneId);
  if (!project || !milestone || project.departments.length !== 1 || project.departments[0] !== department ||
    milestone.kind !== "milestone" || milestone.projectId !== projectId ||
    [project, milestone].some(item => item.season !== workspace.season || item.category !== "operations" ||
      item.status === "done" || item.status === "cancelled")) return 503;

  workspace.tasks.push(task);
  workspace.progressEvents.push(progressEvent(task, now));
  workspace.feedbackReceipts[key] = content;
  return 200;
}

export function visibleLocalWorkspace(workspace: Fixture): ProjectWorkspace {
  const visible = {
    ...workspace,
    projects: workspace.projects.filter(project => project.season === workspace.season),
    tasks: workspace.tasks.filter(task => task.season === workspace.season),
  };
  delete visible.feedbackReceipts;
  if (workspace.canManage || workspace.departments.some(d => d.name === department && d.memberIds.includes(workspace.viewerId))) return visible;
  const hidden = new Set(workspace.tasks.filter(t => t.projectId === projectId).map(t => t.id));
  visible.projects = visible.projects.filter(p => p.id !== projectId);
  visible.tasks = visible.tasks.filter(t => !hidden.has(t.id));
  visible.progressEvents = workspace.progressEvents.filter(event => !hidden.has(event.taskId));
  return visible;
}
