import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import type { RequestsPanelProps } from "../SponsorWorkspace/RequestsPanel";
import { SponsorRequestError } from "../SponsorWorkspace/session";

/** The API checks the current administrator grant on every call. */
export function partnerRequestsTransport(userId: string | null, onDenied: () => void): RequestsPanelProps["request"] {
  return async <T,>(action: string, options: RequestInit & { query?: Record<string, string> } = {}) => {
    if (import.meta.env.DEV && isLocalMemberMode()) {
      if (action === "partner-access") return (await import("../PartnerAccess/local-fixture")).localPartnerAccess(options) as T;
      return (await import("./local-fixture")).localPartnerRequest(action, options) as T;
    }
    const { query = {}, ...init } = options;
    const token = await memberSessionToken({ current: userId });
    let response: Response;
    try {
      response = await fetch(`/api/sponsor?${new URLSearchParams({ ...query, action })}`, {
        ...init, credentials: "include", cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
    } catch { throw new SponsorRequestError("Could not reach the server. Try again.", 503); }
    const result = await response.json().catch(() => null) as { error?: string } | null;
    if (response.status === 403) onDenied();
    if (!response.ok) throw new SponsorRequestError(result?.error ?? "Could not complete this request.", response.status);
    if (!result) throw new SponsorRequestError("The server response was incomplete. Try again.", 503);
    return result as T;
  };
}
