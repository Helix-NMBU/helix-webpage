import { useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { MemberRouteSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberAccount } from "../MemberPlatform/MemberAccountContext";
import { useMemberFeatureAccess } from "../MemberPlatform/MemberFeatureAccess";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import RequestsPanel from "../SponsorWorkspace/RequestsPanel";
import type { SponsorContext } from "../SponsorWorkspace/types";
import { partnerRequestsTransport } from "./api";

export default function PartnerRequestsPage() {
  const [params, setParams] = useSearchParams();
  const { authUserId, status, member, reload } = useMemberFeatureAccess();
  const { t } = useMemberLanguage();
  const email = useMemberAccount()?.email ?? member?.email ?? "";
  const allowed = member?.sponsorPages.requests === true;
  const [opened, setOpened] = useState(false);
  useEffect(() => { if (status !== "unavailable") setOpened(allowed); }, [status, allowed]);
  const request = useMemo(() => partnerRequestsTransport(authUserId, reload), [authUserId, reload]);
  const context = useMemo<SponsorContext>(() => ({
    authUserId: authUserId ?? "", email, role: "admin",
    contactId: null, organizationId: null, organizationName: null, portal: false, directory: false,
  }), [authUserId, email]);

  if (status === "loading") return <MemberRouteSkeleton />;
  if (status === "ready" && !allowed) return <Navigate to="/" replace />;
  // Hide the conversation during a failed access refresh without discarding an unsent reply.
  return <>
    {!allowed && <Button className="self-start" variant="outline" onClick={reload}>{t("Try again")}</Button>}
    {(allowed || opened) && <div hidden={!allowed}><RequestsPanel context={context} request={request} heading="Partner requests" requestedId={params.get("request")} onSelect={id => setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set("request", id);
      return next;
    })} /></div>}
  </>;
}
