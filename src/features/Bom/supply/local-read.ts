import type { ProjectBudgetDetail } from "../../Finance/project-budget-types";
import type { LocalPurchaseState } from "../../Finance/local-finance-read";
import type { BomProjectIndex } from "../project-links";
import type { BomWorkspace } from "../types";
import { delivered } from "./model";
import { localSupply } from "./storage";

export function localFinance(season: string) {
  const { budgets }: { budgets: ProjectBudgetDetail[] } = JSON.parse(
    localStorage.getItem("helix-project-budgets-local-v1") ?? '{"budgets":[]}',
  );
  const purchases: LocalPurchaseState = JSON.parse(localStorage.getItem("helix-project-purchases-local-v1") ?? "{}");
  const eligible = budgets
    .filter((b) => b.seasonCode === season && b.approvedVersionId)
    .flatMap((b) =>
      (b.approvedVersion?.entries ?? []).flatMap((e) =>
        e.budgetItemId && !e.removed && e.status !== "cancelled"
          ? [
              {
                project: b.projectId,
                id: e.budgetItemId,
                label: [e.publicRef, e.description].filter(Boolean).join(" · "),
                approval: b.approvedVersionId,
              },
            ]
          : [],
      ),
    );
  const registered = Object.values(purchases.records ?? {}).flatMap((p) =>
    (purchases.overrides?.[p.id]?.status ?? p.status) === "voided"
      ? []
      : p.purchase.lines.flatMap((line, index) => {
          const project = line.projectId ?? p.projectId;
          const entry = eligible.find((e) => e.project === project && e.id === line.budgetItemId);
          return entry && !line.unbudgeted && (!p.projectId || p.projectId === project)
            ? [
                {
                  project,
                  entryId: entry.id,
                  id: p.id + "-line-" + (index + 1),
                  label: p.publicRef + "-L" + (index + 1) + " · " + line.description,
                  quantity: Math.floor(Number(line.quantity || "1")),
                },
              ]
            : [];
        }),
  );
  return { eligible, registered };
}

export function allocationsFor(
  bom: BomWorkspace,
  records: ReturnType<typeof localSupply>,
  registered: ReturnType<typeof localFinance>["registered"],
) {
  return records.flatMap((item) => {
    const placement = bom.placements.find((p) => p.id === item.placementId);
    return item.allocations.map((a) => ({
      ...a,
      project: item.projectId,
      placementId: item.placementId,
      valid:
        !!placement &&
        placement.revisionId === a.revisionId &&
        placement.unit === a.unit &&
        (a.lineId === null ||
          ((item.binding?.entryId === a.entryId || delivered(a) === a.quantity) &&
            registered.some(
              (line) => line.project === item.projectId && line.id === a.lineId && line.entryId === a.entryId,
            ))),
    }));
  });
}

// Only expose quantities here. Project and purchase details use their own access checks.
export function localPlacementSupply(bom: BomWorkspace) {
  const totals: BomProjectIndex["supply"] = {};
  const records = localSupply(bom.season);
  if (!records.length) return totals;
  const { registered } = localFinance(bom.season);
  for (const allocation of allocationsFor(bom, records, registered)) {
    const row = totals[allocation.placementId] ??= { committed: 0, received: 0, invalidated: false };
    if (allocation.valid) {
      row.committed += allocation.quantity;
      row.received += delivered(allocation);
    } else row.invalidated = true;
  }
  return totals;
}
