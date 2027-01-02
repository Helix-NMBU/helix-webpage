import { isLocalPlatformTester } from "./local-platform-profile";
import { isProjectMemberPreview } from "./local-member-profile-selection";
import { Activity, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { MemberRouteSkeleton, RecruitmentPageSkeleton, TeamPageSkeleton } from "./LoadingSkeletons";
import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode, localMemberAccount, localMemberSignedIn } from "./local-mode";
import { useNotify } from "./MemberNotifications";
import { memberFetch } from "./performance";
import { MEMBER_ACCESS_CHANGED, localFeatureToggles, localMemberHasPartnerSpace, saveFeatureToggle } from "./member-access-api";
import { resolveFeatureToggles, type FeatureToggleKey, type FeatureToggles } from "./feature-toggles";
import { clearGmailSessionCache } from "./gmail-session-cache";
import type { SponsorPageAccess } from "../Workspace/access";

export type PlatformRoleKey = "project_manager" | "department_lead" | "team_member" | "platform_administrator" | "financials";
export type PlatformRole = { key: PlatformRoleKey; label: string };
export type MemberFeatureState = {
  memberId: string;
  email: string;
  name: string;
  departmentId: string | null;
  roles: PlatformRole[];
  features: string[];
  appConnections?: { gmail: boolean; calendar: boolean };
  featureToggles: FeatureToggles;
  modelProviders?: {
    chatgpt?: { connected: boolean; availableModels: { id: string; name: string }[]; monthlyUsagePercent?: number };
  };
  sponsorPages: SponsorPageAccess;
};

type FeatureStatus = "loading" | "ready" | "unavailable";
type FeatureContextValue = {
  authUserId: string | null;
  status: FeatureStatus;
  member: MemberFeatureState | null;
  canAccess: (feature: string) => boolean;
  setFeatureToggle: (key: FeatureToggleKey, enabled: boolean) => Promise<void>;
  reload: () => void;
};
const FeatureContext = createContext<FeatureContextValue>({
  authUserId: null, status: "loading", member: null, canAccess: () => false, reload: () => undefined,
  setFeatureToggle: async () => { throw new Error("Member access is unavailable."); },
});

const LOCAL_MEMBER: Omit<MemberFeatureState, "sponsorPages" | "featureToggles"> = {
  memberId: "local-member",
  email: localMemberAccount.email,
  name: localMemberAccount.name,
  departmentId: "mechanical-production",
  roles: [
    { key: "team_member", label: "Team Member" },
    { key: "platform_administrator", label: "Platform administrator" },
  ],
  features: [
    "team.business-marketing", "team.mechanical-production", "team.electrical",
    "team.software-autonomous", "team.logistics", "recruitment.manage", "member_access.manage",
  ],
};

async function readMemberAccess(userId: string | null): Promise<MemberFeatureState> {
  if (isLocalMemberMode() && localMemberSignedIn()) {
    return {
      ...LOCAL_MEMBER,
      featureToggles: localFeatureToggles(),
      ...(isProjectMemberPreview(true) ? {
        roles: [{ key: "team_member" as const, label: "Team Member" }],
        features: ["team.mechanical-production"],
      } : {}),
      ...(isLocalPlatformTester() ? { roles: [
        ...LOCAL_MEMBER.roles,
        {key: "project_manager" as const, label: "Project Manager"},
        {key: "department_lead" as const, label: "Department Lead"},
        {key: "financials" as const, label: "Head of Finance"},
      ] } : {}),
      sponsorPages: {
        directory: localMemberHasPartnerSpace("pipeline"),
        pipeline: localMemberHasPartnerSpace("pipeline"),
        agreements: localMemberHasPartnerSpace("partner-agreements"),
        financeReviews: isLocalPlatformTester(),
        requests: isLocalPlatformTester(),
      },
    };
  }

  const token = await memberSessionToken({ current: userId });
  const response = await memberFetch("access", "/api/member-access?action=self", {
    cache: "no-store",
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json().catch(() => null) as (MemberFeatureState & { error?: unknown }) | null;
  if (!response.ok) throw new Error(typeof body?.error === "string" ? body.error : "Could not load your feature access.");
  if (!body || !Array.isArray(body.roles) || !Array.isArray(body.features)) throw new Error("The access response was incomplete.");
  return {
    ...body,
    featureToggles: resolveFeatureToggles(body.featureToggles),
    sponsorPages: {
      directory: body.sponsorPages?.directory === true,
      pipeline: body.sponsorPages?.pipeline === true,
      agreements: body.sponsorPages?.agreements === true,
      financeReviews: body.sponsorPages?.financeReviews === true,
      requests: body.sponsorPages?.requests === true,
    },
  };
}

export function MemberFeatureAccessProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [result, setResult] = useState<{ userId: string | null; member: MemberFeatureState | null } | null>(null);
  const notify = useNotify();
  const request = useRef<{ userId: string | null; pending: Promise<MemberFeatureState> } | null>(null);
  const refreshRef = useRef<() => void>(() => undefined);
  const reload = useCallback(() => refreshRef.current(), []);

  useEffect(() => {
    let active = true;
    let refreshing = false;
    let changedDuringRefresh = false;
    setResult(previous => previous?.userId === userId ? previous : null);

    const refresh = () => {
      if (refreshing) return;
      refreshing = true;
      if (!request.current || request.current.userId !== userId) {
        request.current = { userId, pending: readMemberAccess(userId) };
      }
      const current = request.current;
      void current.pending.then(member => {
        if (active && !changedDuringRefresh) setResult({ userId, member });
      }).catch(() => {
        if (!active || changedDuringRefresh) return;
        setResult({ userId, member: null });
        notify("Could not load platform access", "Please try again.", {
          id: "member-feature-access", variant: "error", href: null,
          action: { label: "Try again", onClick: reload },
        });
      }).finally(() => {
        if (request.current === current) request.current = null;
        refreshing = false;
        if (active && changedDuringRefresh) {
          changedDuringRefresh = false;
          refresh();
        }
      });
    };

    const onAccessChange = () => {
      // A save may finish after the current request read the old grants.
      if (refreshing) changedDuringRefresh = true;
      else refresh();
    };
    refreshRef.current = onAccessChange;
    window.addEventListener("focus", refresh);
    window.addEventListener(MEMBER_ACCESS_CHANGED, onAccessChange);
    refresh();
    return () => {
      active = false;
      refreshRef.current = () => undefined;
      window.removeEventListener("focus", refresh);
      window.removeEventListener(MEMBER_ACCESS_CHANGED, onAccessChange);
    };
  }, [notify, reload, userId]);

  const current = result?.userId === userId ? result : null;
  const member = current?.member ?? null;
  const status: FeatureStatus = current ? (member ? "ready" : "unavailable") : "loading";
  const canAccess = useCallback((feature: string) => member?.features.includes(feature) ?? false, [member?.features]);
  const setFeatureToggle = useCallback(async (key: FeatureToggleKey, enabled: boolean) => {
    await saveFeatureToggle({ current: userId }, key, enabled);
    setResult(previous => {
      if (previous?.userId !== userId || !previous.member) return previous;
      const featureToggles = { ...previous.member.featureToggles, [key]: enabled };
      return { userId, member: { ...previous.member, featureToggles } };
    });
    // A focus refresh started before the save must not restore an old value.
    if (request.current?.userId === userId) reload();
  }, [reload, userId]);
  useEffect(() => {
    if (member?.featureToggles.inbox === false) clearGmailSessionCache(member.email);
  }, [member?.email, member?.featureToggles.inbox]);
  const value = useMemo(() => ({ authUserId: userId, status, member, canAccess, reload, setFeatureToggle }), [userId, status, member, canAccess, reload, setFeatureToggle]);
  return <FeatureContext.Provider value={value}>{children}</FeatureContext.Provider>;
}

export function useMemberFeatureAccess() { return useContext(FeatureContext); }

/** Decides what to show. The server checks the role again on every request. */
export const isPlatformAdministrator = (member: Pick<MemberFeatureState, "roles"> | null) =>
  !!member?.roles.some(role => role.key === "platform_administrator");

export function RequireEnabledFeature({ feature, children, inline = false }: {
  feature: FeatureToggleKey; children: ReactNode; inline?: boolean;
}) {
  const { member, status, reload } = useMemberFeatureAccess();
  const enabled = member?.featureToggles[feature];
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (status !== "unavailable") setOpened(!!enabled);
  }, [status, enabled]);

  if (status === "loading") return inline ? null : <MemberRouteSkeleton />;
  if (status === "ready" && !enabled) return inline ? null : <Navigate to="/" replace />;
  // Suspend an open editor during a failed access refresh without discarding its draft.
  return <>
    {!enabled && !inline && <Button className="self-start" variant="outline" onClick={reload}>Try again</Button>}
    {(enabled || opened) && <Activity mode={enabled ? "visible" : "hidden"}>{children}</Activity>}
  </>;
}

export function RequireMemberFeature({ feature, children }: { feature: string; children: ReactNode }) {
  const access = useMemberFeatureAccess();
  const notify = useNotify();
  useEffect(() => {
    if (access.status === "ready" && !access.canAccess(feature)) {
      notify("Feature access required", "Your account does not have access to this area.", { id: `feature-denied:${feature}`, variant: "error", href: null });
    }
  }, [access.status, access.canAccess, feature, notify]);
  if (access.status === "loading") return feature === "recruitment.manage" ? <RecruitmentPageSkeleton label="Loading feature access" /> : <TeamPageSkeleton />;
  if (access.status === "unavailable") return <Button className="self-start" variant="outline" onClick={access.reload}>Try again</Button>;
  if (!access.canAccess(feature)) return <Navigate to="/" replace />;
  return children;
}
