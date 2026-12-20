import { useEffect, useLayoutEffect } from "react";
import { BrowserRouter, useLocation } from "react-router-dom";
import { DeferredPage } from "@libs/components/DeferredPage";
import { Skeleton } from "@libs/components/ui/skeleton";
import { getApplicationUrl, resolveAppHost } from "@libs/lib/app-hosts";
import { claimNeonAuthSession, NEON_AUTH_SESSION_VERIFIER_PARAM, preloadMemberLanding } from "./features/MemberCV/session";
import { WorkspaceShellSkeleton } from "./features/MemberPlatform/LoadingSkeletons";
import { isPhoneDevice, MIN_MEMBER_VIEWPORT_WIDTH } from "./features/MemberPlatform/MemberViewportGate";
import { isMemberPlatform } from "./features/MemberPlatform/routes";
import { reportMemberRender, trackMemberPath } from "./features/MemberPlatform/performance";

function memberEntrySettled(outcome: "rendered" | "failed") {
  if (outcome === "failed") return reportMemberRender(window.location.pathname, outcome);
}

function loadMemberPlatform() {
  const page = import("./features/MemberPlatform/MemberPlatform");
  const { pathname, search } = window.location;
  const params = new URLSearchParams(search);
  // Login and OAuth callbacks own their session exchange. Ordinary member
  // routes can start verifying the account while the platform code downloads.
  if (document.visibilityState === "visible" && window.innerWidth >= MIN_MEMBER_VIEWPORT_WIDTH && !isPhoneDevice()
    && !/^\/login\/*$/i.test(pathname) && !params.has("error") && !params.has(NEON_AUTH_SESSION_VERIFIER_PARAM)) {
    preloadMemberLanding();
  }
  return page;
}

const loadPartnerPortal = () => import("./features/PartnerPortal/PartnerPortal");
const loadPublicApp = () => import("./features/PublicApp/PublicApp");

const partnerEntryPaths = new Set(["/sponsor", "/sponsorportal", "/sponsorportal-login"]);

function PageSkeleton() {
  return (
    <main role="status" aria-label="Loading page" className="mx-auto max-w-5xl space-y-6 px-6 py-16">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-48 w-full" />
    </main>
  );
}

function PartnerEntry() {
  const source = window.location.origin;
  const permanent = resolveAppHost(window.location.hostname).environment === "production";
  const destination = permanent ? getApplicationUrl("partner", source, "/login") : null;
  useEffect(() => { if (destination) window.location.replace(destination); }, [destination]);
  return destination ? null : <DeferredPage renderToaster load={loadPartnerPortal} fallback={<PageSkeleton />} />;
}

function AppContent() {
  const { pathname } = useLocation();
  useLayoutEffect(() => trackMemberPath(pathname), [pathname]);
  useEffect(() => { void claimNeonAuthSession(); }, []);
  const host = resolveAppHost(window.location.hostname);

  if (host.application === "partner") {
    return <DeferredPage renderToaster key="partner" load={loadPartnerPortal} fallback={<PageSkeleton />} />;
  }
  if (partnerEntryPaths.has(pathname)) return <PartnerEntry />;
  if (isMemberPlatform()) {
    return <DeferredPage renderToaster key="member" load={loadMemberPlatform} onSettled={memberEntrySettled} fallback={<WorkspaceShellSkeleton />} />;
  }
  return <DeferredPage renderToaster key="public" load={loadPublicApp} fallback={<PageSkeleton />} />;
}

export default function App() {
  return <BrowserRouter><AppContent /></BrowserRouter>;
}
