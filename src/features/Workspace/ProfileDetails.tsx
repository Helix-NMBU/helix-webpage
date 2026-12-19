import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { IconDots, IconCube } from "@tabler/icons-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@libs/components/ui/tabs";
import { Button } from "@libs/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "@libs/components/ui/dropdown-menu";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { PriorityIndicator } from "../ProjectManagement/MilestoneTableControls";
import { getAccessDirectory } from "../MemberPlatform/member-access-api";
import { useMemberFeatureAccess } from "../MemberPlatform/MemberFeatureAccess";
import { useMemberAccount } from "../MemberPlatform/MemberAccountContext";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { taskGroups, type Fields } from "./profile-view";
import type { WorkspaceMember, WorkspaceProject } from "./types";
import type { Task, TaskPriority } from "../ProjectManagement/types";
import type { Change } from "./ProfileControls";

function relative(value: string, now: number) {
  const seconds = (Date.parse(value) - now) / 1000;
  if (!Number.isFinite(seconds)) return "—";
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ] as const;
  const unit = units.find(([, length]) => Math.abs(seconds) >= length);
  return unit ? new Intl.RelativeTimeFormat("en").format(Math.trunc(seconds / unit[1]), unit[0]) : "just now";
}

export function ProfileDetails({
  member,
  self,
  projects,
  tasks,
  fields,
  change,
  params,
  favorite,
}: {
  member: WorkspaceMember;
  self: boolean;
  projects: WorkspaceProject[];
  tasks: Task[];
  fields: Fields;
  change: Change;
  params: URLSearchParams;
  favorite: ReactNode;
}) {
  const account = useMemberAccount();
  const location = useLocation();
  const canManage = useMemberFeatureAccess().canAccess("member_access.manage");
  const owner = useRef<string | null>(null);
  const notify = useNotify();
  const [contact, setContact] = useState<{ id: string; email: string }>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (self || !canManage) return;
    let cancelled = false;
    void getAccessDirectory(owner)
      .then((result) => {
        if (!cancelled) setContact(result.members.find((m) => m.id === member.id));
      })
      .catch(() => {
        if (!cancelled)
          notify("Could not load contact details", "Reopen details to try again.", {
            variant: "error",
            href: null,
          });
      });
    return () => {
      cancelled = true;
    };
  }, [member.id, self, canManage, notify]);
  const email = self ? account?.email : canManage && contact?.id === member.id ? contact.email : null;
  const summary = [
    ["category", "Labels"],
    ["priority", "Priority"],
    ["project", "Projects"],
  ] as const;
  return (
    <aside aria-label="Member details" className="profile-details flex min-h-0 flex-col gap-2 overflow-auto">
      <div className="flex items-center gap-2.5 rounded-xl border bg-card p-3 shadow-sm">
        <span className="[&_[data-slot=avatar]]:size-11 [&_[data-slot=avatar-fallback]]:text-base">
          <AssigneeAvatars assigneeIds={[member.id]} members={[member]} assignmentRole="member" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-medium" title={member.name}>
            {member.name}
          </h2>
          <p className="truncate text-[13px] text-muted-foreground">
            {email?.split("@")[0] || member.role}
            {member.lastSeenAt && <> · Last seen {relative(member.lastSeenAt, now)}</>}
          </p>
        </div>
        {self ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Open menu">
                <IconDots />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to="/profile">Edit profile</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          favorite
        )}
      </div>
      <dl className="grid grid-cols-[minmax(4rem,26%)_minmax(0,1fr)] gap-x-3 gap-y-5 rounded-xl border bg-card px-3 py-5 shadow-sm [&_dt]:text-xs [&_dt]:text-muted-foreground">
        {email && (
          <>
            <dt>Email</dt>
            <dd className="break-all">
              <a className="hover:underline" href={"mailto:" + email}>
                {email}
              </a>
            </dd>
          </>
        )}
        <dt>Oslo time</dt>
        <dd>
          {new Intl.DateTimeFormat("en-US", {
            timeZone: "Europe/Oslo",
            hour: "numeric",
            minute: "2-digit",
          }).format(now)}
        </dd>
        {member.helixRole && (
          <>
            <dt>Title</dt>
            <dd>{member.helixRole}</dd>
          </>
        )}
        <dt>Joined</dt>
        <dd title={member.joinedAt ? new Date(member.joinedAt).toLocaleString() : undefined}>
          {member.joinedAt ? relative(member.joinedAt, now) : "—"}
        </dd>
        {projects.length > 0 && (
          <>
            <dt>Projects</dt>
            <dd className="space-y-2">
              {projects.slice(0, 3).map((project) => (
                <Link
                  className="flex items-center gap-1.5 hover:underline"
                  key={project.id}
                  to={"/projects/" + project.id}
                >
                  <IconCube className="size-3.5 shrink-0 text-muted-foreground" />
                  {project.name}
                </Link>
              ))}
              {projects.length > 3 && (
                <Link
                  className="block text-muted-foreground hover:underline"
                  to={"/members/" + member.id + "/projects"}
                  state={location.state}
                >
                  View all {projects.length} projects
                </Link>
              )}
            </dd>
          </>
        )}
      </dl>
      {tasks.length > 0 && (
        <Tabs defaultValue="category" className="flex-1 rounded-xl border bg-card p-3 shadow-sm">
          <TabsList className="w-full gap-1.5 bg-transparent p-0" aria-label="Issue breakdown">
            {summary.map(([key, label]) => (
              <TabsTrigger
                key={key}
                value={key}
                className="h-7 rounded-full border bg-muted text-xs data-active:bg-accent"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {summary.map(([key]) => (
            <TabsContent key={key} value={key}>
              {taskGroups(tasks, fields, key)
                .sort((a, b) => b.tasks.length - a.tasks.length)
                .map((row) => (
                  <Button
                    key={row.value}
                    disabled={!row.value}
                    aria-pressed={params.get(key) === row.value}
                    className="h-11 w-full justify-start px-2 text-[13px] aria-pressed:bg-muted"
                    variant="ghost"
                    onClick={() => change(key, params.get(key) === row.value ? undefined : row.value)}
                  >
                    {key === "priority" ? (
                      <PriorityIndicator priority={row.value as TaskPriority} />
                    ) : key === "project" ? (
                      <IconCube />
                    ) : (
                      <span className="size-2 rounded-full bg-[var(--chart-2)]" />
                    )}
                    <span className="truncate">{row.label}</span>
                    <span className="ml-auto text-muted-foreground">{row.tasks.length}</span>
                  </Button>
                ))}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </aside>
  );
}
