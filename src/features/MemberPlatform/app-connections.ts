import { useEffect, useRef, useState } from "react";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { calendarRequest } from "./calendar-api";
import { memberGmailRequest } from "./gmail-api";
import { getCachedGmailConnection, setCachedGmailConnection } from "./gmail-session-cache";

function useGmailConnection(accountEmail: string, enabled: boolean, allowCached: boolean) {
  const [gmailStatus, setGmailStatus] = useState<keyof typeof connectionLabels>(() => {
    const cached = enabled && allowCached ? getCachedGmailConnection(accountEmail) : null;
    return cached === null ? "checking" : cached ? "connected" : "disconnected";
  });
  const boundUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setGmailStatus("checking");
      return;
    }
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
  }, [accountEmail, enabled]);

  return { gmailStatus, setGmailStatus, boundUserId };
}

export const connectionLabels = {
  checking: "Checking connection…",
  connected: "Connected",
  disconnected: "Not connected",
  unavailable: "Connection unavailable",
};

const connectionApps = [
  { id: "gmail", feature: "inbox", name: "Gmail", description: "Use Inbox to read, find and send email." },
  { id: "google-drive", name: "Google Drive", description: "Find and open files and folders in Google Drive." },
  { id: "google-chat", name: "Google Chat", description: "Follow conversations in your Google Chat spaces." },
  { id: "google-calendar", feature: "calendar", name: "Google Calendar", description: "View your schedule and upcoming meetings." },
] as const;

function useCalendarConnection(enabled: boolean) {
  const owner = useRef<string | null>(null);
  const [calendarStatus, setCalendarStatus] = useState<keyof typeof connectionLabels>("checking");
  useEffect(() => {
    if (!enabled) {
      setCalendarStatus("checking");
      return;
    }
    let active = true;
    void calendarRequest(owner, "status=1").then(result => {
      if (active) setCalendarStatus(result.connected ? "connected" : "disconnected");
    }).catch(() => { if (active) setCalendarStatus("unavailable"); });
    return () => { active = false; };
  }, [enabled]);
  return { calendarStatus, setCalendarStatus, owner };
}

export function useAppConnections(accountEmail: string, page: "home" | "settings") {
  const { member } = useMemberFeatureAccess();
  const toggles = member?.featureToggles;
  // Home reuses connection status from member access. Settings and older responses read it live.
  const flags = page === "home" ? member?.appConnections : undefined;
  const matchingFlags = member?.email === accountEmail ? flags : undefined;
  useEffect(() => {
    if (toggles?.inbox && accountEmail && typeof matchingFlags?.gmail === "boolean") {
      setCachedGmailConnection(accountEmail, matchingFlags.gmail);
    }
  }, [accountEmail, toggles?.inbox, matchingFlags]);
  const { gmailStatus, setGmailStatus, boundUserId } = useGmailConnection(accountEmail, !flags && !!toggles?.inbox, page === "settings");
  const { calendarStatus, setCalendarStatus, owner } = useCalendarConnection(!flags && !!toggles?.calendar);
  const statuses = flags ? {
    inbox: matchingFlags?.gmail === true ? "connected" : "disconnected",
    calendar: matchingFlags?.calendar === true ? "connected" : "disconnected",
  } as const : { inbox: gmailStatus, calendar: calendarStatus };
  const apps = connectionApps
    .filter(app => !("feature" in app) || toggles?.[app.feature])
    .map(app => {
      const status = "feature" in app ? statuses[app.feature] : null;
      return { ...app, status, connected: status === "connected" };
    });
  return { apps, setGmailStatus, boundUserId, setCalendarStatus, owner };
}
