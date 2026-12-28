import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { APPLICATION_STAGES, STAGE_LABELS, isApplicationStage, type ApplicationStage } from "./stages";
import type { ApplicationRow } from "./website-api";

const dot: Record<ApplicationStage, string> = {
  new: "bg-muted-foreground/60",
  reviewing: "bg-amber-500",
  interview: "bg-blue-500",
  offer: "bg-violet-500",
  accepted: "bg-emerald-500",
  rejected: "bg-red-500",
};

export function StageDot({ stage }: { stage: ApplicationStage }) {
  return <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dot[stage])} />;
}

/** `onMove` receives the trigger so a confirmation can return focus to it. */
export function ApplicationStageControl({ row, busy, onMove }: {
  row: ApplicationRow;
  busy: boolean;
  onMove: (row: ApplicationRow, stage: ApplicationStage, opener: HTMLElement | null) => void;
}) {
  const { t } = useMemberLanguage();
  const id = `application-stage-${row.id}`;
  return (
    <Select
      value={row.stage}
      disabled={busy}
      onValueChange={(value) => {
        if (isApplicationStage(value)) onMove(row, value, document.getElementById(id));
      }}
    >
      <SelectTrigger
        id={id}
        size="sm"
        aria-label={t("Change stage for {name}", { name: row.full_name })}
        className="-ml-2 h-7 gap-1.5 border-transparent bg-transparent px-2 text-xs shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {APPLICATION_STAGES.map((stage) => (
          <SelectItem key={stage} value={stage}>
            <span className="flex items-center gap-2"><StageDot stage={stage} />{t(STAGE_LABELS[stage])}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
