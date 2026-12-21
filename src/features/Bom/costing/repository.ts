import { memberLoadFailure, memberSessionToken } from "../../MemberCV/session";
import { CvRequestError } from "../../MemberCV/repository";
import { isLocalMemberMode } from "../../MemberPlatform/local-mode";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { BomError } from "../model";
import type { Change, CostView } from "./model";

export function costingRepository() {
  const session = { current: null as string | null };
  return async (buildId: string, reportId?: string, change?: Change): Promise<CostView> => {
    if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
      try { return await (await import("./local")).localCosting(buildId, reportId, change); }
      catch (error) {
        if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
        throw error;
      }
    }
    let token: string;
    try { token = await memberSessionToken(session); }
    catch (error) {
      if (error instanceof CvRequestError) throw new ProjectRequestError(error.message, error.status === 403 ? 401 : error.status);
      throw error;
    }
    const query = new URLSearchParams({ view: "bom-costing", buildId });
    if (reportId) query.set("reportId", reportId);
    const response = await fetch("/api/projects?" + query, {
      method: change ? "POST" : "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + token, ...(change ? { "Content-Type": "application/json" } : {}) },
      ...(change ? { body: JSON.stringify(change) } : {}),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401) memberLoadFailure(new CvRequestError("Log in to continue.", 401));
      throw new ProjectRequestError(result?.error ?? "Please try again.", response.status);
    }
    if (!Array.isArray(result?.reports)) throw new ProjectRequestError("Please try again.", 503);
    return result;
  };
}
