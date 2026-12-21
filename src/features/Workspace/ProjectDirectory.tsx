import { useState, type ReactNode } from "react";
import { ProjectLink as Link } from "./ProjectLink";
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
import { ListGroup, useListGroups } from "../ProjectManagement/ListGroup";
import { ProjectProperty, useProjectEdit } from "./ProjectTimelineProperties";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import { PriorityGlyph } from "../ProjectManagement/PriorityGlyph";
import { priorities, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { Choice } from "../ProjectManagement/TaskFields";
import { STATUS_LABELS } from "../ProjectManagement/types";
import {
  PROJECT_COLUMNS,
  projectIconColor,
  projectDue,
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
        className="max-w-[calc(100%-3rem)] shrink-0 truncate font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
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
  renderCreate: (id: string, name: string, busy: boolean) => ReactNode;
}

export function ProjectDirectory({ data, options, groups, today, onSort, renderCreate }: DirectoryProps) {
  const { t } = useMemberLanguage();
  const edit = useProjectEdit(data);
  const disclosure = useListGroups();
  const columns = PROJECT_COLUMNS.filter(([key]) => key !== "milestones" && options.columns.includes(key));
  const milestones = options.columns.includes("milestones");
  const Arrow = options.descending ? IconArrowDown : IconArrowUp;

  if (!groups.some((group) => group.projects.length)) {
    return (
      <div className="py-10 text-center text-sm text-muted-foreground">
        <EmptyIllustration kind="cube" />
        <p className="mt-2">{t("No projects to show.")}</p>
      </div>
    );
  }
  function groupIcon(group: DirectoryProps["groups"][number]) {
    if ("status" in group) return <TaskStatusIcon status={group.status} />;
    if (options.group === "lead") {
      const lead = data.members.find((member) => member.id === group.id);
      return lead && <span aria-hidden="true"><MemberAvatar member={lead} /></span>;
    }
    if (options.group === "priority") {
      const priority = priorities.find((item) => item.value === group.id);
      return priority && <PriorityGlyph priority={priority.value} />;
    }
  }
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
    <Table aria-label={t("Projects list")} className="projects-table" data-grouped={options.group !== "none"}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {heading("name", "Name")}
          {columns.map(([key, label]) => heading(key, label))}
        </TableRow>
      </TableHeader>
      {groups.map((group) => (
        <TableBody key={group.id}>
          {group.name && (
            <TableRow className="project-group-row">
              <TableCell colSpan={1 + columns.length}>
                <div className="flex items-center rounded-lg bg-sidebar pr-1 transition-colors hover:bg-muted dark:bg-card">
                  <ListGroup variant="bar" id={group.id} groups={disclosure} count={group.projects.length}>
                    {groupIcon(group)}
                    <span className="truncate">{group.name}</span>
                  </ListGroup>
                  {renderCreate(group.id, group.name, edit.busy)}
                </div>
              </TableCell>
            </TableRow>
          )}
          {(!group.name || disclosure.isOpen(group.id)) &&
            group.projects.map((project) => (
              <TableRow key={project.id} className="relative focus-within:bg-muted/50">
                <TableCell data-column="name">
                  <div className="flex min-w-0 items-center gap-1">
                    <ProjectName project={project} milestone={milestones} />
                    <ProjectProperty project={project} field="name" edit={edit} />
                  </div>
                </TableCell>
                {columns.map(([key]) => (
                  <TableCell
                    key={key}
                    data-column={key}
                    className={
                      key === "deadline" && projectDue(project, today) === "overdue"
                        ? "text-destructive!"
                        : undefined
                    }
                  >
                    {key === "status" ? (
                      <div className="flex items-center gap-1 tabular-nums">
                        <ProjectProperty project={project} field={key} edit={edit} compact />
                        {project.total ? Math.round((project.done / project.total) * 100) + "%" : "—"}
                      </div>
                    ) : (
                      <ProjectProperty project={project} field={key} edit={edit} />
                    )}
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
