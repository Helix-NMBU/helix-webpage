import { createLocalProjectBudgetRepository } from "../../Finance/project-budget-local";
import type { ProjectBudgetDetail } from "../../Finance/project-budget-types";
import type { LocalPurchaseState } from "../../Finance/local-finance-read";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { readLocalBomProject } from "../local-projects";
import { BomError } from "../model";
import { demand, supplyView, validateChange, type SupplyChange } from "./model";
import { localSupply, supplyKey } from "./storage";

export function localSupplyRequest(projectId: string, placementId: string, change?: SupplyChange) {
  return navigator.locks.request("helix-local-bom", async () => {
    try {
      const scope = await readLocalBomProject(projectId);
      const { season } = scope.bom;
      const { unit, revisionId } = demand(scope, placementId);
      const budget = await createLocalProjectBudgetRepository().load({ projectId });
      const access = budget.scopes.find((s) => s.projectId === projectId && s.seasonCode === season);
      const canManage = !!access?.responsibleDepartmentId && access.capabilities.canRegisterPurchase;
      const { budgets }: { budgets: ProjectBudgetDetail[] } = JSON.parse(
        localStorage.getItem("helix-project-budgets-local-v1") ?? '{"budgets":[]}',
      );
      const purchases: LocalPurchaseState = JSON.parse(
        localStorage.getItem("helix-project-purchases-local-v1") ?? "{}",
      );
      const all = localSupply(season);
      let record = all.find((item) => item.projectId === projectId && item.placementId === placementId);
      if (!record) {
        record = { version: 0, projectId, placementId, binding: null, allocations: [] };
        all.push(record);
      }
      const current = record;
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
      const read = () => {
        const allocations = all.flatMap((item) =>
          item.placementId !== placementId
            ? []
            : item.allocations.map((a) => ({
                ...a,
                project: item.projectId,
                valid:
                  item.binding?.revisionId === revisionId &&
                  item.binding.unit === unit &&
                  registered.some(
                    (l) => l.project === item.projectId && l.id === a.lineId && l.entryId === item.binding?.entryId,
                  ),
              })),
        );
        return supplyView(scope, placementId, {
          ...current,
          canManage,
          entries: eligible.filter((e) => e.project === projectId),
          allocations: allocations.filter((a) => a.project === projectId),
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
      switch (action.action) {
        case "bind":
          current.binding = { entryId: action.entryId, unit, revisionId };
          break;
        case "unbind":
          current.binding = null;
          break;
        case "allocate":
          current.allocations.push({ id: crypto.randomUUID(), lineId: action.lineId, quantity: action.quantity });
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
