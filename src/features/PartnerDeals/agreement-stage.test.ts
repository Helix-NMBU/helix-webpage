import { expect, it } from "vitest";
import { addDays } from "../ProjectManagement/model";
import { agreementStage, agreementsToRenew, stagedAgreements, type AgreementPeriod } from "./agreement-stage";

const today = "2026-12-28";
const agreement = (id: string, startsOn: string | null, endsOn: string | null, more: Partial<AgreementPeriod> = {}): AgreementPeriod =>
  ({ id, organizationId: id, startsOn, endsOn, ...more });
const stage = (item: AgreementPeriod, ...others: AgreementPeriod[]) => agreementStage(item, [item, ...others], today);

it("moves an agreement from not started to expired, counting the last day", () => {
  expect(stage(agreement("a", "2027-01-01", "2027-12-31"))).toBe("upcoming");
  expect(stage(agreement("a", "2027-01-01", "2027-01-31"))).toBe("upcoming");
  expect(stage(agreement("a", "2026-08-01", addDays(today, 91)))).toBe("active");
  expect(stage(agreement("a", "2026-08-01", addDays(today, 90)))).toBe("expiring");
  expect(stage(agreement("a", "2026-08-01", today))).toBe("expiring");
  expect(stage(agreement("a", "2026-01-01", addDays(today, -1)))).toBe("expired");
});

it("flags a missing end date, and lets cancellation override the dates", () => {
  expect(stage(agreement("a", "2026-08-01", null))).toBe("no_end_date");
  expect(stage(agreement("a", null, null))).toBe("no_end_date");
  expect(stage(agreement("a", null, today, { cancelledAt: "2026-10-01" }))).toBe("cancelled");
});

it("counts only a later agreement with the same partner as a renewal", () => {
  const old = agreement("old", "2026-01-01", "2026-12-31");
  const next = agreement("next", "2027-01-01", "2027-12-31", { organizationId: "old" });
  expect(stage(old, next)).toBe("renewed");
  expect(stage(old, { ...next, endsOn: null })).toBe("renewed");
  for (const other of [
    { ...next, organizationId: "another" }, { ...next, cancelledAt: "2026-12-01" }, { ...next, opportunityKind: "grant" as const },
    { ...next, startsOn: null }, { ...next, startsOn: "2025-01-01" }, { ...next, endsOn: "2026-12-30" },
  ]) expect(stage(old, other)).toBe("expiring");
  // Without a company there is nothing to match on.
  expect(stage({ ...old, organizationId: undefined }, { ...next, organizationId: undefined })).toBe("expiring");
});

it("lists agreements that need contact first", () => {
  const items = [
    agreement("active", null, "2027-12-31"), agreement("long-expired", null, "2025-12-31"), agreement("undated", null, null),
    agreement("lapsed", null, "2026-12-20"), agreement("later", null, "2027-02-20"), agreement("sooner", null, "2027-01-10"),
    agreement("grant", null, "2027-01-05", { opportunityKind: "grant" }),
  ];
  const ids = (rows: { agreement: AgreementPeriod }[]) => rows.map(row => row.agreement.id);
  expect(ids(stagedAgreements(items, today))).toEqual(["grant", "sooner", "later", "lapsed", "long-expired", "undated", "active"]);
  expect(ids(agreementsToRenew(items, today))).toEqual(["sooner", "later", "lapsed"]);
});
