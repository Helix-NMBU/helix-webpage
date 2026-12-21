import { memberLoadFailure, memberSessionToken } from "../../MemberCV/session";
import { CvRequestError } from "../../MemberCV/repository";
import { isLocalMemberMode } from "../../MemberPlatform/local-mode";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import type { WeightChange, Weights } from "./model";

export function weightRepository() {
  const session = { current: null as string | null };
  return async function request(buildId: string, change?: WeightChange): Promise<Weights> {
    if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
      return (await import("./local")).localWeights(buildId, change);
    }
    let token: string;
    try { token = await memberSessionToken(session); }
    catch (error) {
      if (error instanceof CvRequestError) throw new ProjectRequestError(error.message, error.status === 403 ? 401 : error.status);
      throw error;
    }
    const response = await fetch("/api/projects?view=bom-weight&buildId=" + encodeURIComponent(buildId), {
      method: change ? "POST" : "GET", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...(change ? { "Content-Type": "application/json" } : {}) },
      ...(change ? { body: JSON.stringify(change) } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = typeof data?.error === "string" ? data.error : "Please try again.";
      if (response.status === 401) memberLoadFailure(new CvRequestError(message, 401));
      throw new ProjectRequestError(message, response.status);
    }
    if (!data || !Array.isArray(data.records) || data.buildId !== buildId) {
      throw new ProjectRequestError("Please try again.", 503);
    }
    return data;
  };
}
