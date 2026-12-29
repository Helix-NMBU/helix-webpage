import { CvRequestError } from "../MemberCV/repository";
import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { localMemberHasPartnerSpace } from "../MemberPlatform/member-access-api";
import type { AgreementChange } from "./AgreementChanges";
import type { AgreementPeriod } from "./agreement-stage";
import { localPipelineData, localWonDeals } from "./local-fixture";
import type { DealTask } from "./types";

export type AgreementContribution = { id: string; seasonId?: string; seasonCode: string; seasonName: string; kind: "cash" | "product" | "service"; description: string; amountOre: string | null; invoiceDate: string | null; fundingStatus?:string|null; fundingNeedsReview?:boolean; manualHandling?:boolean; manualFinanceReviewed?:boolean; manualReviewNote?:string|null; manualReviewToken?:string|null; retiredAt?:string|null };
type AgreementDeliverable = { id: string; title: string; description: string; dueDate: string | null; retiredAt?:string|null };
export type WonDeal = { opportunityKind?: "deal"|"grant"; id: string; title: string; organizationId?: string; organizationName: string; ownerMemberId?:string|null; sponsorLevel?:string|null; seasonId?:string|null; seasonCode?:string|null; startsOn: string | null; endsOn: string | null; contactName: string; contactEmail: string; agreementLink: string; contributions: AgreementContribution[]; deliverables: AgreementDeliverable[]; tasks: DealTask[]; revision?:number; cancelledAt?:string|null; changes?:AgreementChange[]; financeReviews?:{contributionId:string;status:string}[] };
export type SharedAgreements = { deals: WonDeal[]; canManage?:boolean; canViewFinance?:boolean; seasons?:{id:string;code:string;status:string}[] };
export type NamedAgreementPeriod = AgreementPeriod & { organizationName: string };

async function request<T>(view: string, owner: { current: string | null }): Promise<T> {
  const token = await memberSessionToken(owner);
  const response = await fetch(`/api/partner-deals?view=${view}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
  const body = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new CvRequestError(body.error || "Could not load agreements.", response.status);
  return body;
}
function localAgreements() {
  if (!localMemberHasPartnerSpace("partner-agreements")) throw new Error("You do not have access to partner agreements.");
  return localWonDeals();
}

/** Signed agreements with their contributions and work, for members with agreement access. */
export async function loadAgreements(owner: { current: string | null }): Promise<SharedAgreements> {
  return isLocalMemberMode() ? localAgreements() : request("shared", owner);
}

/** Companies a manager can move an agreement to. */
export async function loadAgreementCompanies(): Promise<{ id: string; name: string }[]> {
  const { organizations } = isLocalMemberMode() ? localPipelineData()
    : await request<{ organizations: { id: string; name: string }[] }>("pipeline", { current: null });
  return organizations.map(({ id, name }) => ({ id, name }));
}

/** Only partners and dates, so Home can say what to renew without loading the agreements themselves. */
export async function loadAgreementPeriods(): Promise<{ agreements: NamedAgreementPeriod[] }> {
  if (!isLocalMemberMode()) return request("agreementPeriods", { current: null });
  return { agreements: localAgreements().deals.map(({ id, organizationId, organizationName, opportunityKind, startsOn, endsOn, cancelledAt }) =>
    ({ id, organizationId, organizationName, opportunityKind, startsOn, endsOn, cancelledAt })) };
}
