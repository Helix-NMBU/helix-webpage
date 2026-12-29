import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { currentStage, suppliedStage, type PartProgress } from "./model";
import { PART_STAGES, type PartStage } from "./types";

const stages = {
  designed: { label: "Designed", icon: "todo" }, ordered: { label: "Ordered", icon: "in_progress" },
  in_production: { label: "In production", icon: "in_progress" }, done: { label: "Done", icon: "done" },
} as const;

/** Shows how far a part has come. Purchases and deliveries move it on, so stages before those cannot be chosen. */
export function PartStageSelect({ name, part, canEdit, onChange, labelClassName }: {
  name: string; part: PartProgress; canEdit: boolean; onChange: (stage: PartStage) => void; labelClassName?: string;
}) {
  const { t } = useMemberLanguage();
  const current = currentStage(part);
  const earliest = PART_STAGES.indexOf(suppliedStage(part));
  const shown = (stage: PartStage, className?: string) => <span className="flex items-center gap-2 whitespace-nowrap">
    <TaskStatusIcon status={stages[stage].icon} /><span className={className}>{t(stages[stage].label)}</span>
  </span>;
  if (!canEdit) return shown(current, labelClassName);
  return <Select value={current} onValueChange={stage => onChange(stage as PartStage)}>
    <SelectTrigger size="sm" aria-label={t("Status for {name}", { name })}
      className="-ml-2 w-[calc(100%+var(--spacing)*2)] gap-1 border-transparent bg-transparent px-2 shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:hidden">
      <SelectValue>{shown(current, labelClassName)}</SelectValue>
    </SelectTrigger>
    <SelectContent position="popper">{PART_STAGES.map((stage, index) => <SelectItem key={stage} value={stage} disabled={index < earliest}>{shown(stage)}</SelectItem>)}</SelectContent>
  </Select>;
}
