import { lazy, Suspense, useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@libs/components/ui/table";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useWorkspace } from "./WorkspaceContext";
import { preloadMemberPage } from "../MemberPlatform/member-pages";
import { EmptyIllustration } from "../MemberPlatform/EmptyIllustration";
import {
  Search,
  NoResults,
  LoadDirectory,
} from "./DirectoryComponents";
import { IconCube } from "@tabler/icons-react";
import {
  Link,
  useSearchParams,
} from "react-router-dom";
import { ProjectViewMenu } from "./ProjectViewMenu";
import { ProjectTimeline } from "./ProjectTimeline";
import { PROJECT_COLUMNS, PROJECT_COMPLETION_OPTIONS, defaultProjectGrouping, projectView, visibleProjects, projectGroups, type ProjectColumn } from "./project-view";
import { PriorityIndicator, TargetDate, TaskStatusIndicator } from "../ProjectManagement/ProjectIndicators";
import type { ProjectMutation } from "../ProjectManagement/types";
import type { WorkspaceDirectory } from "./types";
import { Choice } from "../ProjectManagement/TaskFields";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import "./people-directory.css";

const loadProjectComposer = () => import("../ProjectManagement/ProjectComposer").then(module => ({ default: module.ProjectComposer }));
const ProjectComposer = lazy(loadProjectComposer);
const warmProjectComposer = () => { void loadProjectComposer().catch(() => {}); };

function ProjectRows({
  data,
  groups,
  columns,
}: {
  data: WorkspaceDirectory;
  groups: ReturnType<typeof projectGroups>;
  columns: ProjectColumn[];
}) {
  const { t: uiText } = useMemberLanguage();
  const show = (column: ProjectColumn) => columns.includes(column);
  const headings = PROJECT_COLUMNS.filter(([key]) => key !== "milestones" && show(key));
  const columnCount = 1 + headings.length;
  return (
    <Table aria-label={uiText("Projects list")} className="projects-table">
      <TableHeader>
        <TableRow>
          <TableHead className="min-w-56">{uiText("Name")}</TableHead>
          {headings.map(([key, label]) => <TableHead key={key}>{uiText(label)}</TableHead>)}
        </TableRow>
      </TableHeader>
      {groups.map(group => (
        <TableBody key={group.id}>
          {group.name && (
            <TableRow>
              <TableCell colSpan={columnCount} className="bg-muted/40 font-medium">
                <h2>{group.name}<span className="ml-2 text-xs text-muted-foreground">{group.projects.length}</span></h2>
              </TableCell>
            </TableRow>
          )}
          {group.projects.map(project => (
            <TableRow key={project.id} className="relative focus-within:bg-muted/50">
              <TableCell>
                <div className="flex items-center gap-2">
                  <IconCube className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0">
                    <Link
                      to={`/projects/${project.id}`}
                      onFocus={() => preloadMemberPage(`/projects/${project.id}`)}
                      onPointerEnter={() => preloadMemberPage(`/projects/${project.id}`)}
                      className="font-medium wrap-anywhere whitespace-normal after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {project.name}
                    </Link>
                    {show("milestones") && project.milestones[0] && (
                      <div className="mt-0.5 max-w-52 truncate text-xs text-muted-foreground" title={project.milestones[0].title}>
                        {project.milestones[0].title}
                      </div>
                    )}
                  </div>
                </div>
              </TableCell>
              {show("department") && <TableCell className="whitespace-normal text-muted-foreground">
                <div className="min-w-48">{project.departments.join(", ") || "—"}</div>
              </TableCell>}
              {show("priority") && <TableCell>
                <PriorityIndicator priority={project.priority ?? "normal"} />
              </TableCell>}
              {show("leads") && <TableCell>
                <AssigneeAvatars assigneeIds={project.leadIds ?? []} members={data.members} assignmentRole="lead" showNames />
              </TableCell>}
              {show("start") && <TableCell className="text-muted-foreground">
                {project.startDate ? <TargetDate deadline={project.startDate} /> : uiText("Not set")}
              </TableCell>}
              {show("deadline") && <TableCell className="text-muted-foreground">
                <TargetDate deadline={project.deadline} />
              </TableCell>}
              {show("tasks") && <TableCell className="tabular-nums">{project.total}</TableCell>}
              {show("status") && <TableCell>
                <TaskStatusIndicator status={project.status ?? "todo"} />
              </TableCell>}
            </TableRow>
          ))}
        </TableBody>
      ))}
      {!groups.some(group => group.projects.length) && (
        <TableBody>
          <NoResults columns={columnCount}>
            <div className="py-4"><EmptyIllustration kind="cube" /><p className="mt-2">{uiText("No projects to show.")}</p></div>
          </NoResults>
        </TableBody>
      )}
    </Table>
  );
}

export function ProjectsPage({ departmentIdScope }: { departmentIdScope?: string } = {}) {
  const { t: uiText } = useMemberLanguage();
  const workspace = useWorkspace();
  const data = workspace?.data;
  const [params, setParams] = useSearchParams();
  const notify = useNotify();
  const search = params.get("search") ?? "";
  const createButton = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const timelineRef = useRef<{ centerToday: () => void }>(null);
  if (!data) return <LoadDirectory title="Projects" columns={5} />;
  const leadDepartments = data.departments
    .filter((d) => (d.leadIds ?? (d.leadId ? [d.leadId] : [])).includes(data.viewerId))
    .map((d) => d.name);
  const options = projectView(params);
  const scopedOptions = departmentIdScope
    ? { ...options, department: departmentIdScope }
    : options;
  const departmentId = departmentIdScope ?? (options.department === "all" ? null : options.department);
  const department = data.departments.find((item) => item.id === departmentId);
  const canCreate = departmentIdScope
    ? data.canManageProjects || department && (department.leadIds ?? (department.leadId ? [department.leadId] : [])).includes(data.viewerId)
    : data.canManageProjects || leadDepartments.length > 0;
  const projects = visibleProjects(data, scopedOptions, search);
  const groups = projectGroups(projects, data, scopedOptions.group);
  function setSearch(value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set("search", value);
    else next.delete("search");
    setParams(next, { replace: true });
  }
  function change(key: string, value: string) {
    if (departmentIdScope && key === "department") return;
    const next = new URLSearchParams(params);
    const defaults: Record<string, string> = { view: "list", department: "all", lead: "all", priority: "all", completion: "all", sort: "deadline", group: defaultProjectGrouping(scopedOptions.view), scale: "year" };
    if (value === defaults[key]) next.delete(key);
    else next.set(key, value);
    setParams(next);
  }
  function clearFilters() {
    const next = new URLSearchParams(params);
    for (const key of ["department", "lead", "priority", "completion", "search", "group", "sort", "columns", "scale"]) next.delete(key);
    setParams(next);
  }
  async function save(change: ProjectMutation) {
    if (change.action !== "save_project" || busy || !workspace) return;
    setBusy(true);
    try {
      await workspace.saveProject(change);
      setEditing(false);
      notify(
        "Project saved",
        "The project list and progress have been updated.",
        { variant: "success", href: null },
      );
    } catch (error) {
      notify(
        "Could not save project",
        error instanceof Error ? error.message : "Try again.",
        { variant: "error", href: null },
      );
    } finally {
      setBusy(false);
    }
  }
  const timeline = scopedOptions.view === "timeline";
  return (
    <>
      <section aria-label={uiText("Projects")} className={timeline ? "people-directory projects-timeline flex flex-col overflow-hidden" : "people-directory"}>
        <header className="people-directory-heading shrink-0">
          <h1 className="text-sm font-medium">{uiText("Projects")}</h1>
          <span className="ml-2 text-xs text-muted-foreground tabular-nums">
            {projects.length}
            <span className="sr-only"> {uiText(projects.length === 1 ? "project in current view" : "projects in current view")}</span>
          </span>
          {departmentId && (
            <span className="ml-3 min-w-0 truncate text-sm text-muted-foreground">
              {department?.name ?? uiText("Unknown department")}
            </span>
          )}
          {departmentId && !departmentIdScope && (
            <Button variant="ghost" size="sm" onClick={() => change("department", "all")}>{uiText("All projects")}</Button>
          )}
          {canCreate && (
            <Button ref={createButton} className="ml-auto" size="sm" disabled={busy} onFocus={warmProjectComposer} onPointerEnter={warmProjectComposer} onClick={() => setEditing(true)}>{uiText("+ New project")}</Button>
          )}
        </header>
        <div className="people-directory-toolbar shrink-0 flex-wrap gap-x-1.5 gap-y-1">
          <div className="min-w-40 flex-1">
            <Search label={uiText("Find projects")} value={search} onChange={setSearch} />
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            <div role="group" aria-label={uiText("Project layout")} className="flex items-center rounded-full bg-muted p-0.5">
              {(["list", "timeline"] as const).map(view => (
                <Button
                  key={view}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={`h-7 rounded-full px-3 ${scopedOptions.view === view ? "bg-background shadow-sm" : "text-foreground/75"}`}
                  aria-pressed={scopedOptions.view === view}
                  onClick={() => change("view", view)}
                >{uiText(view === "list" ? "List" : "Timeline")}</Button>
              ))}
            </div>
            {timeline && (
              <>
                <Choice id="project-timeline-scale" ariaLabel={uiText("Timeline scale")} value={scopedOptions.scale} onChange={value => change("scale", value)} options={[{ value: "month", label: uiText("Month") }, { value: "quarter", label: uiText("Quarter") }, { value: "year", label: uiText("Year") }]} />
                <Button variant="outline" className="rounded-full" size="sm" onClick={() => timelineRef.current?.centerToday()}>{uiText("Today")}</Button>
              </>
            )}
            <Choice
              id="project-filter-completion"
              ariaLabel={uiText("Project completion")}
              value={scopedOptions.completion}
              onChange={value => change("completion", value)}
              options={PROJECT_COMPLETION_OPTIONS.map(option => ({ ...option, label: uiText(option.label) }))}
            />
            <ProjectViewMenu data={data} options={scopedOptions} onChange={change} onReset={clearFilters} hideDepartmentFilter={Boolean(departmentIdScope)} />
          </div>
        </div>
        {timeline ? (
          <ProjectTimeline projects={projects} groups={groups} directory={data} scale={scopedOptions.scale} timelineRef={timelineRef} />
        ) : (
          <ProjectRows data={data} groups={groups} columns={scopedOptions.columns} />
        )}
      </section>
      {editing && canCreate && (
        <Suspense fallback={null}>
          <ProjectComposer
            onCloseAutoFocus={event => { event.preventDefault(); createButton.current?.focus(); }}
            category="production"
            members={data.members}
            taskLeadCategories={canCreate ? ["production", "marketing", "operations", "partnership-deliverables"] : []}
            initialDepartments={departmentIdScope && department ? [department.name] : []}
            busy={busy}
            onSave={save}
            onClose={() => setEditing(false)}
          />
        </Suspense>
      )}
    </>
  );
}
