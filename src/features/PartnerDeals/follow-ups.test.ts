import { expect, it, vi } from "vitest";
import { completeFollowUp } from "./repository";
import type { Deal, DealFollowUp } from "./types";

const reminder: DealFollowUp = {
  id: "deal", ownerMemberId: "alex", followUpOn: "2026-12-10", revision: 2,
  createdAt: "2026-12-01T12:00:00Z", title: "Equipment", organizationName: "Partner",
};

it("does not clear a changed, closed, or reassigned follow-up from an old task", async () => {
  const deal: Deal = {
    ...reminder, organizationId: "partner", stage: "proposal", contactName: "", contactEmail: "",
    agreementLink: "", startsOn: null, endsOn: null, negotiationNotes: "", contributions: [], deliverables: [],
  };
  const save = vi.fn();
  const changes: Partial<Deal>[] = [
    { ownerMemberId: "sam" }, { ownerMemberId: null }, { followUpOn: "2026-12-14" },
    { revision: 3 }, { stage: "won" }, { stage: "lost" }, { cancelledAt: "2026-12-09T12:00:00Z" },
  ];
  for (const change of changes) {
    const load = async () => ({ canManage: true, deals: [{ ...deal, ...change }], organizations: [], seasons: [] });
    expect(await completeFollowUp(reminder, { load, save })).toBe(false);
  }
  expect(save).not.toHaveBeenCalled();
});
