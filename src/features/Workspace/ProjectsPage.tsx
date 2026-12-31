import { DirectoryHeader } from "../MemberPlatform/DirectoryHeader";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { Button } from "@libs/components/ui/button";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { osloDate } from "../ProjectManagement/model";
import { ProjectDirectory, ProjectDetailsSheet } from "./ProjectDirectory";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useWorkspace } from "./WorkspaceContext";
import { Search, LoadDirectory } from "./DirectoryComponents";
import { projectLayouts, ViewSwitch } from "../MemberPlatform/ViewSwitch";
import { ProjectViewMenu } from "./ProjectViewMenu";
import { ProjectTimeline } from "./ProjectTimeline";
import {
  PROJECT_COLUMNS,
  defaultProjectGrouping,
  projectView,
  projectVisibility,
  visibleProjectParams,
  moduleProjects,
  visibleProjects,
  projectGroups,
  acceptsProject,
  projectGroupChanges,
} from "./project-view";
import { useRestoreProjectFocus } from "./ProjectLink";
import type { WorkspaceDirectory } from "./types";
import { ProjectBoard } from "./ProjectBoard";
import type { ProjectInput, ProjectMutation } from "../ProjectManagement/types";
import { Choice } from "../ProjectManagement/TaskFields";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import "./people-directory.css";

const loadProjectComposer = () =>
  import("../ProjectManagement/ProjectComposer").then((module) => ({ default: module.ProjectComposer }));
const ProjectComposer = lazy(loadProjectComposer);
const warmProjectComposer = () => {
  void loadProjectComposer().catch(() => {});
};

type ProjectScope = { departmentIdScope?: string; moduleScope?: "business" };

export function ProjectsPage({ departmentIdScope, moduleScope }: ProjectScope = {}) {
  const directory = useWorkspace()?.data;
  const location = useLocation();
  const navigate = useNavigate();
  // Keep only IDs while the directory reloads after a grant change.
  const previous = useRef<ReturnType<typeof projectVisibility> | undefined>(undefined);
  useEffect(() => {
    if (!directory || (moduleScope && !directory.projectAccess)) return;
    const params = new URLSearchParams(location.search);
    const next = visibleProjectParams(params, directory, previous.current);
    previous.current = projectVisibility(directory);
    if (next.toString() !== params.toString()) {
      navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash }, { replace: true, state: location.state });
    }
  }, [directory, location, moduleScope, navigate]);
  if (!directory) return <LoadDirectory title="Projects" columns={5} />;
  if (moduleScope && !directory.projectAccess) return <Navigate to="/projects" replace />;
  return <ProjectViews
    key={`${directory.viewerId}:${directory.season}:${moduleScope ?? departmentIdScope ?? "all"}`}
    directory={directory}
    departmentIdScope={departmentIdScope}
    moduleScope={moduleScope}
  />;
}

function ProjectViews({ directory, moduleScope, departmentIdScope }: ProjectScope & { directory: WorkspaceDirectory }) {
  const { t: uiText } = useMemberLanguage();
  const workspace = useWorkspace();
  const data = moduleScope ? moduleProjects(directory, moduleScope) : directory;
  const [outsideProjectId, setOutsideProjectId] = useState<string>();
  const heading = useRestoreProjectFocus();
  const [params, setParams] = useSearchParams();
  const notify = useNotify();
  const search = params.get("search") ?? "";
  const createButton = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState<Partial<ProjectInput>>();
  const opener = useRef<HTMLButtonElement | null>(null);
  const [busy, setBusy] = useState(false);
  const timelineRef = useRef<{ centerToday: () => void }>(null);
  if (outsideProjectId && directory.projects.some(project => project.id === outsideProjectId)) {
    return <Navigate to={`/projects/${outsideProjectId}`} />;
  }
  const title = uiText(moduleScope ? "Business & Marketing projects" : "Projects");
  const leadDepartments = data.departments
    .filter((d) => (d.leadIds ?? (d.leadId ? [d.leadId] : [])).includes(data.viewerId))
    .map((d) => d.name);
  const options = projectView(params);
  const scopedOptions = {
    ...options,
    ...(departmentIdScope ? { department: departmentIdScope } : {}),
    ...(moduleScope ? { area: "all" as const } : {}),
  };
  const departmentId = departmentIdScope ?? (options.department === "all" ? null : options.department);
  const department = data.departments.find((item) => item.id === departmentId);
  const canCreate = departmentIdScope
    ? data.canManageProjects ||
      (department &&
        (department.leadIds ?? (department.leadId ? [department.leadId] : [])).includes(data.viewerId))
    : data.canManageProjects || leadDepartments.length > 0;
  const today = osloDate();
  const projects = visibleProjects(data, scopedOptions, search, today);
  const groups = projectGroups(projects, data, scopedOptions.group, uiText, options.view === "board");
  function change(key: string, value: string) {
    if (departmentIdScope && key === "department") return;
    // BrowserRouter writes the URL synchronously. A previous render can still be pending between clicks.
    const next = new URLSearchParams(window.location.search);
    const current = projectView(next);
    const defaults: Record<string, string> = {
      view: "list",
      area: "all",
      department: "all",
      lead: "all",
      priority: "all",
      completion: "all",
      status: "all",
      due: "all",
      search: "",
      sort: "deadline",
      group: defaultProjectGrouping(current.view),
      scale: "year",
    };
    if (key === "columns") {
      const toggled = value;
      value = PROJECT_COLUMNS.map(([column]) => column)
        .filter((column) => current.columns.includes(column) !== (column === toggled))
        .join(",");
    }
    if (key === "sort") next.delete("direction");
    if (key === "view" && value === "board" && next.get("group") === "none") next.delete("group");
    if (value === defaults[key]) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: key === "search" });
  }
  function sort(key: string) {
    const current = projectView(new URLSearchParams(window.location.search));
    if (key === current.sort) change("direction", current.descending ? "asc" : "desc");
    else change("sort", key);
  }
  function reset(section: "filters" | "display") {
    const next = new URLSearchParams(window.location.search);
    const keys =
      section === "filters"
        ? ["area", "department", "lead", "priority", "completion", "status", "due"]
        : ["view", "group", "sort", "direction", "columns", "scale", "collapsed"];
    for (const key of keys) next.delete(key);
    setParams(next);
  }
  async function save(change: ProjectMutation) {
    if (change.action !== "save_project" || busy || !workspace) return;
    setBusy(true);
    try {
      const next = await workspace.saveProject(change);
      const saved = next.projects.find(project => project.id === change.id);
      // A deliberate area choice can place a new project outside this module.
      if (moduleScope && saved && !saved.moduleKeys.includes(moduleScope)) setOutsideProjectId(saved.id);
      setEditing(undefined);
    } catch (error) {
      notify(uiText("Could not save project"), error instanceof Error ? error.message : uiText("Try again."), {
        variant: "error",
        href: null,
        action: { label: uiText("Reload projects"), onClick: () => void workspace.refresh() },
      });
    } finally {
      setBusy(false);
    }
  }
  function renderCreate(id: string, name: string, saving: boolean) {
    if (!canCreate || !acceptsProject(id, options.group)) return null;
    if (options.group === "department" && !data?.canManageProjects && !leadDepartments.includes(id)) return null;
    return (
      <MemberIconButton
        icon={IconPlus}
        label="Create project in {group}"
        values={{ group: name }}
        className="ml-auto text-muted-foreground hover:text-foreground"
        disabled={saving || busy}
        onFocus={warmProjectComposer}
        onPointerEnter={warmProjectComposer}
        onClick={(event) => {
          opener.current = event.currentTarget;
          setEditing(projectGroupChanges(options.group, id));
        }}
      />
    );
  }
  const board = options.view === "board";
  const timeline = scopedOptions.view === "timeline";
  return (
    <>
      <section
        aria-label={title}
        className={`people-directory project-directory ${timeline || board ? "overflow-hidden" : ""}`}
      >
        <DirectoryHeader title={title} headingRef={heading} count={<>
          {projects.length}
          <span className="sr-only"> {uiText(projects.length === 1 ? "project in current view" : "projects in current view")}</span>
        </>}>
          {departmentId && (
            <span className="ml-3 min-w-0 truncate text-sm text-muted-foreground">
              {department?.name ?? uiText("Unknown department")}
            </span>
          )}
          {departmentId && !departmentIdScope && (
            <Button variant="ghost" size="sm" onClick={() => change("department", "all")}>
              {uiText("All departments")}
            </Button>
          )}
          {canCreate && (
            <Button
              ref={createButton}
              variant="ghost"
              className="ml-auto text-muted-foreground"
              size="sm"
              disabled={busy}
              onFocus={warmProjectComposer}
              onPointerEnter={warmProjectComposer}
              onClick={() => {
                opener.current = null;
                setEditing({});
              }}
            >
              {uiText("+ New project")}
            </Button>
          )}
        </DirectoryHeader>
        <div className="people-directory-toolbar project-toolbar shrink-0 flex-wrap gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={options.lead === "all"}
            className="h-7 rounded-full px-3 text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-foreground"
            onClick={() => change("lead", "all")}
          >
            {uiText("All projects")}
          </Button>
          {timeline && (
            <>
              <Choice
                id="project-timeline-scale"
                ariaLabel={uiText("Timeline scale")}
                value={scopedOptions.scale}
                onChange={(value) => change("scale", value)}
                options={[
                  { value: "month", label: uiText("Month") },
                  { value: "quarter", label: uiText("Quarter") },
                  { value: "year", label: uiText("Year") },
                ]}
              />
              <Button
                variant="outline"
                className="rounded-full"
                size="sm"
                onClick={() => timelineRef.current?.centerToday()}
              >
                {uiText("Today")}
              </Button>
            </>
          )}
          <div data-tour-target="projects" className="project-actions ml-auto flex items-center gap-1.5">
            <div className="w-44">
              <Search
                outside
                label={uiText("Find projects")}
                value={search}
                onChange={(value) => change("search", value)}
              />
            </div>
            <ViewSwitch
              compact
              label="Project layout"
              options={projectLayouts}
              value={scopedOptions.view}
              onChange={(value) => change("view", value)}
            />
            <ProjectViewMenu
              data={data}
              options={scopedOptions}
              onChange={change}
              onReset={reset}
              hideAreaFilter={Boolean(moduleScope)}
              hideDepartmentFilter={Boolean(departmentIdScope)}
            />
            <ProjectDetailsSheet projects={projects} data={data} />
          </div>
        </div>
        {board ? (
          <ProjectBoard data={data} groups={groups} options={scopedOptions} renderCreate={renderCreate} />
        ) : timeline ? (
          <ProjectTimeline
            projects={projects}
            groups={groups}
            directory={data}
            scale={scopedOptions.scale}
            timelineRef={timelineRef}
          />
        ) : (
          <ProjectDirectory
            data={data}
            groups={groups}
            options={scopedOptions}
            today={today}
            onSort={sort}
            renderCreate={renderCreate}
          />
        )}
      </section>
      {editing && canCreate && (
        <Suspense fallback={null}>
          <ProjectComposer
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              (opener.current ?? createButton.current)?.focus();
            }}
            initialProperties={editing}
            category={(moduleScope ?? options.area) === "business" ? "marketing" : "production"}
            members={data.members}
            taskLeadCategories={
              canCreate ? ["production", "marketing", "operations", "partnership-deliverables"] : []
            }
            initialDepartments={departmentIdScope && department ? [department.name] : []}
            busy={busy}
            onSave={save}
            onClose={() => setEditing(undefined)}
          />
        </Suspense>
      )}
    </>
  );
}
