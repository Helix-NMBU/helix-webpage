import { MemberDetailSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  IconChevronDown,
  IconLayoutSidebarRight,
  IconStar,
  IconStarFilled,
} from "@tabler/icons-react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { Button } from "@libs/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Command, CommandInput, CommandItem, CommandList, CommandEmpty } from "@libs/components/ui/command";
import { Skeleton } from "@libs/components/ui/skeleton";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { clearProjectWorkspaceCache, projectRepository, ProjectRequestError } from "../ProjectManagement/repository";
import type { ProjectWorkspace, ProjectMutation } from "../ProjectManagement/types";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useWorkspace } from "./WorkspaceContext";
import { useProfilePreferences } from "./profile-preferences";
import { taskFields, memberWork, filterTasks, properties, projectProperties, defaults } from "./profile-view";
import { FilterChips, ProfileControls, pill, circle } from "./ProfileControls";
import { ProfileIssues, ProfileProjects } from "./ProfileWork";
import { ProfileDetails } from "./ProfileDetails";
import type { WorkspaceMember, WorkspaceDirectory } from "./types";
import "./member-profile.css";

export default function MemberProfile() {
  const { memberId, view = "assigned" } = useParams();
  const { t } = useMemberLanguage();
  const directory = useWorkspace();
  const data = directory?.data;
  if (!data)
    return directory?.loading ? (
      <MemberDetailSkeleton />
    ) : (
      <Button onClick={() => void directory?.refresh()}>{t("Try again")}</Button>
    );
  const member = data.members.find((item) => item.id === memberId);
  if (!member || !["assigned", "created", "projects"].includes(view))
    return <Navigate to="/members" replace />;
  // The shell already drops work on lost access. Additions must preserve an open composer.
  const scope = JSON.stringify([member.id, data.viewerId, data.season, data.projectAccess]);
  return <Profile key={scope} member={member} data={data} view={view} />;
}

function Profile({
  data,
  member,
  view,
}: {
  data: WorkspaceDirectory;
  member: WorkspaceMember;
  view: string;
}) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const notify = useNotify();
  const { t } = useMemberLanguage();
  const { preferences, toggle } = useProfilePreferences(data.viewerId);
  const detailsKey = "helix-profile-details:" + data.viewerId;
  const [details, setDetails] = useState(() => {
    try {
      return localStorage.getItem(detailsKey) === "open";
    } catch {
      return false;
    }
  });
  const [switching, setSwitching] = useState(false);
  const [snapshot, setWork] = useState<ProjectWorkspace>();
  // Directory and task requests may resolve in either order. Never expose a
  // removed project via the issue rows, milestone filters or task composer.
  const work = useMemo(() => {
    if (!snapshot || !data.projectAccess) return;
    const visible = new Set(data.projects.filter(p => p.season === snapshot.season).map(p => p.id));
    const projects = snapshot.projects.filter(p => p.season === snapshot.season && visible.has(p.id));
    const ids = new Set(projects.map(project => project.id));
    const tasks = snapshot.tasks.filter(task => task.season === snapshot.season && (!task.projectId || ids.has(task.projectId)));
    return { ...snapshot, projects, tasks };
  }, [data, snapshot]);
  const refresh = useWorkspace()?.refresh;
  const mounted = useRef(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const saving = useRef(false);
  const projects = view === "projects";
  const self = member.id === data.viewerId;
  const settings = preferences[member.id] ?? {};
  const path = "/members/" + member.id;
  const state = {
    directorySearch:
      typeof location.state?.directorySearch === "string" ? location.state.directorySearch : "",
  };
  const back = "/members" + (state.directorySearch ? "?" + state.directorySearch : "");
  const checkScope = useCallback((next: ProjectWorkspace) => {
    if (next.viewerId !== data.viewerId || (data.season && next.season !== data.season)) {
      throw new ProjectRequestError("Please reopen the workspace.", 403);
    }
    return next;
  }, [data.viewerId, data.season]);
  const fail = useCallback((error: unknown, reload?: () => void) => {
    const status = error instanceof ProjectRequestError ? error.status : 0;
    const denied = [401, 403, 404].includes(status);
    if (!reload || denied) {
      clearProjectWorkspaceCache();
      setWork(undefined);
      setFailed(true);
    }
    if (status === 401) navigate("/login", { replace: true });
    else if (denied) void refresh?.();
    notify(t(reload ? "Could not update task" : "Could not load tasks"),
      error instanceof Error ? t(error.message) : t("Try again."), {
        variant: "error", href: null,
        action: reload && !denied ? { label: t("Reload"), onClick: reload } : undefined,
      });
  }, [navigate, notify, refresh, t]);
  const load = useCallback(async () => {
    if (!mounted.current || !data.projectAccess || saving.current) return;
    const request = ++generation.current;
    setFailed(false);
    try {
      const next = await (await projectRepository()).load();
      if (request === generation.current) setWork(checkScope(next));
    } catch (error) {
      if (request === generation.current) fail(error);
    }
  }, [data.projectAccess, checkScope, fail]);
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      generation.current++;
    };
  }, [load]);
  async function save(mutation: ProjectMutation) {
    if (!mounted.current || saving.current || !work) return false;
    saving.current = true;
    setBusy(true);
    generation.current++;
    try {
      const next = await (await projectRepository()).mutate(mutation);
      if (!mounted.current) return false;
      setWork(checkScope(next));
      window.dispatchEvent(new Event("helix-workspace-updated"));
      return true;
    } catch (error) {
      if (mounted.current) fail(error, () => void load());
      return false;
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function toggleDetails() {
    if (projects) return;
    try {
      localStorage.setItem(detailsKey, details ? "closed" : "open");
    } catch {
      /* Keep the current view in memory. */
    }
    setDetails(!details);
  }
  useShortcut("mod+i", toggleDetails, { description: "Toggle member details" });
  const tasks = data.projectAccess ? (work?.tasks ?? []) : [];
  const fields = taskFields(data, tasks);
  const scope = memberWork(data, tasks, member.id);
  const visible = filterTasks(view === "created" ? scope.created : scope.assigned, params);
  const options = projects ? projectProperties : properties;
  const columns = params.has("columns")
    ? options.filter((name) => params.get("columns")!.split(",").includes(name))
    : projects
      ? projectProperties
      : defaults;
  function change(key: string, value?: string) {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(key);
    else next.set(key, value);
    if (key === "group" && value === next.get("subgroup")) next.delete("subgroup");
    if (key === "sort") next.delete("reverse");
    setParams(next, { replace: true, state });
  }
  const controls = { projects, fields, params, change };
  const favorite = (
    <Button
      size="icon-sm"
      variant="ghost"
      className="size-6 text-muted-foreground"
      role="switch"
      aria-checked={!!settings.favorite}
      aria-label={t(settings.favorite ? "Remove from favorites" : "Add to favorites")}
      title={t(settings.favorite ? "Remove from favorites" : "Add to favorites")}
      onClick={() => toggle(member.id, "favorite")}
    >
      {settings.favorite ? <IconStarFilled className="text-amber-500" /> : <IconStar />}
    </Button>
  );
  return (
    <section
      aria-label={member.name + " profile"}
      className="member-profile flex min-h-0 flex-1 flex-col text-[13px]"
    >
      <header className="flex h-member-header shrink-0 items-center gap-1 border-b px-2">
        <h1 className="min-w-0">
          <Popover open={switching} onOpenChange={setSwitching}>
            <PopoverTrigger asChild>
              <Button
                className="h-7 max-w-full gap-1.5 px-1.5 text-[13px] [&_[data-slot=avatar]]:size-4"
                variant="ghost"
                aria-label="Open user"
              >
                <AssigneeAvatars assigneeIds={[member.id]} members={[member]} assignmentRole="member" />
                <span className="truncate">{member.name}</span>
                <IconChevronDown className="size-3" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-1">
              <Command>
                <CommandInput placeholder="Open user…" aria-label="Open user" autoFocus />
                <CommandList>
                  <CommandEmpty>No matching members</CommandEmpty>
                  {data.members.map((m) => (
                    <CommandItem
                      key={m.id}
                      value={m.id}
                      keywords={[m.name]}
                      onSelect={() => {
                        setSwitching(false);
                        navigate("/members/" + m.id + (view === "assigned" ? "" : "/" + view), { state });
                      }}
                    >
                      <AssigneeAvatars assigneeIds={[m.id]} members={[m]} assignmentRole="member" />
                      {m.name}
                    </CommandItem>
                  ))}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </h1>
        {!self && favorite}
        <Link className="ml-auto px-2 text-xs text-muted-foreground hover:text-foreground" to={back}>
          {t("Members")}
        </Link>
      </header>
      <div className="flex h-11 shrink-0 items-center justify-between gap-1 px-2">
        <nav aria-label="Member views" className="flex gap-1.5">
          {["Assigned", "Created", "Projects"].map((label) => (
            <Button asChild key={label} size="sm" variant="outline" className={pill}>
              <NavLink end state={state} to={path + (label === "Assigned" ? "" : "/" + label.toLowerCase())}>
                {label}
              </NavLink>
            </Button>
          ))}
        </nav>
        <div className="flex gap-1.5">
          <ProfileControls {...controls} columns={columns} />
          {!projects && (
            <Button
              variant="outline"
              size="icon-sm"
              className={circle}
              aria-label={details ? "Close details" : "Open details"}
              title={(details ? "Close" : "Open") + " details (⌘ I)"}
              aria-expanded={details}
              onClick={toggleDetails}
            >
              <IconLayoutSidebarRight />
            </Button>
          )}
        </div>
      </div>
      <FilterChips {...controls} />
      <div className="profile-body flex min-h-0 flex-1 gap-3 px-2 pb-2">
        <div className="profile-work flex min-w-0 flex-1 flex-col overflow-hidden">
          {data.projectAccess && !work ? (
            failed ? (
              <Button variant="outline" className="m-auto" onClick={() => void load()}>
                {t("Try again")}
              </Button>
            ) : (
              <Skeleton aria-label="Loading issues" className="h-9" />
            )
          ) : projects ? (
            <ProfileProjects
              data={data}
              projects={scope.projects}
              columns={columns}
              params={params}
              sort={(key) =>
                key === (params.get("sort") ?? "Name")
                  ? change("reverse", params.has("reverse") ? undefined : "1")
                  : change("sort", key)
              }
            />
          ) : !data.projectAccess || !work ? (
            <p className="m-auto text-muted-foreground">{t("Project access required")}</p>
          ) : (
            <ProfileIssues
              key={member.id + view}
              workspace={work}
              tasks={visible}
              params={params}
              fields={fields}
              columns={columns}
              busy={busy}
              save={save}
              assignee={view === "assigned" ? member.id : undefined}
            />
          )}
        </div>
        {!projects && details && (
          <ProfileDetails
            member={member}
            self={self}
            projects={scope.projects}
            fields={fields}
            tasks={visible}
            params={params}
            change={change}
            favorite={favorite}
          />
        )}
      </div>
    </section>
  );
}
