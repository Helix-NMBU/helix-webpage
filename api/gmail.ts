import { withPerformance } from "./_lib/performance.js";
import { createCalendarHandler } from "./_lib/calendar-handler.js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createGmailCallbackHandler } from "./_lib/gmail-callback-handler.js";
import { createGmailConnectHandler } from "./_lib/gmail-connect-handler.js";
import { createGmailDisconnectHandler } from "./_lib/gmail-disconnect-handler.js";
import { createGmailMessageActionHandler, createGmailMessageHandler, createGmailMessagesHandler } from "./_lib/gmail-messages-handler.js";
import { createGmailStatusHandler } from "./_lib/gmail-status-handler.js";
import { createEmailSignatureHandler } from "./_lib/email-signature-handler.js";

const handlers = {
  calendarConnect: createGmailConnectHandler(),
  calendar: createCalendarHandler(),
  callback: createGmailCallbackHandler(),
  connect: createGmailConnectHandler(),
  disconnect: createGmailDisconnectHandler(),
  status: createGmailStatusHandler(),
  messages: createGmailMessagesHandler(),
  message: createGmailMessageHandler(),
  messageAction: createGmailMessageActionHandler(),
  signature: createEmailSignatureHandler(),
};

async function handler(req: VercelRequest, res: VercelResponse) {
  const action = typeof req.query.action === "string" ? req.query.action : "";
  const selected = handlers[action as keyof typeof handlers];
  if (!selected) return res.status(404).json({ error: "Unknown Gmail action." });
  return selected(req, res);
}

export default withPerformance(req => req.query.action === "messages" ? "gmail_list"
  : req.query.action === "calendar" ? "calendar"
  : req.query.action === "status" ? "gmail_status" : "gmail", handler);
