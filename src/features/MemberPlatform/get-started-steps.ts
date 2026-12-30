import { canBrowseBom } from "../Bom/access";
import { isProjectTaskPath } from "../ProjectManagement/routes";
import type { WorkspaceDirectory } from "../Workspace/types";
import type { FeatureToggles } from "./feature-toggles";
import { tourIds, type TourId, type TourProgress } from "./get-started-progress";

const instructions: Record<TourId, { path?: string; title: string; detail: string }> = {
  home: {
    path: "/",
    title: "See what needs you",
    detail: "Home gathers the work and events that need you now. The pencil at the top of the sidebar starts a new chat. Find earlier conversations under Chats.",
  },
  calendar: {
    title: "Check your schedule",
    detail: "Open Calendar under Home to see your Google calendar. Choose a day to see its events. You can connect your account later.",
  },
  inbox: {
    title: "Find your mail",
    detail: "The inbox at the top of the sidebar opens Gmail. Once connected, you can search by sender or filter for unread messages.",
  },
  tasks: {
    path: "/tasks",
    title: "See what’s assigned to you",
    detail: "In My tasks, open the filter to narrow your list by project or switch to Board. Both layouts show the same tasks. Moving a card changes its status.",
  },
  projects: {
    path: "/projects",
    title: "Follow a project",
    detail: "In Projects, search by name. Use the sliders to switch between list, board and timeline. Open a project to see its milestones and tasks.",
  },
  bom: {
    path: "/production/bom",
    title: "Explore the car",
    detail: "Under Engineering, open Parts. When a build is available, select it here. The table shows where parts go. In View settings, group by part to see how many you need.",
  },
  members: {
    path: "/members",
    title: "Find a teammate",
    detail: "Search Members by name and open a profile to see their departments. Favorites narrows the directory to people you’ve starred.",
  },
  account: {
    title: "Make the workspace yours",
    detail: "Select your name at the bottom of the sidebar. Profile opens your CV. In Settings you can change the interface language.",
  },
  feedback: {
    title: "Report a problem",
    detail: "Use Report a bug below User Guide to describe what happened or request a feature. You can close the form without sending anything.",
  },
  guide: {
    path: "/user-guide",
    title: "Find help when you need it",
    detail: "Search the User Guide for a topic like “language”. Finish removes Get started from the sidebar and returns you to where you began. The guide stays here.",
  },
};

export function tourSteps(features: FeatureToggles, directory: WorkspaceDirectory) {
  const visible: Record<TourId, boolean> = {
    home: true, members: true, account: true, guide: true,
    calendar: features.calendar, inbox: features.inbox, feedback: features.feedback,
    tasks: directory.projectAccess, projects: directory.projectAccess, bom: canBrowseBom(directory),
  };
  return tourIds.filter(id => visible[id]).map(id => ({ id, ...instructions[id] }));
}

// Use the same live grants for the return trip as for the steps themselves.
export function tourReturnPath(href: string, steps: { id: TourId }[]) {
  const allowed = (id: TourId) => steps.some(step => step.id === id);
  let path: string;
  try {
    path = decodeURI(href.split(/[?#]/, 1)[0]).replace(/\/+$/, "").toLowerCase();
  } catch {
    return "/";
  }
  if (path === "/calendar" && !allowed("calendar")) return "/";
  if (path === "/mail" && !allowed("inbox")) return "/";
  if (path === instructions.bom.path && !allowed("bom")) return "/";
  if (!allowed("projects") && (isProjectTaskPath(path) ||
      /^\/(?:projects|tasks)(?:\/|$)/.test(path) ||
      /^\/departments\/[^/]+\/(?:projects|tasks)$/.test(path) ||
      /^\/members\/[^/]+\/(?:assigned|created|projects)$/.test(path))) return "/";
  return href;
}

export function tourPosition(steps: { id: TourId }[], progress: TourProgress, current?: TourId) {
  const missing = steps.findIndex(step => !progress[step.id]);
  const resume = missing < 0 ? steps.length - 1 : missing;
  const selected = steps.findIndex(step => step.id === current);
  const index = selected < 0 ? resume : selected;
  const done = steps.filter(step => progress[step.id]).length;
  // A feature enabled behind the current step should be covered before Finish.
  const next = index + 1 < steps.length ? index + 1 : missing >= 0 && missing < index ? missing : null;
  return { index, resume, done, next };
}
