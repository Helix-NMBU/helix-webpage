import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { projectGroupChanges, acceptsProject, type projectGroups, type ProjectView } from "./project-view";
import { useId, type ReactNode } from "react";
import { ProjectLink as Link } from "./ProjectLink";
import { BoardTransfer, BoardTransferCard, BoardTransferColumn } from "@libs/components/ui/board-transfer";
import { Card } from "@libs/components/ui/card";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import type { STATUS_LABELS } from "../ProjectManagement/types";
import { canEditProject } from "./access";
import { ProjectProperty, useProjectEdit } from "./ProjectTimelineProperties";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";

export function ProjectBoard({
  groups,
  data,
  options,
  renderCreate,
}: {
  groups: ReturnType<typeof projectGroups>;
  data: WorkspaceDirectory;
  options: ProjectView;
  renderCreate: (id: string, name: string, busy: boolean) => ReactNode;
}) {
  const edit = useProjectEdit(data);
  const instructions = useId();
  const { t } = useMemberLanguage();
  const show = (key: ProjectView["columns"][number]) => options.columns.includes(key);
  const multiple = options.group === "department" || options.group === "lead";
  // A project can occur in several lead or department columns at once.
  const cardId = (id: string, group: string) => (multiple ? id + "/" + group : id);
  const byId = new Map(
    groups.flatMap((group) =>
      group.projects.map((project) => [cardId(project.id, group.id), { project, from: group.id }] as const),
    ),
  );
  const movable = (project: WorkspaceProject) => !edit.busy && canEditProject(project, edit.directory);
  return (
    <>
      <p id={instructions} className="sr-only">
        {t("Move a project with Space, Left or Right, then Space to drop. Escape cancels.")}
      </p>
      <BoardTransfer
        lists={Object.fromEntries(
          groups.map((group) => [group.id, group.projects.map((p) => cardId(p.id, group.id))]),
        )}
        canMove={(id) => {
          const source = byId.get(id);
          return !!source && movable(source.project);
        }}
        accepts={acceptsProject}
        columnLabel={(key) => groups.find((group) => group.id === key)?.name ?? key}
        onMove={(id, column) => {
          const source = byId.get(id);
          if (source && acceptsProject(column)) {
            void edit.save(source.project, projectGroupChanges(options.group, column, source));
          }
        }}
        aria-describedby={instructions}
        aria-label={t("Project board")}
        role="region"
        tabIndex={0}
        aria-busy={edit.busy}
        className="flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto overscroll-x-contain p-4"
      >
        {groups.map(({ id: value, name: label, projects: items }) => (
          <BoardTransferColumn
            key={value}
            value={value}
            aria-label={t("{group} column", { group: label })}
            className="flex w-[22rem] flex-none flex-col rounded-xl bg-muted/60 p-2 dark:bg-black/20 data-over:bg-accent data-over:ring-2 data-over:ring-inset data-over:ring-primary"
          >
            <h2 className="flex h-11 shrink-0 items-center gap-2 px-2 text-sm font-medium">
              {options.group === "status" && <TaskStatusIcon status={value as keyof typeof STATUS_LABELS} />}
              {label}
              <span className="text-xs text-muted-foreground">{items.length}</span>
              {renderCreate(value, label, edit.busy)}
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-label={t("{group} cards", { group: label })}
              className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-y-contain px-0.5 py-1"
            >
              {items.map((project) => (
                <BoardTransferCard
                  key={project.id}
                  value={cardId(project.id, value)}
                  movable={movable(project)}
                  role="article"
                  aria-label={project.name}
                  render={<Card />}
                  className="gap-2 bg-card p-3 data-movable:touch-pan-y data-movable:cursor-grab data-dragging:opacity-50 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <div className="flex items-start gap-2">
                    {show("status") && (
                      <ProjectProperty project={project} edit={edit} field="status" compact />
                    )}
                    <Link
                      data-board-drag-handle
                      draggable={false}
                      className="min-w-0 flex-1 pt-1 text-sm font-medium wrap-anywhere hover:underline"
                      to={`/projects/${project.id}`}
                    >
                      {project.name}
                    </Link>
                    {show("leads") && <ProjectProperty project={project} edit={edit} field="leads" compact />}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {show("priority") && <ProjectProperty project={project} edit={edit} field="priority" />}
                    {show("deadline") && <ProjectProperty project={project} edit={edit} field="deadline" />}
                    {show("start") && <ProjectProperty project={project} edit={edit} field="start" />}
                    {show("department") && (
                      <ProjectProperty project={project} edit={edit} field="department" />
                    )}
                    {show("milestones") && project.milestones[0] && (
                      <span className="truncate">{project.milestones[0].title}</span>
                    )}
                    {show("tasks") && (
                      <span className="ml-auto">
                        {project.done}/{project.total} tasks
                      </span>
                    )}
                  </div>
                </BoardTransferCard>
              ))}
            </div>
          </BoardTransferColumn>
        ))}
      </BoardTransfer>
    </>
  );
}
