import { useMemo, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { canBrowseBom } from "../Bom/access";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import type { ComponentChange } from "../ProjectComponents/components";
import { componentsRepository } from "../ProjectComponents/components-repository";
import { osloDate } from "../ProjectManagement/model";
import type { WorkspaceDirectory } from "../Workspace/types";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { scheduleRepository } from "./repository";
import { openStages, planSchedule, type Schedule, type ScheduleChange } from "./schedule";
import { stepChanges } from "./step-changes";

/** The order status belongs to the part, but the schedule shows it for the whole car. */
type OrderChange = { projectId: string; order: Extract<ComponentChange, { action: "setSupply" }> };
export const scheduleRecord = {
  keep: "schedule", id: "schedule-load", loadError: "Could not load the schedule", saveError: "Could not save the schedule", load: scheduleRepository.load,
  async change(change: ScheduleChange | OrderChange) {
    if (!("order" in change)) return scheduleRepository.change(change);
    await componentsRepository.change(change.projectId, change.order);
    return scheduleRepository.load();
  },
};

/** The subsystems of the car with their steps and dates. */
export function useSchedule() {
  const { data, failed, busy, load, save } = useSharedRecord<Schedule, ScheduleChange | OrderChange>(scheduleRecord);
  const today = osloDate();
  const plan = useMemo(() => data && planSchedule(data, today), [data, today]);
  // The dates count on every stage, but the later ones are not shown before it is time to plan them.
  const shown = useMemo(() => data && openStages(data), [data]);
  const changes = useMemo(() => stepChanges(save), [save]);
  return { data, shown, plan, failed, busy, load, save, changes };
}

/** Waits for the member directory, and only lets current members in. */
export function CurrentMembers({ children }: { children: (directory: WorkspaceDirectory) => ReactNode }) {
  const directory = useWorkspace();
  const { t } = useMemberLanguage();
  if (!directory?.data) return directory?.loading ? <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />
    : <Button variant="outline" onClick={() => void directory?.refresh()}>{t("Try again")}</Button>;
  if (!canBrowseBom(directory.data)) return <p className="text-sm text-muted-foreground">{t("Current membership is required.")}</p>;
  return children(directory.data);
}
