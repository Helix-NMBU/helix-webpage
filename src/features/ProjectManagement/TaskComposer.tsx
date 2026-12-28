import { canAddTask, canManageProjectWork } from "./permissions";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Textarea } from "@libs/components/ui/textarea";
import { Switch } from "@libs/components/ui/switch";
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconChevronRight,
} from "@tabler/icons-react";
import { TaskComposerAttributes } from "./TaskComposerAttributes";
import { EmailTaskDraft } from "./EmailTaskDraft";
import { Choice, Field, TaskTypeField } from "./TaskFields";
import {
  CATEGORY_LABELS,
  TASK_CATEGORIES,
  type ProjectMutation,
  type ProjectWorkspace,
  type TaskCategory,
  type TaskInput,
} from "./types";
import { compatibleMilestones, updateTaskDraft } from "./progress";
import { validateTask } from "./model";
import { dropTaskDraft, keepTaskDraft, restoreTaskDraft } from "./task-draft";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { allowToastAction } from "../MemberPlatform/allowToastAction";
import { useMemberViewport, WideOnly } from "../MemberPlatform/MemberViewport";
import { useNotify } from "../MemberPlatform/MemberNotifications";

export function TaskComposer({
  workspace,
  category,
  projectId,
  busy,
  onSave,
  onClose,
  onCloseAutoFocus,
  initialAssigneeIds,
  initialStatus = "todo",
  initialPriority = "normal",
  allowMilestones = true,
  personal = false,
  initialKind = "task",
  initialMilestoneId = null,
}: {
  workspace: ProjectWorkspace;
  category?: TaskCategory;
  projectId: string | null;
  busy: boolean;
  initialAssigneeIds?: string[];
  initialStatus?: TaskInput["status"];
  initialPriority?: TaskInput["priority"];
  allowMilestones?: boolean;
  /** Opened from My tasks, where everyone, Leads included, adds tasks only for themselves. */
  personal?: boolean;
  initialKind?: TaskInput["kind"];
  initialMilestoneId?: string | null;
  onSave: (mutation: ProjectMutation) => Promise<boolean>;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const { t } = useMemberLanguage();
  const { compact } = useMemberViewport();
  const addable = workspace.projects.filter(
    (project) => (!category || project.category === category) && canAddTask(project, workspace),
  );
  const managed = addable.filter(project => canManageProjectWork(project, workspace));
  const forOthers = !!initialAssigneeIds?.some(id => id !== workspace.viewerId);
  // Members add tasks only for themselves, so other work needs a project they lead.
  const projectsFor = (kind: TaskInput["kind"]) => kind === "milestone" || forOthers ? managed : addable;
  const areaProjects = projectsFor(initialKind);
  const initialProject = areaProjects.find(project => project.id === projectId)
    ?? (areaProjects.length === 1 ? areaProjects[0] : null);
  const initialProjectId = initialProject?.id ?? null;
  const initialMilestones = workspace.tasks.filter(
    (task) =>
      task.kind === "milestone" &&
      task.projectId &&
      task.projectId === initialProjectId &&
      task.category === initialProject?.category &&
      task.status !== "cancelled",
  );
  // Closing the dialog keeps unsent text. Each place that opens it has its own draft.
  const [draftKey] = useState(() => ["task-draft", workspace.viewerId, category, projectId, initialKind].join(":"));
  const [opened] = useState<TaskInput>(() => ({
    title: "",
    description: "",
    category: initialProject?.category ?? category ?? TASK_CATEGORIES[0],
    projectId: initialProjectId,
    milestoneId:
      initialKind === "task"
        ? (initialMilestones.find((item) => item.id === initialMilestoneId)
            ?.id ??
          (initialMilestones.length === 1 ? initialMilestones[0].id : null))
        : null,
    assigneeIds: initialAssigneeIds ?? (!category && workspace.members.some(member => member.id === workspace.viewerId) ? [workspace.viewerId] : []),
    deadline: null,
    startDate: null,
    status: initialStatus,
    priority: initialPriority,
    kind: initialKind,
    partnerName: "",
    blockedReason: "",
  }));
  const [kept] = useState(() => restoreTaskDraft(draftKey, opened, workspace));
  const [id, setId] = useState(() => kept?.id ?? crypto.randomUUID());
  const [entered, setDraft] = useState<TaskInput>(kept?.draft ?? opened);
  const ownOnly = personal || (entered.projectId ? !managed.some(project => project.id === entered.projectId) : !managed.length);
  // Derived, so choosing a project they lead brings back the assignees they picked.
  const draft: TaskInput = ownOnly ? { ...entered, kind: "task", assigneeIds: [workspace.viewerId] } : entered;
  const projects = projectsFor(draft.kind);
  const [details, setDetails] = useState(kept?.details ?? initialKind === "milestone");
  const [expanded, setExpanded] = useState(false);
  const [createMore, setCreateMore] = useState(false);
  const notify = useNotify();
  const titleInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    titleInput.current?.focus();
  }, [id]);
  useEffect(() => {
    keepTaskDraft(draftKey, { id, draft: entered, opened, details });
  }, [draftKey, id, entered, opened, details]);
  const change = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) =>
    setDraft((previous) => {
      const next = updateTaskDraft(previous, key, value, workspace.tasks);
      if (!category && key === "projectId" && value !== previous.projectId) {
        const project = addable.find(item => item.id === value);
        next.category = project?.category ?? TASK_CATEGORIES[0];
        next.partnerName = "";
        const choices = compatibleMilestones(workspace.tasks, next);
        next.milestoneId = next.kind === "task" && choices.length === 1 ? choices[0].id : null;
      }
      return next;
    });
  const milestones = compatibleMilestones(workspace.tasks, draft);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    try {
      if (!projects.some(project => project.id === draft.projectId && project.category === draft.category)) {
        throw new Error("Choose a project you can add work to.");
      }
      const saved = await onSave({
        action: "save_task",
        id,
        expectedRevision: 0,
        task: validateTask(draft),
      });
      if (!saved) return;
      dropTaskDraft(draftKey, id);
      if (createMore && !compact) {
        setId(crypto.randomUUID());
        setDraft((previous) => ({ ...previous, title: "", description: "" }));
      } else onClose();
    } catch (error) {
      notify(
        t("Could not create task"),
        t(error instanceof Error ? error.message : "Please try again."),
        { variant: "error", href: null },
      );
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        data-task-dialog=""
        onInteractOutside={allowToastAction}
        className={`flex max-h-[90svh] flex-col gap-0 overflow-y-auto rounded-2xl border bg-card p-0 ${expanded ? "h-[90svh] sm:max-w-[calc(100%-2rem)]" : "sm:max-w-4xl"}`}
        closeLabel={t("Close")}
        showCloseButton={!busy}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="shrink-0 px-6 pb-3 pt-5 pr-24">
          <div className="flex items-center gap-2">
            <span className="rounded-full border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
              HELIX
            </span>
            <IconChevronRight
              aria-hidden="true"
              className="size-4 text-muted-foreground"
            />
            <DialogTitle className="text-base font-medium">
              {t(draft.kind === "milestone" ? "New milestone" : "New task")}
            </DialogTitle>
            {draft.kind === "task" && (
              <WideOnly className="ml-auto"><EmailTaskDraft
                draft={draft}
                disabled={busy}
                onApply={text => setDraft(previous => ({ ...previous, ...text }))}
              /></WideOnly>
            )}
          </div>
          <DialogDescription className="sr-only">
            {t(draft.kind === "milestone" ? "Create a milestone in {area}." : "Create a task in {area}.", {
              area: category ? t(CATEGORY_LABELS[category]) : t("one of your projects"),
            })}
          </DialogDescription>
        </DialogHeader>
        {!compact && <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={
            t(expanded ? "Restore task dialog size" : "Expand task dialog")
          }
          title={t(expanded ? "Restore size" : "Expand")}
          className="absolute right-14 top-4"
          disabled={busy}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? (
            <IconArrowsMinimize aria-hidden="true" className="size-4" />
          ) : (
            <IconArrowsMaximize aria-hidden="true" className="size-4" />
          )}
        </Button>}
        <form
          onSubmit={(event) => void submit(event)}
          className={compact ? "flex shrink-0 flex-col" : "flex min-h-0 flex-1 flex-col"}
        >
          <fieldset disabled={busy} className={compact ? "flex min-w-0 flex-col" : "flex min-h-0 flex-1 flex-col"}>
            <div className="flex-1 space-y-4 px-6 pb-3 pt-4">
              <Label htmlFor="new-task-title" className="sr-only">
                {t("Task title")}
              </Label>
              <Textarea
                ref={titleInput}
                id="new-task-title"
                autoFocus
                required
                maxLength={200}
                rows={1}
                placeholder={
                  t(draft.kind === "milestone" ? "Milestone title" : "Task title")
                }
                className={`${compact ? "min-h-11 pt-2" : "min-h-10"} resize-none border-0 bg-transparent p-0 text-xl font-medium shadow-none focus-visible:ring-0 md:text-xl dark:bg-transparent`}
                value={draft.title}
                onChange={(event) => change("title", event.target.value)}
              />
              <Label htmlFor="new-task-description" className="sr-only">
                {t("Description")}
              </Label>
              <Textarea
                id="new-task-description"
                maxLength={2000}
                rows={5}
                placeholder={t("Add description…")}
                className="min-h-36 resize-y border-0 bg-transparent p-0 text-base shadow-none focus-visible:ring-0 dark:bg-transparent"
                value={draft.description}
                onChange={(event) => change("description", event.target.value)}
              />
              {draft.category === "partnership-deliverables" && (
                <Field id="new-task-partner" label={t("Sponsor or partner")}>
                  <Input
                    id="new-task-partner"
                    required
                    maxLength={200}
                    value={draft.partnerName}
                    onChange={(event) =>
                      change("partnerName", event.target.value)
                    }
                    placeholder={t("Which partner is this deliverable for?")}
                  />
                </Field>
              )}
              {draft.status === "blocked" && (
                <Field id="new-task-blocked" label={t("Blocked reason")}>
                  <Textarea
                    id="new-task-blocked"
                    required
                    maxLength={500}
                    rows={2}
                    value={draft.blockedReason}
                    onChange={(event) =>
                      change("blockedReason", event.target.value)
                    }
                    placeholder={t("What is blocking this task?")}
                  />
                </Field>
              )}
              {!projects.length && (
                <p className="text-sm text-muted-foreground">
                  {t("A project manager needs to add a project in this area before work can be created.")}
                </p>
              )}
              {draft.projectId && draft.kind === "task" && !milestones.length && (
                <p className="text-sm text-muted-foreground">
                  {t("Choose a project with an available milestone, or create a milestone in the project first.")}
                </p>
              )}
              {details && (
                <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
                  {allowMilestones && !ownOnly && (
                    <Field id="new-task-kind" label={t("Work item")}>
                      <Choice
                        id="new-task-kind"
                        disabled={busy}
                        value={draft.kind}
                        onChange={(value) =>
                          change("kind", value as TaskInput["kind"])
                        }
                        options={[
                          { value: "task", label: t("Task") },
                          { value: "milestone", label: t("Milestone") },
                        ]}
                      />
                    </Field>
                  )}
                  {draft.kind === "task" && (
                    <TaskTypeField id="new-task-type" value={draft.taskType} disabled={busy} onChange={value => change("taskType", value)} />
                  )}
                  <Field id="new-task-start" label={t("Start date")}>
                    <Input
                      id="new-task-start"
                      type="date"
                      min="2000-01-01"
                      max="2100-12-31"
                      value={draft.startDate ?? ""}
                      onChange={(event) =>
                        change("startDate", event.target.value || null)
                      }
                    />
                  </Field>
                </div>
              )}
            </div>
            <TaskComposerAttributes
              draft={draft}
              workspace={workspace}
              projects={projects}
              ownOnly={ownOnly}
              personal={personal}
              busy={busy}
              details={details}
              onDetails={() => setDetails((value) => !value)}
              onChange={change}
            />
            <div className={`flex shrink-0 flex-wrap items-center justify-end gap-3 px-6 ${compact ? "sticky bottom-0 z-10 border-t bg-card py-3" : "pb-5 pt-4"}`}>
              {!compact && <div className="mr-1 flex items-center gap-2 whitespace-nowrap">
                <Switch
                  id="create-another-task"
                  checked={createMore}
                  disabled={busy}
                  onCheckedChange={setCreateMore}
                  className="data-[state=checked]:bg-primary data-[state=unchecked]:bg-muted-foreground/40 [&>span]:translate-x-0 data-[state=checked]:[&>span]:translate-x-[calc(100%-2px)]"
                />
                <Label
                  htmlFor="create-another-task"
                  className="text-sm font-normal text-muted-foreground"
                >
                  {t("Create more")}
                </Label>
              </div>}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => { dropTaskDraft(draftKey, id); onClose(); }}
              >
                {t("Cancel")}
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className="rounded-full px-5"
              >
                {t(busy ? "Creating…" : draft.kind === "milestone" ? "Create milestone" : "Create task")}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
