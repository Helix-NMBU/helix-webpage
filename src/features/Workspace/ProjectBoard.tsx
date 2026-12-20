import { useId } from "react";
import { Link } from "react-router-dom";
import { IconPlus } from "@tabler/icons-react";
import { BoardTransfer, BoardTransferCard, BoardTransferColumn } from "@libs/components/ui/board-transfer";
import { Card } from "@libs/components/ui/card";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { priorities, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { STATUS_LABELS, TASK_WORKFLOW_STATUSES, type ProjectInput } from "../ProjectManagement/types";
import { canEditProject } from "./access";
import { ProjectProperty, useProjectEdit } from "./ProjectTimelineProperties";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";

export function ProjectBoard({
  projects,
  data,
  priority,
  onCreate,
}: {
  projects: WorkspaceProject[];
  data: WorkspaceDirectory;
  priority: boolean;
  onCreate?: (initial: Partial<ProjectInput>, opener: HTMLButtonElement) => void;
}) {
  const edit = useProjectEdit(data);
  const instructions = useId();
  const byId = new Map(projects.map((p) => [p.id, p]));
  const columns = priority
    ? priorities
    : [
        ...TASK_WORKFLOW_STATUSES,
        ...(projects.some((p) => p.status === "cancelled") ? ["cancelled" as const] : []),
      ].map((value) => ({ value, label: STATUS_LABELS[value] }));
  const groups = columns.map((column) => ({
    ...column,
    items: projects.filter(
      (project) => (priority ? (project.priority ?? "normal") : (project.status ?? "todo")) === column.value,
    ),
  }));
  const movable = (project: WorkspaceProject) => !edit.busy && canEditProject(project, edit.directory);
  function changes(column: string): Partial<ProjectInput> {
    return priority
      ? { priority: priorities.find((item) => item.value === column)?.value }
      : { status: TASK_WORKFLOW_STATUSES.find((status) => status === column) };
  }
  return (
    <>
      <p id={instructions} className="sr-only">
        Move a project with Space, Left or Right, then Space to drop. Escape cancels.
      </p>
      <BoardTransfer
        lists={Object.fromEntries(groups.map((group) => [group.value, group.items.map((p) => p.id)]))}
        canMove={(id) => {
          const project = byId.get(id);
          return !!project && movable(project);
        }}
        accepts={(column) => column !== "cancelled"}
        columnLabel={(key) => groups.find((group) => group.value === key)?.label ?? key}
        onMove={(id, column) => {
          const project = byId.get(id);
          if (project && column !== "cancelled") void edit.save(project, changes(column));
        }}
        aria-describedby={instructions}
        aria-label="Project board"
        role="region"
        tabIndex={0}
        aria-busy={edit.busy}
        className="flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto overscroll-x-contain p-4"
      >
        {groups.map(({ value, label, items }) => (
          <BoardTransferColumn
            key={value}
            value={value}
            aria-label={label + " column"}
            className="flex w-[22rem] flex-none flex-col rounded-xl bg-muted/60 p-2 dark:bg-black/20 data-over:bg-accent data-over:ring-2 data-over:ring-inset data-over:ring-primary"
          >
            <h3 className="flex h-11 shrink-0 items-center gap-2 px-2 text-sm font-medium">
              {!priority && <TaskStatusIcon status={value as keyof typeof STATUS_LABELS} />}
              {label}
              <span className="text-xs text-muted-foreground">{items.length}</span>
              {onCreate && value !== "cancelled" && (
                <MemberIconButton
                  icon={IconPlus}
                  label="Create project in {group}"
                  values={{ group: label }}
                  className="ml-auto"
                  disabled={edit.busy}
                  onClick={(e) => onCreate(changes(value), e.currentTarget)}
                />
              )}
            </h3>
            <div
              tabIndex={0}
              role="region"
              aria-label={label + " cards"}
              className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-y-contain px-0.5 py-1"
            >
              {items.map((project) => (
                <BoardTransferCard
                  key={project.id}
                  value={project.id}
                  movable={movable(project)}
                  role="article"
                  aria-label={project.name}
                  render={<Card />}
                  className="gap-2 bg-card p-3 data-movable:touch-pan-y data-movable:cursor-grab data-dragging:opacity-50 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <div className="flex items-start gap-2">
                    <ProjectProperty project={project} edit={edit} field="status" compact />
                    <Link
                      data-board-drag-handle
                      className="min-w-0 flex-1 pt-1 text-sm font-medium wrap-anywhere hover:underline"
                      to={`/projects/${project.id}`}
                    >
                      {project.name}
                    </Link>
                    <ProjectProperty project={project} edit={edit} field="leads" compact />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <ProjectProperty project={project} edit={edit} field="priority" />
                    <ProjectProperty project={project} edit={edit} field="deadline" />
                    <span className="ml-auto">
                      {project.done}/{project.total} tasks
                    </span>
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
