import { DirectoryHeader } from "../MemberPlatform/DirectoryHeader";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useProfileFavorites } from "./profile-preferences";
import { ListGroup, useListGroups } from "../ProjectManagement/ListGroup";
import { departmentAccess } from "../ProjectManagement/permissions";
import { useRef, useState } from "react";
import { IconAdjustmentsHorizontal, IconArrowDown, IconArrowUp, IconFilter2, IconPencil, IconX } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { useLatestSearchParams } from "../MemberPlatform/useLatestSearchParams";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@libs/components/ui/tabs";
import { useMemberFeatureAccess } from "../MemberPlatform/MemberFeatureAccess";
import { MemberAccessEditor } from "./MemberAccessEditor";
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
import {
  Search,
  NoResults,
  LoadDirectory,
} from "./DirectoryComponents";
import type { FormEvent } from "react";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Badge } from "@libs/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel, DropdownMenuCheckboxItem, DropdownMenuSeparator, DropdownMenuItem } from "@libs/components/ui/dropdown-menu";
import "./people-directory.css";
import { Choice, Field } from "../ProjectManagement/TaskFields";
import { MEMBER_COLUMNS, memberDepartments, memberGroups, memberView } from "./member-view";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import type {
  MemberChange,
  WorkspaceDirectory,
  WorkspaceMember,
} from "./types";
import { monthDate, seenDate } from "./DirectoryComponents";
function MemberEditor({
  member,
  data,
  busy,
  onSave,
  onClose,
  canManageAccess,
  setBusy,
  onAccessSaved,
  onCloseAutoFocus,
}: {
  onCloseAutoFocus: (event: Event) => void;
  canManageAccess: boolean;
  setBusy: (busy: boolean) => void;
  onAccessSaved: () => void;
  member: WorkspaceMember;
  data: WorkspaceDirectory;
  busy: boolean;
  onSave: (change: MemberChange) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useMemberLanguage();
  const [name, setName] = useState(member.name);
  const [helixRole, setHelixRole] = useState(member.helixRole ?? "");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy)
      await onSave({
        action: "save_member",
        id: member.id,
        expectedRevision: member.revision,
        name,
        helixRole: helixRole.trim() || null,
        departments: data.departments.map(d => ({ id: d.id, revision: d.revision, member: d.memberIds.includes(member.id), lead: (d.leadIds ?? (d.leadId ? [d.leadId] : [])).includes(member.id), access: departmentAccess(d, member.id) })),
      });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto"
        showCloseButton={!busy}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{t("Edit member")}</DialogTitle>
          <DialogDescription>
            {t("Manage member details, department access, and feature access.")}
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={canManageAccess ? "access" : "details"}>
          <TabsList aria-label={t("Member settings")}>
            {data.canAdmin && <TabsTrigger value="details" disabled={busy}>{t("Details")}</TabsTrigger>}
            {canManageAccess && <TabsTrigger value="access" disabled={busy}>{t("Access")}</TabsTrigger>}
          </TabsList>
          {data.canAdmin && <TabsContent value="details">
            <form className="space-y-4" onSubmit={(event) => void submit(event)}>
              <fieldset disabled={busy} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="member-name">{t("Name")}</Label>
                  <Input
                    autoFocus
                    id="member-name"
                    maxLength={160}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="member-title">{t("Assigned Helix Position")}</Label>
                  <Input
                    id="member-title"
                    maxLength={150}
                    value={helixRole}
                    onChange={(e) => setHelixRole(e.target.value)}
                  />
                </div>

              </fieldset>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={onClose}
                >
                  {t("Cancel")}
                </Button>
                <Button type="submit" disabled={busy}>
                  {t(busy ? "Saving…" : "Save member")}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>}
          {canManageAccess && <TabsContent value="access">
            <MemberAccessEditor member={member} data={data} busy={busy} setBusy={setBusy} onSaved={onAccessSaved} />
          </TabsContent>}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

export function MembersPage() {
  const data = useWorkspace()?.data;
  const access = useMemberFeatureAccess();
  const canManageAccess = access.canAccess("member_access.manage");
  if (!data) return <LoadDirectory title="Members" columns={4} />;
  // Keep drafts during ordinary refreshes. A different viewer, season or set
  // of teams must never submit the previous editor's assignments.
  const scope = JSON.stringify([
    access.authUserId, data.viewerId, data.season, data.canAdmin, canManageAccess,
    data.departments.map(team => [team.id, team.season]).sort(),
  ]);
  return <MemberDirectory key={scope} data={data} canManageAccess={canManageAccess} />;
}

function MemberDirectory({ data, canManageAccess }: { data: WorkspaceDirectory; canManageAccess: boolean }) {
  const { t } = useMemberLanguage();
  const disclosure = useListGroups();
  const workspace = useWorkspace();
  const notify = useNotify();

  const opener = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = (event: Event) => { event.preventDefault(); opener.current?.focus(); };
  const [editing, setEditing] = useState<WorkspaceMember | null>(null);
  const [busy, setBusy] = useState(false);
  const { params, latestParams, updateParams: replaceParams } = useLatestSearchParams();
  const search = params.get("search") ?? "";
  const options = memberView(params);
  const favorites = useProfileFavorites(data);
  const favoritesOnly = params.get("favorites") === "1";
  const canEdit = data.canAdmin || canManageAccess;
  const groups = memberGroups(favoritesOnly ? { ...data, members: favorites } : data, options, search);
  const columnCount = 1 + options.columns.length + (canEdit ? 1 : 0);
  const changeView = (key: string, value: string) => {
    const next = new URLSearchParams(latestParams.current);
    if (!value && key !== "columns") next.delete(key);
    else next.set(key, value);
    replaceParams(next);
  };
  // Toggles build on the newest choice, which may not be on screen yet.
  const latestView = () => memberView(latestParams.current);
  const toggleDirection = () => changeView("direction", latestView().direction === "asc" ? "desc" : "asc");
  const toggleColumn = (key: string) => {
    const { columns } = latestView();
    changeView("columns", MEMBER_COLUMNS.map(([item]) => item).filter(item => columns.includes(item) !== (item === key)).join(","));
  };
  const sortBy = (key: string) => {
    const next = new URLSearchParams(latestParams.current);
    const current = memberView(next);
    next.set("sort", key);
    next.set("direction", current.sort === key && current.direction === "asc" ? "desc" : "asc");
    replaceParams(next);
  };
  const sortHeading = (key: string, label: string) => <button type="button" className="inline-flex items-center gap-1 rounded-sm py-2 focus-visible:outline-2 focus-visible:outline-ring" aria-label={t("Order by {label}", { label: t(label) })} onClick={() => sortBy(key)}>{t(label)}{options.sort === key && (options.direction === "asc" ? <IconArrowDown aria-hidden="true" className="size-3.5" /> : <IconArrowUp aria-hidden="true" className="size-3.5" />)}</button>;
  const visibleCount = new Set(groups.flatMap(group => group.members.map(member => member.id))).size;
  const sortAria = (key: string) => options.sort === key ? (options.direction === "asc" ? "ascending" as const : "descending" as const) : undefined;
  async function save(change: MemberChange) {
    if (busy || !workspace) return;
    setBusy(true);
    try {
      await workspace.saveMember(change);
      setEditing(null);
    } catch (error) {
      notify(
        t("Could not save member"),
        error instanceof Error ? t(error.message) : t("Try again."),
        { variant: "error", href: null },
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section aria-label={t("Members")} className="people-directory">
        <DirectoryHeader title={t("Members")} count={visibleCount}
          countLabel={t(visibleCount === 1 ? "{count} member in current view" : "{count} members in current view", { count: visibleCount })} />
        <div className="people-directory-toolbar">
          <div data-tour-target="members" className="min-w-0 flex-1"><Search label={t("Find members")} value={search} onChange={value => changeView("search", value)} /></div>
          <div className="flex items-center gap-1.5">
            <Button
              variant={favoritesOnly ? "secondary" : "outline"}
              size="sm"
              className="rounded-full"
              aria-pressed={favoritesOnly}
              onClick={() => changeView("favorites", favoritesOnly ? "" : "1")}
            >
              {t("Favorites")}
              {favoritesOnly && <IconX aria-hidden="true" className="size-3" />}
            </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <MemberIconButton
                icon={IconFilter2}
                label="Add filter"
                variant="outline"
                data-active={options.roles.length > 0}
                className="relative rounded-full data-[active=true]:after:absolute data-[active=true]:after:right-0.5 data-[active=true]:after:top-0.5 data-[active=true]:after:size-1.5 data-[active=true]:after:rounded-full data-[active=true]:after:bg-primary"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56"><DropdownMenuLabel>{t("Role")}</DropdownMenuLabel>{(["Admin", "Member"] as const).map(role => <DropdownMenuCheckboxItem key={role} checked={options.roles.includes(role)} onSelect={event => event.preventDefault()} onCheckedChange={checked => changeView("roles", (["Admin", "Member"] as const).filter(item => item === role ? checked : latestView().roles.includes(item)).join(","))}>{role}<span className="ml-auto text-xs text-muted-foreground">{data.members.filter(member => member.role === role).length}</span></DropdownMenuCheckboxItem>)}{options.roles.length > 0 && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => changeView("roles", "")}>{t("Clear role filter")}</DropdownMenuItem></>}</DropdownMenuContent>
          </DropdownMenu>
        <Popover>
          <PopoverTrigger asChild>
            <MemberIconButton icon={IconAdjustmentsHorizontal} label="Display options" variant="outline" className="rounded-full" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-5">
            <div className="space-y-3 [&>div]:grid [&>div]:grid-cols-[5.5rem_minmax(0,1fr)] [&>div]:items-center [&>div]:gap-3 [&>div]:space-y-0 [&_label]:text-xs [&_label]:text-muted-foreground">
              <Field id="members-group" label={t("Grouping")}><Choice id="members-group" value={options.group} onChange={value => changeView("group", value)} options={[{ value: "none", label: t("No grouping") }, { value: "department", label: t("Department") }, { value: "role", label: t("Role") }]} /></Field>
              <Field id="members-sort" label={t("Ordering")}><Choice id="members-sort" value={options.sort} onChange={value => changeView("sort", value)} options={[{ value: "name", label: t("Name") }, ...MEMBER_COLUMNS.map(([value, label]) => ({ value, label: t(label) }))]} /></Field>
              <div><Label className="text-xs text-muted-foreground">{t("Direction")}</Label><Button variant="ghost" size="sm" aria-label={t("Direction")} title={t(options.direction === "asc" ? "Ascending" : "Descending")} onClick={toggleDirection}>{options.direction === "asc" ? <IconArrowDown aria-hidden="true" className="size-4" /> : <IconArrowUp aria-hidden="true" className="size-4" />}{t(options.direction === "asc" ? "Ascending" : "Descending")}</Button></div>
            </div>
            <div className="space-y-3 border-t pt-4"><p className="text-sm font-medium">{t("Display properties")}</p><div role="group" aria-label={t("Member display columns")} className="flex flex-wrap gap-2">{MEMBER_COLUMNS.map(([key, label]) => <Button key={key} type="button" size="sm" className="rounded-full" variant={options.columns.includes(key) ? "secondary" : "outline"} aria-pressed={options.columns.includes(key)} onClick={() => toggleColumn(key)}>{t(label)}</Button>)}</div></div>
            <Button variant="ghost" className="w-full border-t" onClick={() => { const next = new URLSearchParams(latestParams.current); for (const key of ["group", "sort", "direction", "columns", "collapsed"]) next.delete(key); replaceParams(next); }}>{t("Reset view")}</Button>
          </PopoverContent>
        </Popover></div>
        </div>
        {options.roles.length > 0 && <div className="flex items-center gap-2 px-5 pb-2"><Button variant="secondary" size="sm" className="h-6 rounded-full text-xs" onClick={() => changeView("roles", "")} aria-label={t("Clear role filter")}>{t("Role")}: {options.roles.join(", ")}<IconX aria-hidden="true" className="size-3" /></Button></div>}
        <Table aria-label={t("Members list")}>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4" aria-sort={sortAria("name")}>
                {sortHeading("name", "Name")}
              </TableHead>
              {options.columns.includes("role") && <TableHead aria-sort={sortAria("role")}>{sortHeading("role", "Role")}</TableHead>}
              {options.columns.includes("joined") && <TableHead aria-sort={sortAria("joined")}>{sortHeading("joined", "Joined")}</TableHead>}
              {options.columns.includes("department") && <TableHead aria-sort={sortAria("department")}>{sortHeading("department", "Department")}</TableHead>}
              {options.columns.includes("seen") && <TableHead aria-sort={sortAria("seen")}>{sortHeading("seen", "Last seen")}</TableHead>}
              {canEdit && (
                <TableHead className="w-20">
                  <span className="sr-only">{t("Actions")}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.flatMap(group => [
              ...(group.name ? [<TableRow key={`group-${group.name}`}><TableCell colSpan={columnCount} className="py-0!"><ListGroup groups={disclosure} id={group.name} count={group.members.length}>{group.name === "No department" ? t("No department") : group.name}</ListGroup></TableCell></TableRow>] : []),
              ...(group.name && !disclosure.isOpen(group.name) ? [] : group.members).map((m) => (
              <TableRow className="relative focus-within:bg-muted/50" key={`${group.name}-${m.id}`}>
                <TableCell className="py-4 pl-4">
                  <div className="flex items-center gap-3">
                    <AssigneeAvatars
                      assigneeIds={[m.id]}
                      members={data.members}
                      maxVisible={1}
                    />
                    <div>
                      <Link to={`/members/${m.id}`} state={{directorySearch: params.toString()}} className="font-medium after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring">{m.name}</Link>
                      {m.helixRole && (
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {m.helixRole}
                        </div>
                      )}
                    </div>
                  </div>
                </TableCell>
                {options.columns.includes("role") && <TableCell>
                  {m.role === "Admin" ? (
                    <Badge variant="secondary" className="member-role-badge rounded-sm border-0 bg-primary/15 px-1.5 py-0 font-normal text-primary">{"Admin"}</Badge>
                  ) : (
                    m.role
                  )}
                </TableCell>}
                {options.columns.includes("joined") && <TableCell className="text-muted-foreground">
                  {monthDate(m.joinedAt)}
                </TableCell>}
                {options.columns.includes("department") && <TableCell className="max-w-xs whitespace-normal text-muted-foreground">
                  {memberDepartments(data, m.id)
                    .map((d) => d.name)
                    .join(", ") || "—"}
                </TableCell>}
                {options.columns.includes("seen") && <TableCell className="text-muted-foreground">
                  {seenDate(m.lastSeenAt)}
                </TableCell>}
                {canEdit && (
                  <TableCell>
                    <MemberIconButton
                      icon={IconPencil}
                      label="Edit {name}"
                      values={{ name: m.name }}
                      size="icon"
                      className="relative z-10"
                      onClick={event => { opener.current = event.currentTarget; setEditing(m); }}
                    />
                  </TableCell>
                )}
              </TableRow>
            ))])}
            {!groups.some(group => group.members.length) && (
              <NoResults columns={columnCount}>
                {t("No members match your search or filters.")}
              </NoResults>
            )}
          </TableBody>
        </Table>
      </section>
      {editing && canEdit && data.members.some(member => member.id === editing.id) && (
        <MemberEditor
          key={editing.id}
          onCloseAutoFocus={restoreFocus}
          canManageAccess={canManageAccess}
          setBusy={setBusy}
          onAccessSaved={() => { setEditing(null); void workspace?.refresh(); }}
          member={editing}
          data={data}
          busy={busy}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
