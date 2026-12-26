import { bomRequest } from "../repository";
import { isLocalMemberMode } from "../../MemberPlatform/local-mode";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { BomError } from "../model";
import type { Change, CostView } from "./model";

export function costingRepository() {
  const send = bomRequest();
  return async (buildId: string, reportId?: string, change?: Change): Promise<CostView> => {
    if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
      try { return await (await import("./local")).localCosting(buildId, reportId, change); }
      catch (error) {
        if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
        throw error;
      }
    }
    const query = new URLSearchParams({ buildId });
    if (reportId) query.set("reportId", reportId);
    const result = await send("bom-costing&" + query, change);
    if (!Array.isArray(result?.reports)) throw new ProjectRequestError("Please try again.", 503);
    return result;
  };
}
