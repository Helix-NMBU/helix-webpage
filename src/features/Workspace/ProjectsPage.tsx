import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { useSearchParams } from "react-router-dom";
import { osloDate } from "../ProjectManagement/model";
import { ProjectDirectory, ProjectDetailsSheet } from "./ProjectDirectory";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useWorkspace } from "./WorkspaceContext";
import { Search, LoadDirectory } from "./DirectoryComponents";
import { ProjectViewMenu } from "./ProjectViewMenu";
import { ProjectTimeline } from "./ProjectTimeline";
import {
  PROJECT_COLUMNS,
  defaultProjectGrouping,
  projectView,
  visibleProjects,
  projectGroups,
} from "./project-view";
import type { ProjectMutation } from "../ProjectManagement/types";
import { Choice } from "../ProjectManagement/TaskFields";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import "./people-directory.css";

const loadProjectComposer = () =>
  import("../ProjectManagement/ProjectComposer").then((module) => ({ default: module.ProjectComposer }));
const ProjectComposer = lazy(loadProjectComposer);
const warmProjectComposer = () => {
  void loadProjectComposer().catch(() => {});
};

export function ProjectsPage({ departmentIdScope }: { departmentIdScope?: string } = {}) {
  const { t: uiText } = useMemberLanguage();
  const workspace = useWorkspace();
  const data = workspace?.data;
  const [params, setParams] = useSearchParams();
  // The router may still be rendering the previous click when another setting changes.
  const pending = useRef(params);
  useLayoutEffect(() => {
    pending.current = params;
  }, [params]);
  function apply(next: URLSearchParams, replace = false) {
    pending.current = next;
    setParams(next, { replace });
  }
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
  const scopedOptions = departmentIdScope ? { ...options, department: departmentIdScope } : options;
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
    const next = new URLSearchParams(pending.current);
    const current = projectView(next);
    const defaults: Record<string, string> = {
      view: "list",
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
    apply(next, key === "search");
  }
  function sort(key: string) {
    if (key === options.sort) change("direction", options.descending ? "asc" : "desc");
    else change("sort", key);
  }
  function reset(section: "filters" | "display") {
    const next = new URLSearchParams(pending.current);
    const keys =
      section === "filters"
        ? ["department", "lead", "priority", "completion", "status", "due"]
        : ["view", "group", "sort", "direction", "columns", "scale"];
    for (const key of keys) next.delete(key);
    apply(next);
  }
  async function save(change: ProjectMutation) {
    if (change.action !== "save_project" || busy || !workspace) return;
    setBusy(true);
    try {
      await workspace.saveProject(change);
      setEditing(false);
      notify("Project saved", "The project list and progress have been updated.", {
        variant: "success",
        href: null,
      });
    } catch (error) {
      notify("Could not save project", error instanceof Error ? error.message : "Try again.", {
        variant: "error",
        href: null,
      });
    } finally {
      setBusy(false);
    }
  }
  const timeline = scopedOptions.view === "timeline";
  return (
    <>
      <section
        aria-label={uiText("Projects")}
        className={`people-directory project-directory ${timeline ? "projects-timeline flex flex-col overflow-hidden" : ""}`}
      >
        <header className="people-directory-heading shrink-0">
          <h1 className="text-sm font-medium">{uiText("Projects")}</h1>
          <span className="ml-2 text-xs text-muted-foreground tabular-nums">
            {projects.length}
            <span className="sr-only">
              {" "}
              {uiText(projects.length === 1 ? "project in current view" : "projects in current view")}
            </span>
          </span>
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
              onClick={() => setEditing(true)}
            >
              {uiText("+ New project")}
            </Button>
          )}
        </header>
        <div className="people-directory-toolbar project-toolbar shrink-0 flex-wrap gap-1">
          <div className="flex items-center gap-1">
            {[
              ["all", "All projects"],
              [data.viewerId, "Projects I lead"],
            ].map(([value, label]) => (
              <Button
                key={value}
                variant="ghost"
                size="sm"
                aria-pressed={options.lead === value}
                className="h-7 rounded-full px-3 text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-foreground"
                onClick={() => change("lead", value)}
              >
                {uiText(label)}
              </Button>
            ))}
          </div>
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
          <div className="project-actions ml-auto flex items-center gap-1.5">
            <div className="w-44">
              <Search
                outside
                label={uiText("Find projects")}
                value={search}
                onChange={(value) => change("search", value)}
              />
            </div>
            <ProjectViewMenu
              data={data}
              options={scopedOptions}
              onChange={change}
              onReset={reset}
              hideDepartmentFilter={Boolean(departmentIdScope)}
            />
            <ProjectDetailsSheet projects={projects} data={data} />
          </div>
        </div>
        {timeline ? (
          <ProjectTimeline
            projects={projects}
            groups={groups}
            directory={data}
            scale={scopedOptions.scale}
            timelineRef={timelineRef}
          />
        ) : (
          <ProjectDirectory data={data} groups={groups} options={scopedOptions} today={today} onSort={sort} />
        )}
      </section>
      {editing && canCreate && (
        <Suspense fallback={null}>
          <ProjectComposer
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              createButton.current?.focus();
            }}
            category="production"
            members={data.members}
            taskLeadCategories={
              canCreate ? ["production", "marketing", "operations", "partnership-deliverables"] : []
            }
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
