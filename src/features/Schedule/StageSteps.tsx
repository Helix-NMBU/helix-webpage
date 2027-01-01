import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { cn } from "@libs/lib/utils";
import { MemberActionsMenu } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { InlineField, inlineStyle } from "../ProjectComponents/InlineField";
import type { ProjectMember, TaskType } from "../ProjectManagement/types";
import { CARD } from "./car-layout";
import type { Plan } from "./plan";
import { canPlan, canReport, confirmRefusal, isUndecided, stageOfPhase, STEP_TITLE_LIMIT, type Schedule, type ScheduledComponent, type Stage, type StageProgress } from "./schedule";
import { Day } from "./Slack";
import type { StepChanges } from "./step-changes";
import { People, StatusSelect } from "./StepTable";

/** The type of a step that is added to a stage. It can be changed on the page of the component. */
const NEW_TYPE: Record<Stage, TaskType> = { design: "design", prepare: "preparation", production: "manufacturing", assembly: "assembly" };
const row = { height: CARD.row };

/** The plan for one stage, edited inside its card on the canvas. Its height has to match `cardHeight`. */
export function StageSteps({ schedule, plan, component, progress, members, address, busy, changes, onConfirmed }: {
  schedule: Schedule; plan: Plan; component: ScheduledComponent; progress: StageProgress; members: ProjectMember[]; address: string; busy: boolean; changes: StepChanges; onConfirmed: () => void;
}) {
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [title, setTitle] = useState("");
  const adding = useRef<HTMLInputElement>(null);
  const { suggested } = progress, isConcept = progress.stage === "concept", stage = stageOfPhase(progress.stage);
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  const canEdit = canPlan(schedule, component);
  const latest = (id: string) => plan.steps.get(id)?.latest ?? "";
  const steps = [...progress.steps].sort((a, b) => latest(a.id).localeCompare(latest(b.id)));
  const choice = isConcept && isUndecided(component) && component.choiceStepId ? plan.steps.get(component.choiceStepId) : undefined;
  const confirmed = component.confirmations.find(item => item.stage === stage);
  const refused = suggested ? confirmRefusal(component, schedule.steps, stage) : null;
  async function add() {
    const typed = title.trim();
    if (!typed) return;
    setTitle("");
    if (!await changes.add(component.id, { title: typed, type: NEW_TYPE[stage] }, true)) setTitle(current => current || typed);
  }
  return <>
    <ul aria-label={t("Steps")}>{steps.map(step => <li key={step.id} style={row} className="flex items-center gap-1 border-t px-2 text-sm">
      <StatusSelect step={step} canChange={canReport(schedule, step)} onChange={status => void changes.status(step, status)} />
      <div className={cn("min-w-0 flex-1", step.status === "cancelled" && "text-muted-foreground")} title={step.title}>
        {canEdit ? <InlineField label={t("Step name")} required value={step.title} maxLength={STEP_TITLE_LIMIT} className="h-7 overflow-hidden whitespace-nowrap" onSave={value => changes.edit(step, () => ({ title: value }))} />
          : <span className="block truncate px-1.5">{step.title}</span>}</div>
      <span className="flex shrink-0 items-center tabular-nums">{canEdit ? <InlineField label={t("Working days for {name}", { name: step.title })} required inputMode="numeric" className="h-7 w-10 text-right" value={String(step.days)}
        onSave={value => changes.edit(step, () => ({ days: Number(value) }))} /> : step.days}<span className="text-muted-foreground">{t("d")}</span></span>
      <div className="flex w-16 shrink-0 justify-center"><People step={step} members={members} eligible={members.filter(member => project.memberIds.includes(member.id))} disabled={!canEdit} onSave={assigneeIds => changes.edit(step, () => ({ assigneeIds }))} /></div>
      {(canEdit || !!project.access && !step.suggested) && <MemberActionsMenu name={step.title} actions={[
        ...(project.access && !step.suggested ? [{ label: "Open task", onSelect: () => void navigate(`/tasks/${step.id}`, { state: { from: pathname + search } }) }] : []),
        ...(canEdit ? [{ label: "Remove", destructive: true, onSelect: () => { adding.current?.focus(); void changes.remove(step); } }] : []),
      ]} />}
    </li>)}</ul>
    {/* Concepts are added on the page of the component. */}
    {canEdit && !isConcept && <div style={row} className="flex items-center border-t px-2">
      <Input ref={adding} aria-label={t("New step")} placeholder={t("Add step…")} value={title} maxLength={STEP_TITLE_LIMIT} className={cn(inlineStyle, "ml-8 h-7")}
        onChange={event => setTitle(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void add(); } }} />
    </div>}
    <div style={{ height: CARD.foot }} className="flex items-center gap-2 border-t px-3 text-xs text-muted-foreground">
      <span className="min-w-0 flex-1 truncate">{refused ? t(refused) : choice ? <>{t("Choose by")} <Day date={choice.latest} late={choice.slack !== null && choice.slack < 0} /></>
        : !suggested && confirmed && <>{confirmed.name ? t("Confirmed by {name}", { name: confirmed.name }) : t("Confirmed")} · <Day date={confirmed.at.slice(0, 10)} /></>}</span>
      <Button asChild size="sm" variant="ghost"><Link to={address} state={{ from: pathname + search }}>{t("Open subsystem")}</Link></Button>
      {suggested && !refused && canEdit && <Button type="button" size="sm" disabled={busy} onClick={() => void changes.confirm(component.id, stage).then(saved => { if (saved) onConfirmed(); })}>{t("Confirm plan")}</Button>}
    </div>
  </>;
}
