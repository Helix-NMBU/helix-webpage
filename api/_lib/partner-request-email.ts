import { Resend } from "resend";
import { getApplicationOrigin, type PermanentEnvironment } from "../../src/libs/lib/app-hosts.js";
import type { RequestDetail } from "../../src/features/SponsorWorkspace/request-types.js";
import { REQUEST_TYPE_LABELS } from "../../src/features/SponsorWorkspace/requests.js";
import { mayEmail } from "./email-environment.js";

export const PARTNER_REQUEST_EMAIL = "post@helixnmbu.no";
const SEND_TIMEOUT_MS = 5_000;
type Message = { from: string; to: string; replyTo: string; subject: string; text: string };
export type PartnerRequestNotifier = (request: RequestDetail, event: "created" | "reply") => Promise<void>;

export function partnerRequestMessage(request: RequestDetail, event: "created" | "reply", fromEmail: string, environment: PermanentEnvironment = "production"): Message {
  const reply = event === "reply" ? request.replies.filter(item => item.actor === "sponsor").slice(-1)[0] : undefined;
  const author = reply?.authorEmail ?? request.authorEmail;
  return {
    from: `Helix NMBU Partner Portal <${fromEmail}>`, to: PARTNER_REQUEST_EMAIL, replyTo: author,
    subject: `[Partner request] ${event === "reply" ? "Reply: " : ""}${request.title} (${request.organizationName})`,
    text: [
      `${request.organizationName} ${event === "reply" ? "replied to a request" : "sent a request"} in the partner portal.`,
      `From: ${author}\nType: ${REQUEST_TYPE_LABELS[request.type]}\nTitle: ${request.title}`,
      reply?.body ?? request.body,
      `Request administrators can answer in the member platform:\n${getApplicationOrigin("member", environment)}/partner-requests`,
      "Replying to this email goes directly to the partner and is not saved in the portal.",
    ].join("\n\n"),
  };
}

/** The request is already saved. A delivery failure must never fail or repeat the partner's submission. */
export function createPartnerRequestNotifier(
  env: NodeJS.ProcessEnv = process.env,
  send = async (message: Message, key: string) => {
    const result = await new Resend(env.RESEND_API_KEY).emails.send(message, { idempotencyKey: key });
    if (result.error) throw new Error("Email provider failed");
  },
): PartnerRequestNotifier {
  return async (request, event) => {
    if (!mayEmail(env, PARTNER_REQUEST_EMAIL)) return;
    const environment = env.HELIX_ENVIRONMENT === "staging" ? "staging" : "production";
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        send(partnerRequestMessage(request, event, env.CONTACT_FROM_EMAIL || "no-reply@helixnmbu.no", environment), `partner-request/${request.id}/${request.revision}`),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Email provider timed out")), SEND_TIMEOUT_MS); }),
      ]);
    } catch {
      console.error("Partner request email was not confirmed", { requestId: request.id, event });
    } finally { clearTimeout(timer); }
  };
}
