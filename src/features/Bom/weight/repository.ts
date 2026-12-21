import { isLocalMemberMode } from "../../MemberPlatform/local-mode";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { bomRequest } from "../repository";
import type { WeightChange, Weights } from "./model";

export function weightRepository() {
  const send = bomRequest();
  return async function request(buildId: string, change?: WeightChange): Promise<Weights> {
    if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
      return (await import("./local")).localWeights(buildId, change);
    }
    const data = await send("bom-weight&buildId=" + encodeURIComponent(buildId), change);
    if (!data || !Array.isArray(data.records) || data.buildId !== buildId) {
      throw new ProjectRequestError("Please try again.", 503);
    }
    return data;
  };
}
