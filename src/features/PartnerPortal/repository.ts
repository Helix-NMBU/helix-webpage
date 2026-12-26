import { PartnerRequestError, partnerSessionToken } from "./session";
import type { PartnerDirectory, PartnerDownload, PartnerSession } from "./types";
import type { SponsorProfileResponse } from "../SponsorWorkspace/directory-types";
import type { RequestDetail, RequestList } from "../SponsorWorkspace/request-types";

// Read the subject only to notice an account change. The API verifies every token.
function tokenSubject(jwt: string): string | null {
  try {
    const segment = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { sub } = JSON.parse(atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, "="))) as { sub?: unknown };
    return typeof sub === "string" ? sub : null;
  } catch { return null; }
}

export function createPartnerRepository(token = partnerSessionToken, fetchImpl: typeof fetch = fetch) {
  // The account whose session the portal last loaded.
  let sessionSubject: string | null = null;
  async function callApi<T>(query: Record<string, string>, init: RequestInit = {}): Promise<T> {
    const jwt = await token();
    const subject = tokenSubject(jwt);
    const startsSession = query.action === "session";
    if (!startsSession && sessionSubject && subject && subject !== sessionSubject) {
      throw new PartnerRequestError("Another account signed in. Open the partner portal again.", 401);
    }
    let response: Response;
    try {
      response = await fetchImpl(`/api/partner?${new URLSearchParams(query)}`, {
        ...init, method: init.method ?? "GET", credentials: "include", cache: "no-store",
        headers: { Authorization: `Bearer ${jwt}`, ...init.headers },
      });
    } catch { throw new PartnerRequestError("Could not reach the partner portal. Try again.", 0); }
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new PartnerRequestError(
      typeof body?.error === "string" ? body.error : "Could not load the partner portal. Try again.", response.status,
    );
    if (!body || typeof body !== "object") throw new PartnerRequestError("The partner portal returned an invalid response. Try again.", 503);
    if (startsSession) sessionSubject = subject;
    return body as T;
  }
  return {
    session: () => callApi<PartnerSession>({ action: "session" }),
    directory: (organizationId: string) => callApi<PartnerDirectory>({ action: "directory", organizationId }),
    profile: (organizationId: string, memberId: string) => callApi<SponsorProfileResponse>({ action: "profile", organizationId, memberId }),
    view: (organizationId: string, memberId: string) => callApi<PartnerDownload>({ action: "view", organizationId, memberId }),
    download: (organizationId: string, memberId: string) => callApi<PartnerDownload>({ action: "download", organizationId, memberId }),
    requests: (organizationId: string) => callApi<RequestList>({ action: "requests", organizationId }),
    request: (organizationId: string, id: string) => callApi<{ request: RequestDetail }>({ action: "request", organizationId, id }),
    createRequest: (organizationId: string, draft: unknown) => callApi<{ request: RequestDetail }>({ action: "requests" }, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, ...draft as object }),
    }),
    mutateRequest: (organizationId: string, input: unknown) => callApi<{ request: RequestDetail }>({ action: "request" }, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, ...input as object }),
    }),
  };
}

export const partnerRepository = createPartnerRepository();
