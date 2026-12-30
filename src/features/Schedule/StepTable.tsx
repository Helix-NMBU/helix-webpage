import { useMemo, useRef, useState, type RefObject } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { IconCheck } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@libs/components/ui/command";
import { Input } from "@libs/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { cn } from "@libs/lib/utils";
import { MemberActionsMenu } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { InlineField, inlineStyle } from "../ProjectComponents/InlineField";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { AssigneeAvatars, AssigneePicker } from "../ProjectManagement/TaskAssignees";
import { taskTypeChoices, taskTypeName } from "../ProjectManagement/TaskFields";
import { STATUS_LABELS, type ProjectMember, type TaskStatus, type TaskType } from "../ProjectManagement/types";
import type { StepDates } from "./plan";
import { MACHINE_LIMIT, STEP_STATUSES, STEP_TITLE_LIMIT, type Step, type StepFields } from "./schedule";
import { Day, Slack } from "./Slack";

const quiet = "-ml-2 gap-1 border-transparent bg-transparent px-2 font-normal shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted";
// The dates that matter most stay visible when the space is narrow.
const wideOnly = "hidden @3xl:table-cell";

export function StatusSelect({ step, canChange, onChange }: { step: Step; canChange: boolean; onChange: (status: TaskStatus) => void }) {
  const { t } = useMemberLanguage();
  const name = t(STATUS_LABELS[step.status]);
  if (step.suggested) return <span className="flex size-7 shrink-0 items-center justify-center" title={t("Suggested")}><TaskStatusIcon status="backlog" /><span className="sr-only">{t("Suggested")}</span></span>;
  if (!canChange) return <span className="flex size-7 shrink-0 items-center justify-center" title={name}><TaskStatusIcon status={step.status} /><span className="sr-only">{name}</span></span>;
  const options = [...new Set<TaskStatus>([...STEP_STATUSES, step.status])];
  return <Select value={step.status} onValueChange={status => onChange(status as TaskStatus)}>
    <SelectTrigger size="sm" title={name} aria-label={t("Status for {name}", { name: step.title })} className={cn(quiet, "ml-0 size-7 shrink-0 justify-center px-0! [&>svg:last-child]:hidden")}>
      <SelectValue><TaskStatusIcon status={step.status} /><span className="sr-only">{name}</span></SelectValue>
    </SelectTrigger>
    <SelectContent position="popper">{options.map(status => <SelectItem key={status} value={status}><span className="flex items-center gap-2"><TaskStatusIcon status={status} />{t(STATUS_LABELS[status])}</span></SelectItem>)}</SelectContent>
  </Select>;
}

function TypeSelect({ step, onChange }: { step: Step; onChange: (type: TaskType) => void }) {
  const { t, language } = useMemberLanguage();
  return <Select value={step.type} onValueChange={type => onChange(type as TaskType)}>
    <SelectTrigger size="sm" aria-label={t("Type for {name}", { name: step.title })} className={cn(quiet, "[&>svg:last-child]:hidden")}><SelectValue>{taskTypeName(step.type, language)}</SelectValue></SelectTrigger>
    <SelectContent position="popper">{taskTypeChoices(language).map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
  </Select>;
}

export function People({ step, members, eligible, disabled, onSave }: { step: Step; members: ProjectMember[]; eligible: ProjectMember[]; disabled: boolean; onSave: (ids: string[]) => Promise<boolean> }) {
  const { t } = useMemberLanguage();
  const [draft, setDraft] = useState<string[]>();
  if (disabled) return step.assigneeIds.length ? <AssigneeAvatars assigneeIds={step.assigneeIds} members={members} /> : <span className="text-muted-foreground">–</span>;
  // Somebody who left the project stays visible, so they can be taken off the step.
  const choices = [...eligible, ...members.filter(member => step.assigneeIds.includes(member.id) && !eligible.includes(member))];
  return <AssigneePicker id={`step-people-${step.id}`} inline inlineShowNames={false} emptyIcon members={choices} value={draft ?? step.assigneeIds} onChange={setDraft}
    triggerLabel={t("People for {name}", { name: step.title })} onOpenChange={() => setDraft(undefined)} onCommit={onSave} />;
}

/** Everything that already waits for a step, directly or not, cannot come before it. */
function followers(id: string, steps: Step[]): Set<string> {
  const found = new Set([id]);
  for (let size = 0; size !== found.size;) {
    size = found.size;
    for (const step of steps) if (step.waitsFor.some(before => found.has(before))) found.add(step.id);
  }
  return found;
}
function WaitsFor({ step, steps, numbers, componentName, disabled, onChange }: {
  step: Step; steps: Step[]; numbers: Map<string, number>; componentName: (id: string) => string; disabled: boolean; onChange: (toggled: string) => void;
}) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const own = step.waitsFor.flatMap(id => numbers.get(id) ?? []).sort((a, b) => a - b);
  const others = [...new Set(steps.filter(item => step.waitsFor.includes(item.id) && !numbers.has(item.id)).map(item => componentName(item.componentId)))];
  const text = [...own, ...others].join(", ") || "–";
  const groups = useMemo(() => {
    if (!open) return [];
    const after = followers(step.id, steps);
    const possible = steps.filter(item => !after.has(item.id));
    const ids = [step.componentId, ...[...new Set(possible.map(item => item.componentId))].filter(id => id !== step.componentId).sort((a, b) => componentName(a).localeCompare(componentName(b)))];
    return ids.map(id => ({ id, steps: possible.filter(item => item.componentId === id).sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0)) })).filter(group => group.steps.length);
  }, [open, step.id, step.componentId, steps, numbers, componentName]);
  if (disabled) return <span className={cn("block max-w-32 truncate tabular-nums", text === "–" && "text-muted-foreground")}>{text}</span>;
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button type="button" variant="ghost" size="sm" aria-label={t("{name} waits for", { name: step.title })} aria-description={text}
      className={cn("-ml-2 max-w-36 justify-start px-2 font-normal tabular-nums", text === "–" && "text-muted-foreground")}><span className="truncate">{text}</span></Button></PopoverTrigger>
    <PopoverContent align="start" aria-label={t("Waits for")} className="w-80 p-0">
      <Command label={t("Waits for")}>
        <CommandInput placeholder={t("Search steps…")} aria-label={t("Search steps…")} />
        <CommandList className="max-h-72 overscroll-contain">
          <CommandEmpty>{t("No steps found.")}</CommandEmpty>
          {groups.map(group => <CommandGroup key={group.id} heading={componentName(group.id)}>{group.steps.map(item => <CommandItem key={item.id} value={item.id} keywords={[item.title, componentName(item.componentId)]}
            aria-checked={step.waitsFor.includes(item.id)} onSelect={() => onChange(item.id)}>
            {numbers.has(item.id) && <span className="w-4 text-right text-muted-foreground tabular-nums">{numbers.get(item.id)}</span>}<span className="min-w-0 flex-1 truncate">{item.title}</span>
            {step.waitsFor.includes(item.id) && <IconCheck aria-hidden="true" />}
          </CommandItem>)}</CommandGroup>)}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}

function Machine({ step, delay, machines, disabled, onChange }: { step: Step; delay: number; machines: string[]; disabled: boolean; onChange: (machine: string) => void }) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const typed = search.replace(/\s+/g, " ").trim();
  const text = step.machine || "–";
  // The queue for the machine makes this step late.
  const title = delay ? t(delay === 1 ? "1 day late" : "{count} days late", { count: delay }) : undefined;
  const tone = !step.machine ? "text-muted-foreground" : delay ? "text-destructive" : undefined;
  if (disabled) return <span title={title} className={cn("block max-w-32 truncate", tone)}>{text}</span>;
  const choose = (machine: string) => { setOpen(false); if (machine !== step.machine) onChange(machine); };
  return <Popover open={open} onOpenChange={next => { setOpen(next); setSearch(""); }}>
    <PopoverTrigger asChild><Button type="button" variant="ghost" size="sm" title={title} aria-label={t("Machine for {name}", { name: step.title })} aria-description={title ? `${text}, ${title}` : text}
      className={cn("-ml-2 max-w-36 justify-start px-2 font-normal", tone)}><span className="truncate">{text}</span></Button></PopoverTrigger>
    <PopoverContent align="start" aria-label={t("Machine")} className="w-60 p-0">
      <Command label={t("Machine")}>
        <CommandInput value={search} onValueChange={setSearch} maxLength={MACHINE_LIMIT} placeholder={t("Machine or place…")} aria-label={t("Machine or place…")} />
        <CommandList className="max-h-64 overscroll-contain">
          <CommandGroup>
            {machines.map(machine => <CommandItem key={machine} value={machine} onSelect={() => choose(machine)}>
              <span className="min-w-0 flex-1 truncate">{machine}</span>{machine === step.machine && <IconCheck aria-hidden="true" />}</CommandItem>)}
            {typed && !machines.some(machine => machine.toLowerCase() === typed.toLowerCase()) && <CommandItem value={typed} onSelect={() => choose(typed)}>{t("Add “{name}”", { name: typed })}</CommandItem>}
            {!typed && step.machine && <CommandItem value="clear machine" onSelect={() => choose("")}>{t("None")}</CommandItem>}
            {!typed && !step.machine && !machines.length && <p className="px-2 py-1.5 text-sm text-muted-foreground">{t("Type a name")}</p>}
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}

export interface StepTableProps {
  steps: Step[];
  allSteps: Step[];
  dates: Map<string, StepDates>;
  /** Working days that the queue for its machine delays a step. */
  delays: Map<string, number>;
  members: ProjectMember[];
  eligible: ProjectMember[];
  canEdit: boolean;
  canReport: (step: Step) => boolean;
  /** Opens the task, when the viewer can open the project. */
  opensTasks: boolean;
  componentName: (id: string) => string;
  titles: RefObject<Map<string, HTMLElement>>;
  onEdit: (id: string, edit: (step: Step) => Partial<StepFields>) => Promise<boolean>;
  onStatus: (id: string, status: TaskStatus) => void;
  onAdd: (title: string) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
}
export function StepTable({ steps, allSteps, dates, delays, members, eligible, canEdit, canReport, opensTasks, componentName, titles, onEdit, onStatus, onAdd, onRemove }: StepTableProps) {
  const { t, language } = useMemberLanguage();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [title, setTitle] = useState("");
  const adding = useRef<HTMLInputElement>(null);
  const numbers = useMemo(() => new Map(steps.map((step, index) => [step.id, index + 1])), [steps]);
  const machines = useMemo(() => [...new Set(allSteps.flatMap(step => step.machine || []))].sort((a, b) => a.localeCompare(b)), [allSteps]);
  async function add() {
    const typed = title.trim();
    if (!typed) return;
    setTitle("");
    if (!await onAdd(typed)) setTitle(current => current || typed);
  }
  return <div className="@container">
    <Table aria-label={t("Steps")} className="[&_td]:py-0.5">
      <TableHeader><TableRow className="hover:bg-transparent">
        <TableHead className="w-6 pr-0"><span className="sr-only">{t("Number")}</span></TableHead>
        <TableHead className="w-full pl-1">{t("Step")}</TableHead>
        <TableHead className={wideOnly}>{t("Task type")}</TableHead>
        <TableHead>{t("People")}</TableHead>
        <TableHead className="text-right">{t("Days")}</TableHead>
        <TableHead>{t("Waits for")}</TableHead>
        <TableHead>{t("Machine")}</TableHead>
        <TableHead className={cn(wideOnly, "text-right")}>{t("Start")}</TableHead>
        <TableHead className="text-right">{t("Finish by")}</TableHead>
        <TableHead className="text-right">{t("Slack")}</TableHead>
        {(canEdit || opensTasks) && <TableHead className="w-9"><span className="sr-only">{t("Actions")}</span></TableHead>}
      </TableRow></TableHeader>
      <TableBody className="[&_tr:last-child]:border-b">
        {steps.map((step, index) => {
          const planned = dates.get(step.id);
          const open = planned && planned.slack !== null;
          return <TableRow key={step.id} className="h-9 hover:bg-transparent">
            <TableCell className="pr-0 text-right text-muted-foreground tabular-nums">{index + 1}</TableCell>
            <TableCell className="min-w-44 pl-1 whitespace-normal"><div className="flex items-center">
              <StatusSelect step={step} canChange={canReport(step)} onChange={status => onStatus(step.id, status)} />
              {canEdit ? <InlineField label={t("Step name")} required value={step.title} maxLength={STEP_TITLE_LIMIT} onSave={value => onEdit(step.id, () => ({ title: value }))}
                inputRef={node => { if (node) titles.current.set(step.id, node); else titles.current.delete(step.id); }} />
                : <span tabIndex={-1} ref={node => { if (node) titles.current.set(step.id, node); else titles.current.delete(step.id); }} className="px-1.5 py-1 break-words outline-none">{step.title}</span>}
            </div></TableCell>
            <TableCell className={wideOnly}>{canEdit ? <TypeSelect step={step} onChange={type => void onEdit(step.id, () => ({ type }))} /> : taskTypeName(step.type, language)}</TableCell>
            <TableCell><People step={step} members={members} eligible={eligible} disabled={!canEdit} onSave={assigneeIds => onEdit(step.id, () => ({ assigneeIds }))} /></TableCell>
            <TableCell className="text-right tabular-nums">{canEdit ? <InlineField label={t("Working days for {name}", { name: step.title })} required inputMode="numeric" className="-mr-1.5 ml-auto w-11 text-right" value={String(step.days)}
              onSave={value => onEdit(step.id, () => ({ days: Number(value) }))} /> : step.days}</TableCell>
            <TableCell><WaitsFor step={step} steps={allSteps} numbers={numbers} componentName={componentName} disabled={!canEdit}
              onChange={id => void onEdit(step.id, ({ waitsFor }) => ({ waitsFor: waitsFor.includes(id) ? waitsFor.filter(item => item !== id) : [...waitsFor, id] }))} /></TableCell>
            <TableCell><Machine step={step} delay={delays.get(step.id) ?? 0} machines={machines} disabled={!canEdit} onChange={machine => void onEdit(step.id, () => ({ machine }))} /></TableCell>
            <TableCell className={cn(wideOnly, "text-right tabular-nums")}>{open ? <Day date={planned.start} /> : <span className="text-muted-foreground">–</span>}</TableCell>
            <TableCell className="text-right tabular-nums">{open ? <Day date={planned.latest} /> : <span className="text-muted-foreground">–</span>}</TableCell>
            <TableCell className={cn("text-right tabular-nums", open && planned.critical && "font-medium")}><Slack days={planned?.slack} /></TableCell>
            {(canEdit || opensTasks) && <TableCell className="px-0"><MemberActionsMenu name={step.title} actions={[
              ...(opensTasks && !step.suggested ? [{ label: "Open task", onSelect: () => void navigate(`/tasks/${step.id}`, { state: { from: pathname + search } }) }] : []),
              ...(canEdit ? [{ label: "Remove", destructive: true, onSelect: () => { adding.current?.focus(); void onRemove(step.id); } }] : []),
            ]} /></TableCell>}
          </TableRow>;
        })}
        {canEdit && <TableRow className="h-9 hover:bg-transparent">
          <TableCell />
          <TableCell colSpan={9} className="pl-1"><Input ref={adding} aria-label={t("New step")} placeholder={t("Add step…")} value={title} maxLength={STEP_TITLE_LIMIT} className={cn(inlineStyle, "ml-7 h-auto max-w-80")}
            onChange={event => setTitle(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void add(); } }} /></TableCell>
          <TableCell />
        </TableRow>}
      </TableBody>
    </Table>
  </div>;
}
