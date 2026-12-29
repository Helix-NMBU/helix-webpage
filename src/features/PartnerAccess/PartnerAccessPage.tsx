import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { MemberRouteSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberFeatureAccess } from "../MemberPlatform/MemberFeatureAccess";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { partnerRequestsTransport } from "../PartnerRequests/api";
import { PartnerAccessPanel } from "./PartnerAccessPanel";

/** Uses the same administrator grant as Partner requests. */
export default function PartnerAccessPage() {
  const { authUserId, status, member, reload } = useMemberFeatureAccess();
  const { t } = useMemberLanguage();
  const allowed = member?.sponsorPages.requests === true;
  const [opened, setOpened] = useState(false);
  useEffect(() => { if (status !== "unavailable") setOpened(allowed); }, [status, allowed]);
  const request = useMemo(() => partnerRequestsTransport(authUserId, reload), [authUserId, reload]);

  if (status === "loading") return <MemberRouteSkeleton />;
  if (status === "ready" && !allowed) return <Navigate to="/" replace />;
  // Hide the records during a failed access refresh without discarding an unsaved form.
  return <>
    {!allowed && <Button className="self-start" variant="outline" onClick={reload}>{t("Try again")}</Button>}
    {(allowed || opened) && <div hidden={!allowed}><PartnerAccessPanel key={authUserId} request={request} /></div>}
  </>;
}
