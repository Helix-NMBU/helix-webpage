import { memberLoadFailure, memberSessionToken } from "../MemberCV/session";
import { CvRequestError } from "../MemberCV/repository";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { ProjectRequestError } from "../ProjectManagement/repository";
import type { TestChange, TestView } from "./testing/model";
import type { StockChange, StockView } from "./stock/model";
import type { SupplyChange, SupplyView } from "./supply/model";
import type { BomChange, BomWorkspace } from "./types";
import type { BomProjectIndex, BomProjectScope, ProjectLinkChange } from "./project-links";

export function bomRequest() {
  const session = { current: null as string | null };
  return async function request(view: string, change?: unknown) {
    let token: string;
    try { token = await memberSessionToken(session); }
    catch (error) {
      if (error instanceof CvRequestError) throw new ProjectRequestError(error.message, error.status === 403 ? 401 : error.status);
      throw error;
    }
    const response = await fetch("/api/projects?view=" + view, {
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
    return data;
  };
}

export function bomRepository() {
  const send = bomRequest();
  return async function request(change?: BomChange): Promise<BomWorkspace> {
    if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
      return (await import("./local-repository")).localBomRequest(change);
    }
    const data = await send("bom", change);
    if (!data || ![data.builds, data.placements, data.revisions, data.subsystems, data.members, data.editableSubsystemIds].every(Array.isArray)) {
      throw new ProjectRequestError("Please try again.", 503);
    }
    return data;
  };
}

export function stockRepository() {
  const send = bomRequest();
  return async function request(buildId: string, change?: StockChange): Promise<StockView> {
    if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
      return (await import("./stock/local")).localStockRequest(buildId, change);
    }
    const data = await send("bom-stock&buildId=" + encodeURIComponent(buildId), change);
    if (data?.buildId !== buildId || !Array.isArray(data?.editableIds) || !Array.isArray(data?.movements) || !Array.isArray(data?.pending)) {
      throw new ProjectRequestError("Please try again.", 503);
    }
    return data;
  };
}

export function testingRepository() {
  const send = bomRequest();
  return async function request(buildId: string, change?: TestChange): Promise<TestView> {
    if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
      return (await import("./testing/local")).localTestingRequest(buildId, change);
    }
    const data = await send("bom-testing&buildId=" + encodeURIComponent(buildId), change);
    if (data?.buildId !== buildId || ![data.runs, data.issues, data.components, data.tasks, data.eventIds].every(Array.isArray)) {
      throw new ProjectRequestError("Please try again.", 503);
    }
    return data;
  };
}

export function bomProjectRepository() {
  const send = bomRequest();
  return {
    async project(projectId: string, change?: ProjectLinkChange): Promise<BomProjectScope> {
      if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
        return (await import("./local-projects")).localBomProjectRequest(projectId, change);
      }
      const data = await send("bom-projects&projectId=" + encodeURIComponent(projectId), change);
      if (data?.projectId !== projectId || !Array.isArray(data?.tasks) || !Array.isArray(data?.placementIds) || !Array.isArray(data?.bom?.placements)) {
        throw new ProjectRequestError("Please try again.", 503);
      }
      return data;
    },
    async supply(projectId: string, placementId: string, change?: SupplyChange): Promise<SupplyView> {
      if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
        return (await import("./supply/local")).localSupplyRequest(projectId, placementId, change);
      }
      const data = await send("bom-supply&" + new URLSearchParams({ projectId, placementId }), change);
      if (typeof data?.revisionId !== "string" || typeof data.label !== "string" || typeof data.unit !== "string" ||
          ![data.required, data.committed, data.received, data.outstanding].every(Number.isSafeInteger)) {
        throw new ProjectRequestError("Please try again.", 503);
      }
      return data;
    },
    async index(): Promise<BomProjectIndex> {
      if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode()) {
        return (await import("./local-projects")).localBomProjectIndex();
      }
      const data = await send("bom-projects");
      if (!Array.isArray(data?.projects)) throw new ProjectRequestError("Please try again.", 503);
      return data;
    },
  };
}
