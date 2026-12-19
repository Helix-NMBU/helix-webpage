import { useState } from "react";
import { Link } from "react-router-dom";
import {
  IconArrowDown,
  IconArrowUp,
  IconCalendar,
  IconCalendarX,
  IconCube,
  IconDiamonds,
  IconLayoutSidebarRight,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@libs/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { EmptyIllustration } from "../MemberPlatform/EmptyIllustration";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { preloadMemberPage } from "../MemberPlatform/member-pages";
import { PriorityGlyph } from "../ProjectManagement/PriorityGlyph";
import { priorities, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { Choice } from "../ProjectManagement/TaskFields";
import { STATUS_LABELS } from "../ProjectManagement/types";
import {
  PROJECT_COLUMNS,
  projectIconColor,
  projectDue,
  type ProjectColumn,
  type projectGroups,
  type ProjectView,
} from "./project-view";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";

function ProjectName({ project, milestone }: { project: WorkspaceProject; milestone: boolean }) {
  const target = `/projects/${project.id}`;
  const title = milestone && project.milestones[0]?.title;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <IconCube className={`size-4 shrink-0 ${projectIconColor(project.id)}`} aria-hidden="true" />
      <Link
        to={target}
        onFocus={() => preloadMemberPage(target)}
        onPointerEnter={() => preloadMemberPage(target)}
        title={project.name}
        className="max-w-[calc(100%-2rem)] shrink-0 truncate font-medium before:absolute before:inset-0 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {project.name}
      </Link>
      {title && (
        <span
          className="relative flex min-w-0 items-center gap-1 overflow-hidden text-xs text-muted-foreground"
          title={title}
        >
          <IconDiamonds aria-hidden="true" className="size-3.5 shrink-0 text-(--warning)" />
          <span className="truncate">{title}</span>
        </span>
      )}
    </div>
  );
}

const compactDate = {
  en: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  nb: new Intl.DateTimeFormat("nb-NO", { month: "short", day: "numeric", timeZone: "UTC" }),
};

function ProjectDate({ date, overdue }: { date?: string | null; overdue?: boolean }) {
  const { language, t } = useMemberLanguage();
  const Calendar = overdue ? IconCalendarX : IconCalendar;
  if (!date) return <span title={t("Not set")}>—</span>;
  return (
    <time
      dateTime={date}
      title={date}
      className={`inline-flex items-center gap-1.5 ${overdue ? "text-destructive" : ""}`}
    >
      {overdue && <span className="sr-only">{t("Overdue")}</span>}
      <Calendar className="size-4" aria-hidden="true" />
      {compactDate[language].format(Date.parse(date))}
    </time>
  );
}

interface DirectoryProps {
  data: WorkspaceDirectory;
  options: ProjectView;
  groups: ReturnType<typeof projectGroups>;
  today: string;
  onSort: (key: string) => void;
}

export function ProjectDirectory({ data, options, groups, today, onSort }: DirectoryProps) {
  const { t } = useMemberLanguage();
  const board = options.view === "board";
  const columns = PROJECT_COLUMNS.filter(([key]) => key !== "milestones" && options.columns.includes(key));
  const milestones = options.columns.includes("milestones");
  const Arrow = options.descending ? IconArrowDown : IconArrowUp;

  function property(project: WorkspaceProject, key: ProjectColumn) {
    const status = project.status ?? "todo";
    const priority = project.priority ?? "normal";
    switch (key) {
      case "department":
        return (
          <span className="block truncate" title={project.departments.join(", ")}>
            {project.departments.join(", ") || "—"}
          </span>
        );
      case "priority":
        return (
          <span
            className="inline-flex"
            role="img"
            title={t(priorities.find((item) => item.value === priority)?.label ?? "No priority")}
          >
            <PriorityGlyph priority={priority} />
          </span>
        );
      case "leads":
        return project.leadIds?.length ? (
          <AssigneeAvatars
            assigneeIds={project.leadIds}
            members={data.members}
            assignmentRole="lead"
            showNames={!board}
          />
        ) : (
          <span title={t("No Lead")}>—</span>
        );
      case "start":
        return (
          <>
            {board && <span className="mr-1">{t("Start date")}</span>}
            <ProjectDate date={project.startDate} />
          </>
        );
      case "deadline":
        return <ProjectDate date={project.deadline} overdue={projectDue(project, today) === "overdue"} />;
      case "tasks":
        return board ? `${t("Tasks")} · ${project.total}` : project.total;
      case "status":
        return (
          <span
            className="inline-flex items-center gap-1.5 tabular-nums"
            title={`${t(STATUS_LABELS[status])} · ${project.done}/${project.total}`}
          >
            <TaskStatusIcon status={status} />
            <span className="sr-only">{t(STATUS_LABELS[status])} </span>
            {project.total ? (
              `${Math.round((project.done / project.total) * 100)}%`
            ) : (
              <>
                <span className="sr-only">{t("No tasks yet")}</span>—
              </>
            )}
          </span>
        );
    }
  }

  if (!groups.some((group) => group.projects.length)) {
    return (
      <div className="py-10 text-center text-sm text-muted-foreground">
        <EmptyIllustration kind="cube" />
        <p className="mt-2">{t("No projects to show.")}</p>
      </div>
    );
  }
  if (board)
    return (
      <div role="region" aria-label={t("Project board")} className="flex gap-3 overflow-x-auto px-4 pb-4 text-sm">
        {groups.map((group) => (
          <section key={group.id} className="w-76 shrink-0 space-y-2">
            <h2 className="flex items-center gap-2 px-1 py-2 font-medium">
              {"status" in group && <TaskStatusIcon status={group.status} />}
              {group.name}
              <span className="text-xs text-muted-foreground">{group.projects.length}</span>
            </h2>
            {group.projects.map((project) => (
              <div
                key={project.id}
                className="relative space-y-3 rounded-lg border bg-card p-3 hover:border-ring focus-within:border-ring"
              >
                <ProjectName project={project} milestone={false} />
                {milestones && project.milestones[0] && (
                  <p className="truncate text-xs text-muted-foreground">{project.milestones[0].title}</p>
                )}
                {columns.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs text-muted-foreground">
                    {columns.map(([key, label]) => (
                      <span key={key} className={key === "department" ? "w-full" : "flex"} title={t(label)}>
                        {property(project, key)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    );

  function heading(key: string, label: string) {
    const active = options.sort === key;
    return (
      <TableHead
        key={key}
        data-column={key}
        aria-sort={active ? (options.descending ? "descending" : "ascending") : undefined}
      >
        <Button
          size="sm"
          variant="ghost"
          className="-mx-1 gap-1 px-1 text-xs font-normal"
          onClick={() => onSort(key)}
        >
          {t(label)}
          {active && <Arrow className="size-3" aria-hidden="true" />}
        </Button>
      </TableHead>
    );
  }
  return (
    <Table aria-label={t("Projects list")} className="projects-table">
      <TableHeader>
        <TableRow>
          {heading("name", "Name")}
          {columns.map(([key, label]) => heading(key, label))}
        </TableRow>
      </TableHeader>
      {groups.map((group) => (
        <TableBody key={group.id}>
          {group.name && (
            <TableRow>
              <TableCell colSpan={1 + columns.length} className="bg-muted/40 font-medium">
                <h2>
                  {group.name}
                  <span className="ml-2 text-xs text-muted-foreground">{group.projects.length}</span>
                </h2>
              </TableCell>
            </TableRow>
          )}
          {group.projects.map((project) => (
            <TableRow key={project.id} className="relative focus-within:bg-muted/50">
              <TableCell>
                <ProjectName project={project} milestone={milestones} />
              </TableCell>
              {columns.map(([key]) => (
                <TableCell key={key} data-column={key}>
                  {property(project, key)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      ))}
    </Table>
  );
}

export function ProjectDetailsSheet({
  projects,
  data,
}: {
  projects: WorkspaceProject[];
  data: WorkspaceDirectory;
}) {
  const { t } = useMemberLanguage();
  const [selected, setSelected] = useState("");
  const project = projects.find((item) => item.id === selected) ?? projects[0];
  return (
    <Sheet>
      <SheetTrigger asChild>
        <MemberIconButton
          label="Project details"
          icon={IconLayoutSidebarRight}
          className="rounded-full"
          disabled={!project}
        />
      </SheetTrigger>
      <SheetContent showCloseButton={false} aria-describedby={undefined} className="overflow-y-auto p-5">
        <SheetTitle className="pr-8">{t("Project details")}</SheetTitle>
        {project && (
          <>
            <Choice
              id="project-details"
              ariaLabel={t("Name")}
              value={project.id}
              onChange={setSelected}
              options={projects.map(({ id, name }) => ({ value: id, label: name }))}
            />
            {project.description && (
              <p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">{project.description}</p>
            )}
            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3 border-y py-4 [&_dt]:text-muted-foreground">
              <dt>{t("Department")}</dt>
              <dd>{project.departments.join(", ") || "—"}</dd>
              <dt>{t("Lead")}</dt>
              <dd>
                {project.leadIds
                  ?.map((id) => data.members.find((member) => member.id === id)?.name ?? t("Unknown Lead"))
                  .join(", ") || "—"}
              </dd>
              <dt>{t("Start date")}</dt>
              <dd>
                <ProjectDate date={project.startDate} />
              </dd>
              <dt>{t("Target date")}</dt>
              <dd>
                <ProjectDate date={project.deadline} />
              </dd>
              <dt>{t("Status")}</dt>
              <dd>{t(STATUS_LABELS[project.status ?? "todo"])}</dd>
              <dt>{t("Tasks")}</dt>
              <dd>
                {project.done} / {project.total}
              </dd>
            </dl>
            {project.milestones.length > 0 && <h3 className="font-medium">{t("Milestones")}</h3>}
            {project.milestones.map((item) => (
              <div key={item.id} className="flex justify-between gap-2 [&_time]:shrink-0">
                <span className="wrap-anywhere">{item.title}</span>
                <ProjectDate date={item.deadline} />
              </div>
            ))}
            <Button asChild variant="outline">
              <Link to={`/projects/${project.id}`}>{t("Open project")}</Link>
            </Button>
          </>
        )}
        <SheetClose asChild>
          <MemberIconButton className="absolute top-4 right-4" icon={IconX} label="Close" />
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
