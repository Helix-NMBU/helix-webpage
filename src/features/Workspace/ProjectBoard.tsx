import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { projectGroupChanges, acceptsProject, type projectGroups, type ProjectView } from "./project-view";
import { useId, type ReactNode } from "react";
import { ProjectLink as Link } from "./ProjectLink";
import { BoardTransfer, BoardTransferCard, BoardTransferColumn } from "@libs/components/ui/board-transfer";
import { Card, CardContent } from "@libs/components/ui/card";
import { IconDiamonds } from "@tabler/icons-react";
import { boardCard, boardCardContent, boardCardFooter, boardCardProperties, boardCardTitle, boardPill } from "../ProjectManagement/board-card";
import { ProgressRing } from "../ProjectManagement/ProgressRing";
import { CreatedDate, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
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
        accepts={(column) => acceptsProject(column, options.group)}
        columnLabel={(key) => groups.find((group) => group.id === key)?.name ?? key}
        onMove={(id, column) => {
          const source = byId.get(id);
          if (source && acceptsProject(column, options.group)) {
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
                  className={boardCard}
                >
                  <CardContent className={boardCardContent}>
                    <div className={boardCardTitle}>
                      {show("status") && (
                        <span className="-mt-1 -ml-1">
                          <ProjectProperty project={project} edit={edit} field="status" compact />
                        </span>
                      )}
                      <Link
                        data-board-drag-handle
                        draggable={false}
                        title={project.name}
                        className="line-clamp-2 min-w-0 flex-1 text-sm leading-5 font-medium wrap-anywhere hover:underline"
                        to={`/projects/${project.id}`}
                      >
                        {project.name}
                      </Link>
                      {show("leads") && <ProjectProperty project={project} edit={edit} field="leads" compact />}
                    </div>
                    <div className={boardCardProperties}>
                      {show("priority") && <ProjectProperty project={project} edit={edit} field="priority" card />}
                      {show("deadline") && <ProjectProperty project={project} edit={edit} field="deadline" card />}
                      {show("start") && <ProjectProperty project={project} edit={edit} field="start" card />}
                      {show("department") && <ProjectProperty project={project} edit={edit} field="department" card />}
                      {show("tasks") && (
                        <span className={boardPill}>
                          <ProgressRing
                            done={project.done}
                            total={project.total}
                            percent={project.total ? Math.round((project.done / project.total) * 100) : 0}
                            label={project.name}
                            valueFormat="count"
                          />
                        </span>
                      )}
                    </div>
                    <div className={boardCardFooter}>
                      <CreatedDate value={project.createdAt} />
                      {show("milestones") && project.milestones[0] && (
                        <span className={`${boardPill} ml-auto min-w-0 shrink`} title={project.milestones[0].title}>
                          <IconDiamonds aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
                          <span className="truncate">{project.milestones[0].title}</span>
                        </span>
                      )}
                    </div>
                  </CardContent>
                </BoardTransferCard>
              ))}
            </div>
          </BoardTransferColumn>
        ))}
      </BoardTransfer>
    </>
  );
}
