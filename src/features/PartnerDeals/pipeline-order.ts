import { cashValue } from "./deal-presentation";
import type { RecordOrder } from "./DirectoryControls";
import type { Deal } from "./types";

export const sortLabels = {
  name: "Name",
  value: "Value",
  confidence: "Confidence",
  followUp: "Follow-up date",
  assignee: "Assignee",
  number: "Number",
  created: "Creation date",
};

export type PipelineSort = RecordOrder<keyof typeof sortLabels>;
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function sortValue(deal: Deal, field: PipelineSort["field"], names: Map<string, string>) {
  switch (field) {
    case "name":
      return deal.opportunityKind === "grant" ? deal.title : deal.organizationName;
    case "value":
      return cashValue(deal);
    case "confidence":
      return deal.probability;
    case "followUp":
      return deal.followUpOn;
    case "assignee":
      return deal.ownerMemberId ? names.get(deal.ownerMemberId) : null;
    case "number":
      return deal.dealNumber;
    case "created":
      return deal.createdAt ? Date.parse(deal.createdAt) : null;
  }
}

// Stable ties retain repository order. Unset values come last in either direction.
export function orderPipeline(deals: Deal[], sorts: PipelineSort[], members: { id: string; name: string }[]) {
  if (!sorts.length) return deals;
  const names = new Map(members.map((m) => [m.id, m.name]));
  return deals
    .map((deal) => ({ deal, keys: sorts.map((s) => sortValue(deal, s.field, names)) }))
    .sort((a, b) => {
      for (const [index, sort] of sorts.entries()) {
        const left = a.keys[index],
          right = b.keys[index];
        if (left == null || right == null) {
          if (left == null && right == null) continue;
          return left == null ? 1 : -1;
        }
        const compare =
          typeof left === "string" && typeof right === "string"
            ? collator.compare(left, right)
            : left < right
              ? -1
              : left > right
                ? 1
                : 0;
        if (compare) return sort.descending ? -compare : compare;
      }
      return 0;
    })
    .map((item) => item.deal);
}
