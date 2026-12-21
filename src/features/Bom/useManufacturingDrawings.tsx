import { useEffect, useState } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../ProjectManagement/repository";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import type { WorkspaceDirectory } from "../Workspace/types";
import { canBrowseProjectBom } from "./access";
import type { BomRevision } from "./types";
import { bomProjectRepository } from "./repository";
import { drawingHref, revisionLabel } from "./model";

type Drawings = {
  directory: WorkspaceDirectory;
  byTask: Map<string, { projectId: string; revisions: BomRevision[] }>;
};

function manufacturing(task: Task) {
  return task.kind === "task" && !task.followUpDealId && task.taskType === "manufacturing";
}

export function useManufacturingDrawings(directory: WorkspaceDirectory, workspace: ProjectWorkspace | null,
  onDenied: (error: ProjectRequestError) => void) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [request] = useState(bomProjectRepository);
  const [drawings, setDrawings] = useState<Drawings>();
  const season = workspace?.season;
  const enabled = workspace?.tasks.some(task =>
    manufacturing(task) && task.projectId && canBrowseProjectBom(directory, task.projectId));

  // The directory refreshes on window focus, access changes and task saves.
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function load() {
      if (!active) return;
      try {
        const index = await request.index();
        if (!active) return;
        if (index.season !== season || index.viewerId !== directory.viewerId) {
          setDrawings(undefined);
          return;
        }
        const byTask: Drawings["byTask"] = new Map();
        for (const project of index.projects) {
          if (!canBrowseProjectBom(directory, project.id)) continue;
          for (const task of project.tasks) byTask.set(task.id, { projectId: project.id, revisions: task.revisions });
        }
        setDrawings({ directory, byTask });
      } catch (error) {
        if (!active) return;
        setDrawings(undefined);
        if (error instanceof ProjectRequestError && [401, 403].includes(error.status)) {
          onDenied(error);
          return;
        }
        notify(t("Could not load task drawings"), t("Please try again."), {
          variant: "error", href: null, action: { label: t("Try again"), onClick: () => void load() },
        });
      }
    }
    void load();
    return () => { active = false; };
  }, [directory, enabled, season, notify, t, request, onDenied]);

  if (!enabled || drawings?.directory !== directory) return;
  return (task: Task) => {
    if (!manufacturing(task) || !task.projectId || !canBrowseProjectBom(directory, task.projectId)) return null;
    const linked = drawings.byTask.get(task.id);
    const revisions = linked?.projectId === task.projectId ? linked.revisions : [];
    return <div className="space-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
      {!revisions.length && t("No revision linked")}
      {revisions.map(item => {
        const name = revisionLabel(item);
        const href = drawingHref(item);
        return <p key={item.id}>{name} · {href ?
          <a href={href} target="_blank" rel="noopener noreferrer" draggable={false}
            aria-label={t("Drawing for {name}", { name })}
            className="relative z-10 rounded underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring">
            {t("Drawing")}
          </a> : t("No drawing linked")}</p>;
      })}
    </div>;
  };
}
