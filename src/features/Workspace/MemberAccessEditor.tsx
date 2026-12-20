import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useCallback, useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { departmentAccess } from "../ProjectManagement/permissions";
import type { DepartmentAccess } from "../ProjectManagement/types";
import { Label } from "@libs/components/ui/label";
import { Skeleton } from "@libs/components/ui/skeleton";
import { useMemberFeatureAccess } from "../MemberPlatform/MemberFeatureAccess";
import { getAccessDirectory, saveWorkspaceAccess } from "../MemberPlatform/member-access-api";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { WORKSPACE_SPACES, type WorkspaceSpace } from "./access";
import type { WorkspaceDirectory, WorkspaceMember } from "./types";

export function MemberAccessEditor({ member, data, busy, setBusy, onSaved }: {
  member: WorkspaceMember;
  data: WorkspaceDirectory;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useMemberLanguage();
  const access = useMemberFeatureAccess();
  const notify = useNotify();
  const owner = useRef(access.authUserId);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [loading, setLoading] = useState(true);
  const [originalSpaces, setOriginalSpaces] = useState<WorkspaceSpace[] | null>(null);
  const [spaceKeys, setSpaceKeys] = useState<WorkspaceSpace[]>([]);
  const [departments, setDepartments] = useState(() => data.departments.map(d => ({ id: d.id, revision: d.revision, member: d.memberIds.includes(member.id), lead: departmentAccess(d, member.id) === "lead", access: departmentAccess(d, member.id) })));
  const [roleOverride, setRoleOverride] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  const loadError = useEffectEvent((error: unknown) => {
    notify(t("Could not load member access"), error instanceof Error ? t(error.message) : t("Try again."), {
      id: "member-access-editor", variant: "error", href: null,
      action: { label: t("Try again"), onClick: retry },
    });
  });
  useEffect(() => {
    let active = true;
    setLoading(true);
    void getAccessDirectory(owner).then(result => {
      if (!active) return;
      const assignment = result.members.find(item => item.id === member.id);
      if (!assignment || !Array.isArray(assignment.spaceKeys)) throw new Error("This member's access is unavailable. Reload Members and try again.");
      setRoleOverride(assignment.roleKeys.some(role => role === "project_manager" || role === "platform_administrator"));
      setOriginalSpaces(assignment.spaceKeys);
      setSpaceKeys(assignment.spaceKeys);
    }).catch(error => {
      if (!active) return;
      loadError(error);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt, member.id]);

  const changed = originalSpaces && (spaceKeys.length !== originalSpaces.length || spaceKeys.some(key => !originalSpaces.includes(key)) || departments.some(choice => {
    const d = data.departments.find(d => d.id === choice.id);
    return d && choice.access !== departmentAccess(d, member.id);
  }));
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !changed) return;
    setBusy(true);
    try {
      await saveWorkspaceAccess(owner, { memberId: member.id, expectedRevision: member.revision, departments, spaceKeys });
      if (mounted.current) onSaved();
    } catch (error) {
      if (mounted.current) notify(t("Could not save member access"), error instanceof Error ? t(error.message) : t("Try again."), { variant: "error", href: null });
    } finally { if (mounted.current) setBusy(false); }
  }

  if (loading) return <div role="status" aria-label={t("Loading member access")} className="space-y-5"><div className="space-y-3"><h3 className="font-medium">{t("Department access")}</h3><Skeleton className="h-4 w-4/5" />{data.departments.map(department => <div key={department.id} className="flex items-center justify-between rounded-md border p-2"><span className="text-sm">{department.name}</span><Skeleton className="h-9 w-36" /></div>)}</div><div className="space-y-3"><h3 className="font-medium">{t("Feature access")}</h3>{WORKSPACE_SPACES.map(space => <div key={space.key} className="flex items-center gap-2"><Skeleton className="size-4" /><span className="text-sm">{t(space.label)}</span></div>)}</div><div className="flex justify-end"><Skeleton className="h-9 w-24" /></div></div>;
  if (!originalSpaces) return <Button variant="outline" onClick={retry}>{t("Try again")}</Button>;
  return <form className="space-y-5" onSubmit={event => void save(event)}>
    <fieldset disabled={busy} className="space-y-3">
      <legend className="mb-2 font-medium">{t("Department access")}</legend>
      <p className="text-sm text-muted-foreground">{t("Leads manage department content and work. Members can update their assigned task statuses. Viewers have read-only access.")}</p>
      {roleOverride && <p className="text-sm text-muted-foreground">{t("Their platform role grants full management access to every department. Department membership can be chosen independently.")}</p>}
      {data.departments.map(department => {
        const choice = departments.find(d => d.id === department.id);
        if (!choice) return null;
        return <div key={department.id} className="flex items-center justify-between gap-3 rounded-md border p-2 text-sm">
          <Label htmlFor={`department-access-${department.id}`} className="font-normal">{department.name}</Label>
          <Select value={choice.access ?? "none"} disabled={busy} onValueChange={value => {
            const level = value === "none" ? null : value as DepartmentAccess;
            setDepartments(values => values.map(item => item.id === department.id ? { ...item, access: level, member: level !== null, lead: level === "lead" } : item));
          }}>
            <SelectTrigger id={`department-access-${department.id}`} aria-label={t("Access to {name}", { name: department.name })} className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="none">{t("No access")}</SelectItem><SelectItem value="member">{t("Member")}</SelectItem><SelectItem value="viewer">{t("Viewer")}</SelectItem><SelectItem value="lead">{t("Lead")}</SelectItem></SelectContent>
          </Select>
        </div>;
      })}
    </fieldset>
    <fieldset disabled={busy} className="space-y-3">
      <legend className="mb-2 font-medium">{t("Feature access")}</legend>
      <p className="text-sm text-muted-foreground">{t("Pipeline access includes Agreements.")}</p>
      {WORKSPACE_SPACES.map(space => <Label key={space.key} className="flex items-center gap-2 font-normal">
        <Checkbox checked={spaceKeys.includes(space.key)} onCheckedChange={checked => setSpaceKeys(keys => {
          if (checked === true) return [...new Set([...keys, space.key, ...(space.key === "pipeline" ? ["partner-agreements" as const] : [])])];
          return keys.filter(key => key !== space.key && !(space.key === "partner-agreements" && key === "pipeline"));
        })} />{t(space.label)}
      </Label>)}
    </fieldset>
    <div className="flex justify-end"><Button type="submit" disabled={busy || !changed}>{t(busy ? "Saving…" : "Save access")}</Button></div>
  </form>;
}
