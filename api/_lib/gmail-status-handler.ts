import type { VercelRequest, VercelResponse } from "@vercel/node";
import { bearer, MemberCvError, neonCvServices, type WorkspaceIdentity } from "./member-cv-service.js";
import { createGmailConnectionStore, type GmailConnectionStore } from "./gmail-connection.js";
import { requireFeatureEnabled } from "./feature-toggles.js";

export function createGmailStatusHandler(
  getStore: () => GmailConnectionStore = () => createGmailConnectionStore(),
  authenticate: (token: string) => Promise<WorkspaceIdentity> = (token) => neonCvServices().authenticate(token),
) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
    try {
      const identity = await authenticate(bearer(req.headers.authorization));
      await requireFeatureEnabled("inbox");
      const connection = await getStore().read(identity.userId);
      if (!connection) return res.status(200).json({ connected: false });
      return res.status(200).json({ connected: true, email: connection.email, connectedAt: connection.connectedAt });
    } catch (error) {
      if (error instanceof MemberCvError) return res.status(error.status).json({ error: error.message });
      return res.status(503).json({ error: "Could not load Gmail connection status." });
    }
  };
}
