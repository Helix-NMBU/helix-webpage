import { localBomRequest } from "../local-repository";
import { BomError } from "../model";
import { costReport, requireBuild, type Change, type CostView, type Report } from "./model";

export async function localCosting(buildId: string, reportId?: string, change?: Change): Promise<CostView> {
  return navigator.locks.request("helix-local-costing", async () => {
    const data = await localBomRequest();
    requireBuild(data, buildId);
    const key = "helix-cost-reports-v1:" + data.season + ":" + buildId;
    const saved: Report[] = JSON.parse(localStorage.getItem(key) ?? "[]");
    const id = reportId ?? saved[0]?.id;
    if (!id) return { bomVersion: data.version, reports: [], report: null };
    const report = await costReport(data, buildId, id, saved.find(item => item.id === id) ?? null, change);
    if (!report) throw new BomError("Choose a report.");
    const updated = [...saved.filter(item => item.id !== id), report];
    if (change) localStorage.setItem(key, JSON.stringify(updated));
    return { bomVersion: data.version, reports: updated.map(({ id, event, rules, frozenAt }) => ({ id, event, rules, frozenAt })), report };
  });
}
