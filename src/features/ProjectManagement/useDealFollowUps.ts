import { useEffect, useState } from "react";
import { useMemberFeatureAccess } from "../MemberPlatform/MemberFeatureAccess";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { MEMBER_DATA_FRESH_MS } from "../MemberPlatform/member-data-cache";
import { dealLabel } from "../PartnerDeals/deal-presentation";
import type { DealFollowUp } from "../PartnerDeals/types";
import type { ProjectWorkspace, Task } from "./types";

// Keep private Pipeline data out of the shared project workspace and its cache.
export function useDealFollowUps({ viewerId, season }: Pick<ProjectWorkspace, "viewerId" | "season">) {
  const { member, status } = useMemberFeatureAccess();
  const enabled = status === "ready" && member?.sponsorPages?.pipeline;
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [items, setItems] = useState<DealFollowUp[] | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setItems(null);
      return;
    }
    let version = 0;
    let pending = false;
    let refreshedAt = 0;
    async function load() {
      if (pending) return;
      pending = true;
      const request = ++version;
      try {
        const { loadMyFollowUps } = await import("../PartnerDeals/repository");
        if (request !== version) return;
        const result = await loadMyFollowUps();
        if (request === version) { refreshedAt = Date.now(); setItems(result); }
      } catch {
        if (request !== version) return;
        setItems([]);
        notify(t("Could not load follow-ups"), t("Refresh My tasks to try again."), {
          variant: "error", id: "my-follow-ups", href: null,
          action: { label: t("Try again"), onClick: () => setRefresh(n => n + 1) },
        });
      } finally { pending = false; }
    }
    const onFocus = () => { if (!document.hidden && Date.now() - refreshedAt >= MEMBER_DATA_FRESH_MS) void load(); };
    void load();
    window.addEventListener("focus", onFocus);
    return () => {
      version++;
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, viewerId, refresh, notify, t]);

  const tasks = enabled && items ? items.filter(item => item.ownerMemberId === viewerId).map((item): Task => ({
    id: "deal-follow-up:" + item.id,
    followUpDealId: item.id,
    title: item.opportunityKind === "grant"
      ? t("Follow up on {grant}", { grant: dealLabel(item) })
      : t("Follow up with {deal}", { deal: dealLabel(item) }),
    deadline: item.followUpOn,
    assigneeIds: [item.ownerMemberId],
    partnerName: item.organizationName,
    kind: "task", status: "todo", priority: "normal", category: "operations",
    projectId: null, milestoneId: null, startDate: null, completedAt: null,
    season, revision: item.revision, createdAt: item.createdAt, updatedAt: item.createdAt,
    description: "", blockedReason: "",
  })) : [];
  function reload() { setRefresh(n => n + 1); }

  async function complete(task: Task) {
    if (!enabled || !task.followUpDealId) return false;
    try {
      const { completeFollowUp } = await import("../PartnerDeals/repository");
      const item = items?.find(candidate => candidate.id === task.followUpDealId && candidate.revision === task.revision);
      if (!item || item.ownerMemberId !== viewerId || !await completeFollowUp(item)) {
        notify(t("Follow-up changed"), t("Check the latest date and assignee in Pipeline."), { variant: "warning", href: null });
        return false;
      }
      setItems(current => current?.filter(candidate => candidate !== item) ?? null);
      return true;
    } finally {
      reload();
    }
  }

  const loading = status === "loading" || (!!enabled && items === null);
  return { tasks, reload, complete, loading };
}
