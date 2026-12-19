import { useCallback, useEffect, useRef, useState } from "react";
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
  IconBell,
  IconChevronDown,
  IconLayoutSidebarRight,
  IconStar,
  IconStarFilled,
} from "@tabler/icons-react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { SidebarTrigger } from "@libs/components/ui/sidebar";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Command, CommandInput, CommandItem, CommandList, CommandEmpty } from "@libs/components/ui/command";
import { Skeleton } from "@libs/components/ui/skeleton";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { projectRepository, ProjectRequestError } from "../ProjectManagement/repository";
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
  const directory = useWorkspace();
  const data = directory?.data;
  if (!data)
    return directory?.loading ? (
      <Skeleton className="m-3 h-10" />
    ) : (
      <Button onClick={() => void directory?.refresh()}>Try again</Button>
    );
  const member = data.members.find((item) => item.id === memberId);
  if (!member || !["assigned", "created", "projects"].includes(view))
    return <Navigate to="/members" replace />;
  return <Profile key={data.viewerId} member={member} data={data} view={view} />;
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
  const [work, setWork] = useState<ProjectWorkspace>();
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
  const load = useCallback(async () => {
    const request = ++generation.current;
    setFailed(false);
    if (!data.projectAccess) {
      setWork(undefined);
      return;
    }
    try {
      const next = await (await projectRepository()).load();
      if (request !== generation.current) return;
      if (next.viewerId !== data.viewerId) throw new Error("Please reopen the workspace.");
      setWork(next);
    } catch (error) {
      if (request !== generation.current) return;
      setFailed(true);
      setWork(undefined);
      notify("Could not load tasks", error instanceof Error ? error.message : "Try again.", {
        variant: "error",
        href: null,
      });
    }
  }, [data.viewerId, data.projectAccess, notify]);
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);
  async function save(mutation: ProjectMutation) {
    if (saving.current || !data.projectAccess) return false;
    saving.current = true;
    setBusy(true);
    const request = generation.current;
    try {
      const next = await (await projectRepository()).mutate(mutation);
      window.dispatchEvent(new Event("helix-workspace-updated"));
      if (generation.current !== request || next.viewerId !== data.viewerId) return false;
      setWork(next);
      notify("Task saved", "Changes have been saved.", { variant: "success", href: null });
      return true;
    } catch (error) {
      if (request !== generation.current) return false;
      if (error instanceof ProjectRequestError && [401, 403].includes(error.status)) {
        setWork(undefined);
        setFailed(true);
      }
      notify("Could not save task", error instanceof Error ? error.message : "Try again.", {
        variant: "error",
        href: null,
        action: { label: "Reload tasks", onClick: () => void load() },
      });
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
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
      aria-label={settings.favorite ? "Remove from favorites" : "Add to favorites"}
      title={settings.favorite ? "Remove from favorites" : "Add to favorites"}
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
      <header className="flex h-11 shrink-0 items-center gap-1 border-b px-2">
        <SidebarTrigger aria-label="Toggle Sidebar" />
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
        {!self && (
          <>
            {favorite}
            {data.projectAccess && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    size="icon-sm"
                    className="size-6 text-muted-foreground"
                    variant="ghost"
                    aria-label="Setup user view notifications"
                    title="Setup user view notifications"
                  >
                    <IconBell className={settings.assigned || settings.completed ? "fill-current" : ""} />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-80 space-y-3 text-[13px]">
                  <h2 className="font-medium">Send inbox notifications for</h2>
                  {(
                    [
                      ["assigned", "The user is assigned an issue"],
                      ["completed", "An issue is marked completed or canceled"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2">
                      <Checkbox checked={!!settings[key]} onCheckedChange={() => toggle(member.id, key)} />
                      {label}
                    </label>
                  ))}
                  <p className="text-xs text-muted-foreground">
                    Alerts appear while Helix is open in this browser.
                  </p>
                </PopoverContent>
              </Popover>
            )}
          </>
        )}
        <Link className="ml-auto px-2 text-xs text-muted-foreground hover:text-foreground" to={back}>
          Members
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
                Try again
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
            <p className="m-auto text-muted-foreground">Project access required</p>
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
