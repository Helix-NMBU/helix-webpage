import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useState, type ReactNode } from "react";
import { allowToastAction } from "../MemberPlatform/allowToastAction";
import { useInlineTaskDraft } from "./InlineTaskDrafts";
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage } from "@libs/components/ui/avatar";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Input } from "@libs/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { MAX_TASK_ASSIGNEES, type ProjectMember, type Task } from "./types";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { IconUserPlus } from "@tabler/icons-react";

function imageSource(value?: string | null): string | undefined {
  if (!value || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function assigneeInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase() || "?";
}

export function MemberAvatar({ member, size = "sm", children }: { member: ProjectMember; size?: "sm" | "default"; children?: ReactNode }) {
  const initials = assigneeInitials(member.name);
  const src = imageSource(member.avatarUrl);
  return <Avatar size={size} title={member.name} aria-label={member.name} role="img">
    {src && <AvatarImage src={src} alt="" referrerPolicy="no-referrer" />}
    <AvatarFallback aria-hidden="true" data-initials={initials} className="text-xs before:content-[attr(data-initials)]" style={avatarFallbackStyle(member.id)} />
    {children}
  </Avatar>;
}

export function AssigneeAvatars({ assigneeIds, members, maxVisible = 3, assignmentRole = "assignee", showNames = false, showNamesAtAllSizes = false, showOverflowCount = true }: { assigneeIds: string[]; members: ProjectMember[]; maxVisible?: number; assignmentRole?: "assignee" | "lead" | "member"; showNames?: boolean; showNamesAtAllSizes?: boolean; showOverflowCount?: boolean }) {
  const { t } = useMemberLanguage();
  const assigned = assigneeIds.map(id => members.find(member => member.id === id) ?? { id, name: t("Inactive member") });
  if (!assigned.length) return <span className="text-sm text-muted-foreground">{t(assignmentRole === "member" ? "No members" : assignmentRole === "lead" ? "No leads" : "Unassigned")}</span>;
  const remaining = assigned.slice(maxVisible);
  const label = t(assignmentRole === "member" ? "Members: {names}" : assignmentRole === "lead" ? "Leads: {names}" : "Assigned to {names}",
    { names: assigned.map(member => member.name).join(", ") });
  const avatars = <AvatarGroup role="group" aria-label={label}>
    {assigned.slice(0, maxVisible).map(member => <MemberAvatar key={member.id} member={member} />)}
    {showOverflowCount && remaining.length > 0 && <AvatarGroupCount role="img" aria-label={remaining.map(member => member.name).join(", ")} title={remaining.map(member => member.name).join(", ")}>+{remaining.length}</AvatarGroupCount>}
  </AvatarGroup>;
  return showNames ? <div className={`inline-flex items-center gap-2 ${showNamesAtAllSizes ? "max-w-full" : "max-w-64 gap-0 xl:gap-2"}`} title={assigned.map(member => member.name).join(", ")}>{avatars}<span data-assignee-names className={`${showNamesAtAllSizes ? "inline min-w-0 whitespace-normal break-words" : "hidden truncate xl:inline"} text-sm`} title={assigned.map(member => member.name).join(", ")} aria-hidden="true">{assigned.map(member => member.name).join(", ")}</span></div> : avatars;
}

// Use the current record for the trigger and untouched selections. Keep local
// edits only for this open picker, with explicit review after reload.
export function TaskAssigneePicker({ id, task, members, disabled, triggerLabel, compact, onCommit }: {
  id: string; task: Task; members: ProjectMember[]; disabled: boolean; triggerLabel: string; compact?: boolean;
  onCommit: (ids: string[]) => Promise<boolean>;
}) {
  const { t } = useMemberLanguage();
  const { value, change, clear, review, revealTrigger } = useInlineTaskDraft(task, "assignees", disabled);
  const lead = task.kind === "milestone";
  const saved = review.control && task.assigneeIds.map(id => members.find(member => member.id === id)?.name ?? t("Inactive member")).join(", ");
  const control = review.control && <div className="space-y-2 border-t p-2 text-sm [overflow-wrap:anywhere]">
    <p className="font-medium">{task.title}</p>
    <p>{saved ? t(lead ? "Leads: {names}" : "Assigned to {names}", { names: saved }) : t(lead ? "No leads" : "Unassigned")}</p>
    {review.control}
  </div>;
  return <AssigneePicker id={id} members={members} inline inlineShowNames={!compact} emptyIcon={compact}
    triggerLabel={triggerLabel} assignmentRole={lead ? "lead" : "assignee"} disabled={disabled}
    value={Array.isArray(value) ? value : task.assigneeIds} onChange={ids => change({ field: "assignees", value: ids })}
    onOpenChange={open => open ? review.begin() : clear()}
    review={{ required: review.required, control, revealTrigger, hasDraft: value !== undefined }} onCommit={onCommit} />;
}

export function AssigneePicker({ id, value, members, onChange, disabled = false, assignmentRole = "assignee", inline = false, inlineShowNames = true, inlineMaxVisible = 3, inlineShowOverflowCount = true, emptyIcon = false, circular = false, compact = false, triggerLabel, groupLabel, optionLabel, onOpenChange, onCommit, review, maxSelected = MAX_TASK_ASSIGNEES }: {
  review?: { required: boolean; control: ReactNode; revealTrigger: (node: HTMLButtonElement | null) => void; hasDraft: boolean };
  id: string; value: string[]; members: ProjectMember[]; onChange: (ids: string[]) => void; disabled?: boolean; assignmentRole?: "assignee" | "lead" | "member"; inline?: boolean; inlineShowNames?: boolean; inlineMaxVisible?: number; inlineShowOverflowCount?: boolean; emptyIcon?: boolean; circular?: boolean; compact?: boolean; triggerLabel?: string; groupLabel?: string; optionLabel?: (name: string) => string; onOpenChange?: (open: boolean) => void; onCommit?: (ids: string[]) => Promise<boolean>; maxSelected?: number;
}) {
  const [opened, setOpen] = useState(false);
  const open = opened || !!review?.hasDraft;
  const [search, setSearch] = useState("");
  const notify = useNotify();
  const { t } = useMemberLanguage();
  const options = open ? [...members, ...value.filter(key => !members.some(member => member.id === key)).map(key => ({ id: key, name: t("Inactive member") }))] : [];
  const filtered = options.filter(member => member.name.toLowerCase().includes(search.toLowerCase()));
  function toggle(memberId: string) {
    if (disabled) return;
    if (value.includes(memberId)) onChange(value.filter(key => key !== memberId));
    else if (value.length < maxSelected) onChange([...value, memberId]);
    else notify(t("Assignment limit reached"), t(assignmentRole === "member"
      ? "A department can have up to {count} members."
      : assignmentRole === "lead" ? "A milestone can have up to {count} leads." : "A task can have up to {count} assignees.",
    { count: maxSelected }), { variant: "warning", href: null });
  }
  const summary = value.length
    ? t(assignmentRole === "member" ? "Members: {names}" : assignmentRole === "lead" ? "Leads: {names}" : "Assigned to {names}",
      { names: value.map(key => members.find(member => member.id === key)?.name ?? t("Inactive member")).join(", ") })
    : t(assignmentRole === "member" ? "No members" : assignmentRole === "lead" ? "No leads" : "Unassigned");
  function changeOpen(next: boolean) {
    if (disabled && (next || !review)) return;
    setOpen(next);
    if (!next) setSearch("");
    onOpenChange?.(next);
  }
  async function commit() {
    if (disabled || review?.required) return;
    if (!onCommit || await onCommit(value)) changeOpen(false);
  }
  const buttonLabel = triggerLabel ?? t(assignmentRole === "member" ? "Choose department members" : assignmentRole === "lead" ? "Choose milestone leads" : "Choose task assignees");
  return <Popover open={open} onOpenChange={changeOpen}>
    <PopoverTrigger asChild>
      {emptyIcon && !value.length ? (
        <MemberIconButton id={id} ref={review?.revealTrigger} disabled={disabled} aria-describedby={`${id}-summary`}
          icon={IconUserPlus} label={buttonLabel}
          className={circular ? "size-6 shrink-0 rounded-full border border-dashed border-muted-foreground/30 p-0 text-muted-foreground" :
            "size-7 rounded-full border border-dashed border-muted-foreground/50 p-1 text-muted-foreground"} />
      ) : (
        <Button ref={review?.revealTrigger} id={id} type="button" variant={inline ? "ghost" : "outline"} disabled={disabled} aria-label={buttonLabel} aria-labelledby={inline && inlineShowNames ? `${id} ${id}-summary` : undefined} aria-describedby={inline && inlineShowNames ? undefined : `${id}-summary`} className={circular ? `size-6 shrink-0 rounded-full border border-muted-foreground/30 bg-transparent p-0 text-muted-foreground [&_svg]:size-3.5 [&_[data-slot=avatar]]:size-5 ${!value.length ? "border-dashed" : ""}` : inline ? "-mx-2 h-auto justify-start px-2 py-1 font-normal" : "h-9 w-full justify-start gap-2 font-normal"}>
          {inline ? <AssigneeAvatars assigneeIds={value} members={members} assignmentRole={assignmentRole} maxVisible={inlineMaxVisible} showOverflowCount={inlineShowOverflowCount} showNames={inlineShowNames} /> : value.length ? <><AssigneeAvatars assigneeIds={value} members={members} maxVisible={2} assignmentRole={assignmentRole} /><span data-assignee-names className="hidden truncate text-xs xl:inline">{value.length === 1 ? members.find(member => member.id === value[0])?.name ?? t("Inactive member") : t(assignmentRole === "member" ? "{count} members" : assignmentRole === "lead" ? "{count} leads" : "{count} assignees", { count: value.length })}</span></> : t(assignmentRole === "member" ? "Choose members…" : assignmentRole === "lead" ? "Add leads…" : "Assign to…")}
        </Button>
      )}
    </PopoverTrigger>
    <span id={`${id}-summary`} className="sr-only">{summary}.</span>
    <PopoverContent align="start" onInteractOutside={review ? allowToastAction : undefined}
      className={(review ? "max-h-[var(--radix-popover-content-available-height)] overflow-y-auto " : "") + (compact ? "w-64 p-1.5" : "w-72 p-2")}><div className="p-1"><Input autoFocus={!review?.required} aria-label={t("Search members to assign")} placeholder={t("Search members…")} value={search} onChange={event => setSearch(event.target.value)} /></div>
      <div className="mt-1 max-h-64 overflow-y-auto" role="group" aria-label={groupLabel ?? t(assignmentRole === "member" ? "Department members" : assignmentRole === "lead" ? "Milestone leads" : "Task assignees")}>
        {filtered.map(member => <label key={member.id} className={`flex cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-accent ${compact ? "py-1.5" : "py-2"}`}>
          <Checkbox aria-label={optionLabel?.(member.name) ?? t(assignmentRole === "member" ? "Add {name} to department" : assignmentRole === "lead" ? "Assign {name} as lead" : "Assign {name}", { name: member.name })} checked={value.includes(member.id)} disabled={disabled} onCheckedChange={() => toggle(member.id)} /><MemberAvatar member={member} /><span className="truncate">{member.name}</span>
        </label>)}
        {!filtered.length && <p className="px-2 py-4 text-sm text-muted-foreground">{t("No members found.")}</p>}
      </div>
      {review?.control}
      <div className="mt-2 flex items-center justify-between border-t pt-2"><Button type="button" size="sm" variant="ghost" disabled={!value.length || disabled} onClick={() => onChange([])}>{t("Clear")}</Button><div className="flex gap-1">{onCommit && <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => changeOpen(false)}>{t("Cancel")}</Button>}<Button type="button" size="sm" disabled={disabled || review?.required} onClick={() => void commit()}>{t(onCommit ? (assignmentRole === "lead" ? "Save leads" : "Save assignees") : "Done")}</Button></div></div>
    </PopoverContent>
  </Popover>;
}
