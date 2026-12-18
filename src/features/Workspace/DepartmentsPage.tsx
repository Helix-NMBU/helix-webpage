import { departmentAccess, departmentMemberIds } from "../ProjectManagement/permissions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@libs/components/ui/table";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { useWorkspace } from "./WorkspaceContext";
import {
  Directory,
  NoResults,
  LoadDirectory,
} from "./DirectoryComponents";
import { IconCheck, IconCube } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@libs/components/ui/badge";
import { ORGANIZATION_DEPARTMENTS } from "../ProjectManagement/types";
import { getDepartmentIcon } from "./department-icons";
import { departmentPath } from "./types";
import { preloadMemberPage } from "../MemberPlatform/member-pages";

export function DepartmentsPage() {
  const workspace = useWorkspace();
  const data = workspace?.data;
  const navigate = useNavigate();
  if (!data) return <LoadDirectory title="Departments" columns={5} />;
  const departments = ORGANIZATION_DEPARTMENTS.map((name) =>
    data.departments.find((d) => d.name === name),
  )
    .filter((department) => department !== undefined)
    .sort(
      (a, b) =>
        Number(b.memberIds.includes(data.viewerId)) -
        Number(a.memberIds.includes(data.viewerId)),
    );
  return (
    <Directory title="Departments">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Leads</TableHead>
            <TableHead>Membership</TableHead>
            <TableHead>Members</TableHead>
            <TableHead>Active projects</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {departments.map((d) => {
            const DepartmentIcon = getDepartmentIcon(d.name);
            const joined = d.memberIds.includes(data.viewerId);
            const canOpen = joined || data.canManageProjects;
            const memberIds = departmentMemberIds(d);
            const members = memberIds.filter((id) => data.members.some((m) => m.id === id));
            return (
              <TableRow
                key={d.id}
                className={canOpen ? undefined : "opacity-70 grayscale"}
              >
                <TableCell className="py-4 pl-4 font-medium">
                  <span className="inline-flex items-center gap-2">
                    <DepartmentIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    {canOpen ? (
                      <button
                        type="button"
                        className="hover:underline"
                        onFocus={() => preloadMemberPage(departmentPath(d.name))}
                        onPointerEnter={() => preloadMemberPage(departmentPath(d.name))}
                        onClick={() => navigate(departmentPath(d.name))}
                      >
                        {d.name}
                      </button>
                    ) : (
                      <span>{d.name}</span>
                    )}
                  </span>
                </TableCell>
                <TableCell>
                  <AssigneeAvatars
                    assigneeIds={d.leadIds ?? (d.leadId ? [d.leadId] : [])}
                    members={data.members}
                    assignmentRole="lead"
                    showNames
                  />
                </TableCell>
                <TableCell>
                  {joined ? (
                    <Badge variant="outline" className="gap-1 font-normal">
                      <IconCheck aria-hidden="true" className="size-3" />
                      {departmentAccess(d, data.viewerId) === "lead" ? "Lead" : departmentAccess(d, data.viewerId) === "viewer" ? "Viewer" : "Member"}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">Not a member</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <AssigneeAvatars
                      assigneeIds={members}
                      members={data.members}
                      assignmentRole="member"
                    />
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {memberIds.length}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    <IconCube
                      aria-hidden="true"
                      className="size-4 text-muted-foreground"
                    />
                    {
                      data.projects.filter(
                        (p) =>
                          p.departments.includes(d.name) &&
                          (p.total === 0 || p.done < p.total),
                      ).length
                    }
                  </span>
                </TableCell>
              </TableRow>
            );
          })}
          {!departments.length && (
            <NoResults columns={5}>No departments to show.</NoResults>
          )}
        </TableBody>
      </Table>
    </Directory>
  );
}
