import { createLocalProjectBudgetRepository } from "../../Finance/project-budget-local";
import type { ProjectBudgetDetail } from "../../Finance/project-budget-types";
import type { LocalPurchaseState } from "../../Finance/local-finance-read";
import { isLocalMemberMode, localMemberSignedIn } from "../../MemberPlatform/local-mode";
import type { BomWorkspace } from "../types";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { readLocalBomProject } from "../local-projects";
import { BomError } from "../model";
import { delivered, demand, supplyView, validateChange, type SupplyChange } from "./model";
import { localSupply, supplyKey } from "./storage";

function localFinance(season: string) {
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

function allocationsFor(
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

// As in bom_stock_receipts, validate current eligibility before accepting a
// delivery. The inventory caller separately checks the target branch.
export function localStockReceipts(bom: BomWorkspace) {
  if (!isLocalMemberMode() || !localMemberSignedIn()) throw new ProjectRequestError("Log in to continue.", 401);
  const { registered } = localFinance(bom.season);
  return allocationsFor(bom, localSupply(bom.season), registered).flatMap((a) =>
    a.valid
      ? a.receipts.map((r) => ({ ...r, placementId: a.placementId, revisionId: a.revisionId, unit: a.unit }))
      : [],
  );
}

export function localSupplyRequest(projectId: string, placementId: string, change?: SupplyChange) {
  return navigator.locks.request("helix-local-bom", async () => {
    try {
      const scope = await readLocalBomProject(projectId);
      const { season } = scope.bom;
      const { unit, revisionId } = demand(scope, placementId);
      const budget = await createLocalProjectBudgetRepository().load({ projectId });
      const access = budget.scopes.find((s) => s.projectId === projectId && s.seasonCode === season);
      const canManage = !!access?.responsibleDepartmentId && access.capabilities.canRegisterPurchase;
      const { eligible, registered } = localFinance(season);
      const all = localSupply(season);
      let record = all.find((item) => item.projectId === projectId && item.placementId === placementId);
      if (!record) {
        record = { version: 0, projectId, placementId, binding: null, allocations: [] };
        all.push(record);
      }
      const current = record;
      const read = () => {
        const allocations = allocationsFor(
          scope.bom,
          all.filter((item) => item.placementId === placementId),
          registered,
        );
        return supplyView(scope, placementId, {
          ...current,
          canManage,
          entries: eligible.filter((e) => e.project === projectId),
          allocations: allocations.filter((a) => a.project === projectId),
          invalidated: allocations.some((a) => !a.valid),
          otherReceived: allocations.reduce((n, a) => n + (a.project !== projectId && a.valid ? delivered(a) : 0), 0),
          otherCommitted: allocations.reduce((n, a) => n + (a.project !== projectId && a.valid ? a.quantity : 0), 0),
          lines: registered
            .filter((l) => l.project === projectId)
            .map((line) => ({
              ...line,
              available:
                line.quantity -
                all
                  .flatMap((item) => item.allocations)
                  .reduce((n, a) => n + (a.lineId === line.id ? a.quantity : 0), 0),
            })),
        });
      };
      if (!change) return read();
      const action = validateChange(read(), change);
      if (!action) return read();
      switch (action.action) {
        case "bind":
          current.binding = { entryId: action.entryId, unit, revisionId };
          break;
        case "unbind":
          current.binding = null;
          break;
        case "allocate":
        case "sponsor":
          current.allocations.push({
            id: crypto.randomUUID(),
            lineId: action.action === "allocate" ? action.lineId : null,
            entryId: action.action === "allocate" ? action.entryId : null,
            quantity: action.quantity,
            revisionId,
            unit,
            receipts: [],
          });
          break;
        case "settle":
          current.allocations.find(a => a.id === action.id)!.quantity = action.quantity;
          break;
        case "increase":
          current.allocations.find(a => a.id === action.id)!.quantity += action.quantity;
          break;
        case "receive":
          if (all.some((item) => item.allocations.some((a) => a.receipts.some((r) => r.id === action.receiptId))))
            throw new BomError("Supply or approval changed. Reload before saving.", 409);
          current.allocations
            .find((a) => a.id === action.id)!
            .receipts.push({
              id: action.receiptId,
              quantity: action.quantity,
              receivedAt: new Date().toISOString(),
            });
          break;
        case "release":
          current.allocations = current.allocations.filter((a) => a.id !== action.id);
          break;
      }
      current.version++;
      localStorage.setItem(supplyKey(season), JSON.stringify(all));
      return read();
    } catch (error) {
      if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
      throw error;
    }
  });
}
