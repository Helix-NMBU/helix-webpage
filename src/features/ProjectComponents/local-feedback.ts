import { canBrowseBom } from "../Bom/access";
import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { osloDate } from "../ProjectManagement/model";
import { departmentAccess } from "../ProjectManagement/permissions";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { canManageVehicleCatalog } from "../VehicleCatalog/access";
import { readLocalComponents } from "./component-storage";
import { eventOn, parseFeedbackChange, type FeedbackAccess, type FeedbackChange, type FeedbackComment, type FeedbackRepository } from "./feedback";
import { readLocalFeedback, saveLocalFeedback } from "./feedback-storage";
import { localProjectAccess, localSubsystems } from "./local-catalog";

const fail = (message: string, status: number): never => { throw new ProjectRequestError(message, status); };

/** Reads the whole workspace, because members comment on components outside their own projects. That also rechecks the loopback mode. */
export function openLocalFeedback(componentId: string) {
  const workspace = createLocalProjectRepository().readPlanned();
  const { viewerId, season, departments, canManage } = workspace;
  const member = { viewerId, season, departments, canManageProjects: canManage };
  const component = readLocalComponents().find(item => item.id === componentId);
  const project = workspace.projects.find(item => item.id === component?.projectId);
  if (!component || !project || !canBrowseBom(member)) return fail("You do not have access to this feedback.", 403);
  const { access: level } = localProjectAccess(workspace, project);
  const owns = localSubsystems(workspace).ownerIds(component.subsystemId).includes(viewerId);
  const writes = canManageVehicleCatalog(member) || departments.some(item => item.season === season && ["member", "lead"].includes(departmentAccess(item, viewerId) ?? ""));
  const access: FeedbackAccess = level === "manage" || level === "member" && owns ? "manage" : writes ? "comment" : "view";
  return { workspace, component, access };
}

function save(componentId: string, change: FeedbackChange) {
  const { workspace, component, access } = openLocalFeedback(componentId);
  const { viewerId, members, seasonSchedule } = workspace;
  const forbid = () => fail("You cannot make this change to the comment.", 403);
  if (access === "view") forbid();
  const comments = readLocalFeedback()[componentId] ?? [];
  const nameOf = (id: string) => members.find(member => member.id === id)?.name ?? "Unknown member";
  if (change.action === "post") {
    if (change.conceptId && !component.concepts.some(concept => concept.id === change.conceptId)) fail("This concept was removed. Choose another one.", 409);
    const now = new Date();
    saveLocalFeedback(componentId, [...comments, { id: crypto.randomUUID(), conceptId: change.conceptId, production: change.production, authorId: viewerId, authorName: nameOf(viewerId), body: change.body,
      event: eventOn(osloDate(now), seasonSchedule?.phases), createdAt: now.toISOString(), resolved: null }]);
    return;
  }
  const comment = comments.find(item => item.id === change.commentId) ?? fail("This comment was removed. Reload the feedback.", 404);
  const own = comment.authorId === viewerId;
  if (!(change.action === "delete" ? own : access === "manage" || change.action === "setEvent" && own)) forbid();
  if ((change.action === "resolve" || change.action === "delete") && comment.resolved) fail("This comment is already resolved.", 409);
  const edit = (changes: Partial<FeedbackComment>) => comments.map(item => item === comment ? { ...item, ...changes } : item);
  switch (change.action) {
    case "setEvent": saveLocalFeedback(componentId, edit({ event: change.event })); break;
    case "resolve": saveLocalFeedback(componentId, edit({ resolved: { at: new Date().toISOString(), name: nameOf(viewerId), answer: change.answer } })); break;
    case "reopen": saveLocalFeedback(componentId, edit({ resolved: null })); break;
    case "delete": saveLocalFeedback(componentId, comments.filter(item => item !== comment));
  }
}

function read(componentId: string) {
  const { workspace, component, access } = openLocalFeedback(componentId);
  const known = new Set(component.concepts.map(concept => concept.id));
  return { viewerId: workspace.viewerId, access, comments: (readLocalFeedback()[componentId] ?? []).map(item => ({ ...item, production: !!item.production, conceptId: item.conceptId && known.has(item.conceptId) ? item.conceptId : null })) };
}

export const localFeedback: FeedbackRepository = {
  async load(componentId) { return read(componentId); },
  async change(componentId, input) {
    save(componentId, parseFeedbackChange(input));
    return read(componentId);
  },
};
