import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useState } from "react";
import { PriorityIndicator, TargetDate } from "./ProjectIndicators";
import { IconCalendar } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { PriorityPicker } from "./PriorityPicker";
import { AssigneePicker } from "./TaskAssignees";
import { osloDate } from "./model";
import { ProjectCalendar, projectCalendarMonth } from "./ProjectCalendar";
import type { MilestoneChanges, ProjectMember, Task } from "./types";

export type { MilestoneChanges } from "./types";
export type SaveMilestone = (task: Task, changes: MilestoneChanges) => Promise<boolean>;
export { PriorityIndicator, TargetDate };

export function MilestonePriorityControl({ task, busy, onSave, variant }: { task: Task; busy: boolean; onSave: SaveMilestone; variant?: "compact" | "card" }) {
  const { t } = useMemberLanguage();
  return <PriorityPicker label={t("Change priority for {title}", { title: task.title })} value={task.priority} disabled={busy} variant={variant} onChange={priority => onSave(task, { priority })} />;
}

export function MilestoneLeadsControl({ task, members, busy, onSave }: { task: Task; members: ProjectMember[]; busy: boolean; onSave: SaveMilestone }) {
  const { t } = useMemberLanguage();
  const [leads, setLeads] = useState(task.assigneeIds);
  return <AssigneePicker id={`milestone-leads-${task.id}`} inline triggerLabel={t("Change leads for {title}", { title: task.title })} assignmentRole="lead" value={leads} members={members} disabled={busy} onChange={setLeads} onOpenChange={() => setLeads(task.assigneeIds)} onCommit={assigneeIds => onSave(task, { assigneeIds })} />;
}

export function MilestoneDateControl({ task, busy, onSave, pill = false }: { task: Task; busy: boolean; onSave: SaveMilestone; pill?: boolean }) {
  const initial = task.deadline ?? osloDate();
  const minimum = task.startDate ?? "2000-01-01";
  const maximum = "2100-12-31";
  const initialMonth = projectCalendarMonth(initial, minimum, maximum);
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [month, setMonth] = useState(initialMonth);

  function changeOpen(next: boolean) {
    if (busy) return;
    setOpen(next);
    if (next) {
      setDraft(initial);
      setMonth(initialMonth);
    }
  }

  // The schedule sets this date.
  if (task.scheduled) return <TargetDate deadline={task.deadline} />;
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" className={pill ? "h-6 rounded-full border border-border px-2 text-xs font-normal" : "-mx-2 h-8 px-2 font-normal"} disabled={busy} aria-label={t("Change target date for {title}", { title: task.title })}>
          {pill && !task.deadline ? <IconCalendar aria-hidden="true" className="size-4 text-muted-foreground" /> : <TargetDate deadline={task.deadline} />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 gap-3 p-3" aria-label={t("Target date for {title}", { title: task.title })}>
        <Label htmlFor={`milestone-date-${task.id}`} className="text-xs text-muted-foreground">{t("Target date")}</Label>
        <Input
          id={`milestone-date-${task.id}`}
          aria-label={t("Target date for {title}", { title: task.title })}
          type="date"
          min={minimum}
          max={maximum}
          value={draft}
          disabled={busy}
          onChange={(event) => {
            const date = event.target.value;
            setDraft(date);
            if (date) setMonth(projectCalendarMonth(date, minimum, maximum));
          }}
        />
        <ProjectCalendar
          value={draft || null}
          onSelect={setDraft}
          month={month}
          onMonthChange={setMonth}
          minimum={minimum}
          maximum={maximum}
          disabled={busy}
          variant="milestone"
        />
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => changeOpen(false)}>{t("Cancel")}</Button>
          <Button size="sm" disabled={busy} onClick={() => {
            if (!busy) void onSave(task, { deadline: draft || null }).then(saved => { if (saved) setOpen(false); });
          }}>
            {t("Save date")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
