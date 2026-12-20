import { useEffect, useRef, useState } from "react";
import { calendarRequest } from "./calendar-api";
import { memberGmailRequest } from "./gmail-api";
import { setCachedGmailConnection } from "./gmail-session-cache";

export function useGmailConnection(accountEmail: string, initialConnection: boolean | null = null) {
  const [gmailStatus, setGmailStatus] = useState<"checking" | "connected" | "disconnected" | "unavailable">(
    initialConnection === null ? "checking" : initialConnection ? "connected" : "disconnected",
  );
  const boundUserId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await memberGmailRequest("/api/gmail-status", boundUserId);
        const body = await response.json().catch(() => null) as { connected?: unknown } | null;
        if (!active) return;
        if (response.ok && typeof body?.connected === "boolean") {
          setCachedGmailConnection(accountEmail, body.connected);
          setGmailStatus(body.connected ? "connected" : "disconnected");
        } else {
          setGmailStatus("unavailable");
        }
      } catch {
        if (active) setGmailStatus("unavailable");
      }
    })();
    return () => { active = false; };
  }, [accountEmail]);

  return { gmailStatus, setGmailStatus, boundUserId };
}

export const connectionLabels = {
  checking: "Checking connection…",
  connected: "Connected",
  disconnected: "Not connected",
  unavailable: "Connection unavailable",
};

export const connectionApps = [
  { id: "gmail", name: "Gmail", description: "Use Inbox to read, find and send email." },
  { id: "google-drive", name: "Google Drive", description: "Find and open files and folders in Google Drive." },
  { id: "google-chat", name: "Google Chat", description: "Follow conversations in your Google Chat spaces." },
  { id: "google-calendar", name: "Google Calendar", description: "View your schedule and upcoming meetings." },
] as const;

export function useCalendarConnection() {
  const owner = useRef<string | null>(null);
  const [calendarStatus, setCalendarStatus] = useState<keyof typeof connectionLabels>("checking");
  useEffect(() => {
    let active = true;
    void calendarRequest(owner, "status=1").then(result => {
      if (active) setCalendarStatus(result.connected ? "connected" : "disconnected");
    }).catch(() => { if (active) setCalendarStatus("unavailable"); });
    return () => { active = false; };
  }, []);
  return { calendar: calendarStatus === "connected", calendarStatus, setCalendarStatus, owner };
}
