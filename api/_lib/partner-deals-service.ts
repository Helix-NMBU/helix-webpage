import type { CompanyNote, DealComment, DealFollowUp } from "../../src/features/PartnerDeals/types.js";
import { companyDomain, validPhone } from "../../src/features/PartnerDeals/directory-fields.js";
import { loadDealBudgetLinks, saveDealBudgetLinks } from "./partner-budget-links.js";
import type { DealBudgetLinks } from "../../src/features/PartnerDeals/deal-budget-links-types.js";
import type { InvoiceProgress, InvoiceProgressInput } from "../../src/features/PartnerDeals/invoice-progress-types.js";
import { parseInvoiceProgress } from "./partner-invoice-validation.js";
import { loadFundingApplicationCard, mutateFundingApplication } from "./finance-funding-applications.js";
import { FinanceError } from "./finance-error.js";
import type { FundingApplicationCard, FundingApplicationMutationResult } from "../../src/features/Finance/funding-application-types.js";
import pg from "pg";
import { MemberCvError } from "./member-cv-error.js";
import { neonCvServices, type CvDatabase, type WorkspaceIdentity } from "./member-cv-service.js";
import { withVerifyFullSsl } from "./pg-ssl.js";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type DealView = "pipeline" | "shared";
export class DuplicateFundingError extends MemberCvError { readonly code = "funding_possible_duplicate"; }
export class FundingMismatchError extends MemberCvError { readonly code = "funding_mismatch"; }
export class FundingReviewNoMatchesError extends MemberCvError { readonly code = "funding_no_matches"; }
export type DealWorkspace = { canManage: boolean; canReviewFunding: boolean; canViewFinance: boolean; deals: unknown[]; contacts?: {id:string; organizationId:string; name:string; email:string; revision:number; phone?:string; jobTitle?:string}[]; organizations: unknown[]; seasons: unknown[] };
export type FundingCandidate = { id: string; revision: number; reference: string; status: string; amountOre: string; expectedDate: string | null };
export type FundingCandidates = { contributionId: string; amountOre: string; linkedFundingId: string | null; candidates: FundingCandidate[] };
export type AgreementPeriodRow = { id: string; organizationId: string; organizationName: string; opportunityKind: "deal" | "grant"; startsOn: string | null; endsOn: string | null };
export interface DealServices {
  agreementPeriods(token: string): Promise<{ agreements: AgreementPeriodRow[] }>;
  myFollowUps(token: string): Promise<DealFollowUp[]>;
  comments(token:string, dealId:unknown): Promise<DealComment[]>;
  changeComment(token:string, body:Record<string,unknown>): Promise<{id:string}>;
  companyNotes(token:string, organizationId:unknown): Promise<CompanyNote[]>;
  changeCompanyNote(token:string, body:Record<string,unknown>): Promise<{id:string}>;
  budgetLinks(token:string,dealId:unknown):Promise<DealBudgetLinks>;
  saveBudgetLinks(token:string,body:Record<string,unknown>):Promise<{ok:true;dealRevision:number;applicationRevision:number}>;
  invoiceProgress(token: string, taskId: unknown): Promise<InvoiceProgress | null>;
  saveInvoiceProgress(token: string, input: unknown): Promise<InvoiceProgress | null>;
  fundingApplicationCard(token: string, dealId: unknown): Promise<{ application: FundingApplicationCard | null }>;
  saveFundingApplication(token: string, body: Record<string, unknown>): Promise<FundingApplicationMutationResult>;
  load(token: string, view: DealView): Promise<DealWorkspace>;
  recordAgreementChange(token: string, dealId: unknown, revision: unknown, kind: unknown, reason: unknown, terms: unknown, confirmed: unknown): Promise<{id:string}>;
  resolveAgreementChange(token: string, changeId: unknown, note: unknown, confirmed: unknown, manualConfirmed: unknown): Promise<{id:string}>;
  withdrawAgreementChange(token: string, changeId: unknown, note: unknown, confirmed: unknown): Promise<{id:string}>;
  acknowledgeManualFunding(token: string, dealId: unknown, revision: unknown, contributionId: unknown, reviewToken: unknown, note: unknown, confirmed: unknown): Promise<{id:string}>;
  requestFinanceReview(token: string, dealId: unknown, revision: unknown): Promise<{ count: number }>;
  financeReviewQueue(token: string): Promise<unknown[]>;
  resolveFinanceReview(token: string, reviewId: unknown, action: unknown, fundingId: unknown, revision: unknown, snapshot: unknown, confirmed: unknown): Promise<{ ok: true }>;
  taskDeal(token: string, taskId: unknown): Promise<{ dealId: string | null }>;
  deleteDirectoryRecord(token:string, body:Record<string,unknown>):Promise<{ok:true}>;
  saveCompany(token:string, body:Record<string,unknown>):Promise<{id:string}>;
  saveContact(token:string, body:Record<string,unknown>):Promise<{id:string}>;
  createOrganization(token: string, name: unknown): Promise<{ id: string }>;
  renameOrganization(token: string, id: unknown, revision: unknown, name: unknown): Promise<{ id: string }>;
  save(token: string, body: unknown): Promise<{ id: string; followUpUnavailable?: boolean }>;
  linkFunding(token: string, contributionId: unknown, fundingId: unknown, expectedRevision: unknown): Promise<{ ok: true }>;
  unlinkFunding(token: string, contributionId: unknown): Promise<{ ok: true }>;
  fundingCandidates(token: string, contributionId: unknown): Promise<FundingCandidates>;
  approveSeparateFunding(token: string, contributionId: unknown, snapshot: unknown, confirmed: unknown): Promise<{ ok: true }>;
  confirmWon(token: string, dealId: unknown, revision: unknown, confirmed: unknown): Promise<{ id: string }>;
}

// One SQL statement binds the projection to the current grant and linked Google identity.
// The shared view never includes pre-won deals or private negotiation notes.
const readSql = `select caps.pipeline as "canManage",
 ($4='pipeline' and to_regclass('partner_deals.comments') is not null) as "hasComments",
 ($4='pipeline' and to_regprocedure('partner_deals.save_contact_details(uuid,text,text,uuid,uuid,integer,text,text,text,text)') is not null) as "hasContacts",
 coalesce((select jsonb_agg(jsonb_build_object(
  'id',d.id,'opportunityKind',coalesce(to_jsonb(d)->>'opportunity_kind','deal'),'organizationId',d.organization_id,'organizationName',o.name,'title',d.title,'stage',d.stage,
  'ownerMemberId',d.owner_member_id,'seasonId',d.primary_season_id,'seasonCode',(select s.code from finance.seasons s where s.id=d.primary_season_id),'sponsorLevel',d.sponsor_level,'probability',d.probability,'followUpOn',d.follow_up_on,'createdAt',d.created_at,'contactName',d.contact_name,'contactEmail',d.contact_email,
  'startsOn',d.starts_on,'endsOn',d.ends_on,'agreementLink',d.agreement_link,'revision',d.revision,
  'wonAt',d.won_at,'wonByMemberId',d.won_by_member_id,'cancelledAt',d.cancelled_at,
  'changes',coalesce((select jsonb_agg(jsonb_build_object('id',ac.id,'kind',ac.kind,'reason',ac.reason,'beforeTerms',ac.before_terms,'proposedTerms',ac.proposed_terms,'status',ac.status,'createdAt',ac.created_at,'resolvedAt',ac.resolved_at,'withdrawnAt',ac.withdrawn_at,'resolutionNote',ac.resolution_note,'manualItems',coalesce((select jsonb_agg(jsonb_build_object('kind',mr.kind,'itemId',mr.item_id)) from partner_deals.manual_reconciliation_items mr where mr.change_id=ac.id),'[]'::jsonb)) order by ac.created_at,ac.id) from partner_deals.agreement_changes ac where ac.deal_id=d.id),'[]'::jsonb),
  'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'status',t.status,
    'deadline',case when $4='pipeline' and project_management.can_access_task($1::uuid,t.id) then t.deadline end,
    'kind',l.kind,'deliverableId',l.deliverable_id,'seasonId',l.season_id,'contributionId',l.contribution_id,'canOpen',project_management.can_access_task($1::uuid,t.id)) order by l.kind,t.title) from partner_deals.task_links l join project_management.tasks t on t.id=l.task_id where l.deal_id=d.id),'[]'::jsonb),
  'contributions',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'seasonId',c.season_id,'seasonCode',s.code,'seasonName',s.name,'fundingOrganizationId',case when $4='pipeline' then to_jsonb(c)->>'organization_id' end,'kind',c.kind,'retiredAt',c.retired_at,'description',c.description,'amountOre',c.amount_ore::text,'invoiceDate',
   (select to_jsonb(invoice)->>'invoice_sent_date' from partner_deals.task_links invoice
     where invoice.contribution_id=c.id and invoice.kind='invoice'),
   'manualHandling',exists(select 1 from partner_deals.manual_reconciliation_items mr where mr.kind='cash' and mr.item_id=c.id),
   'fundingStatus',case when coalesce((finance.capability_flags($1::uuid)->>'financing')::boolean,false) then (select f.status from partner_deals.funding_links l join finance.funding f on f.id=l.funding_id where l.contribution_id=c.id) else null end,
   'sponsorReceipt',case when $4='pipeline' and d.stage='won' and d.cancelled_at is null and c.kind='cash' and c.retired_at is null and c.pending_change_id is null and s.status<>'closed'
    and s.code=(select setting_value #>> '{}' from finance.settings where setting_key='current_season')
    and coalesce((finance.capability_flags($1::uuid)->>'manageFunding')::boolean,false) then coalesce((
     select jsonb_build_object('fundingId',f.id,'revision',f.revision,'receivedDate',f.received_date)
     from partner_deals.funding_links l join finance.funding f on f.id=l.funding_id
     where l.contribution_id=c.id and f.status in ('secured','received')
       and not partner_deals.linked_funding_mismatch(c.id)
    ), jsonb_build_object('fundingId',null)) else null end,
   'manualReviewNote',case when caps.pipeline or coalesce((finance.capability_flags($1::uuid)->>'financing')::boolean,false) then (select r.note from partner_deals.manual_funding_reviews r where r.contribution_id=c.id order by r.reviewed_at desc,r.id desc limit 1) else null end,
   'manualFinanceReviewed',case when caps.pipeline then partner_deals.manual_finance_review_ready(c.id) else false end,
   'manualReviewToken',case when caps.pipeline and partner_deals.manual_finance_review_ready(c.id) and partner_deals.manual_funding_needs_review(c.id) then partner_deals.manual_funding_review_token(c.id) else null end,
   'fundingNeedsReview',case when caps.pipeline or coalesce((finance.capability_flags($1::uuid)->>'financing')::boolean,false) then c.kind='cash' and c.retired_at is null and case when exists(select 1 from partner_deals.manual_reconciliation_items mr where mr.kind='cash' and mr.item_id=c.id) then partner_deals.manual_funding_needs_review(c.id) else (not exists(select 1 from partner_deals.funding_links fl where fl.contribution_id=c.id) or partner_deals.linked_funding_mismatch(c.id)) end else false end) order by c.id) from partner_deals.contributions c join finance.seasons s on s.id=c.season_id where c.deal_id=d.id and c.pending_change_id is null),'[]'::jsonb),
  'deliverables',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'title',v.title,'retiredAt',v.retired_at,'description',v.description,'dueDate',v.due_date,'ownerMemberId',v.owner_member_id) order by v.id) from partner_deals.deliverables v where v.deal_id=d.id and v.pending_change_id is null),'[]'::jsonb)
 ) || case when $4='pipeline' then jsonb_build_object('dealNumber',to_jsonb(d)->'deal_number','contactId',to_jsonb(d)->>'contact_id','negotiationNotes',d.negotiation_notes,'partnerNotes',coalesce(to_jsonb(d)->>'partner_notes',(select string_agg('- '||c.description,chr(10) order by c.id) from partner_deals.contributions c where c.deal_id=d.id and c.retired_at is null and btrim(c.description)<>''),'')) else '{}'::jsonb end || case when caps.pipeline then jsonb_build_object(
 'financeReviews',coalesce((select jsonb_agg(jsonb_build_object('contributionId',r.contribution_id,'status',case when r.status='linked' and partner_deals.linked_funding_mismatch(c.id) then 'stale' when r.status='separate' and (select a.candidate_snapshot from partner_deals.separate_funding_approvals a where a.contribution_id=c.id) is distinct from partner_deals.funding_candidate_snapshot(c.id) then 'stale' else r.status end))
  from partner_deals.finance_reviews r join partner_deals.contributions c on c.id=r.contribution_id
  where c.deal_id=d.id and (r.organization_name,r.season_id,r.amount_ore)=(o.name,c.season_id,c.amount_ore)),'[]'::jsonb)) else '{}'::jsonb end order by d.updated_at desc,d.id)
 from partner_deals.deals d join partner.organizations o on o.id=d.organization_id
 where ($4='pipeline' or d.stage='won')),'[]'::jsonb) as deals,
 case when $4='pipeline' then coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'revision',coalesce(v.revision,0)) || jsonb_strip_nulls(jsonb_build_object('domain',to_jsonb(v)->>'domain','description',to_jsonb(v)->>'description')) order by lower(o.name),o.id) from partner.organizations o left join partner_deals.organization_versions v on v.organization_id=o.id),'[]'::jsonb) else '[]'::jsonb end as organizations,
 coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'code',s.code,'name',s.name,'startDate',s.start_date,'endDate',s.end_date,'status',s.status) order by s.start_date) from finance.seasons s where $4='pipeline' or caps.pipeline or exists(select 1 from partner_deals.contributions sc join partner_deals.deals sd on sd.id=sc.deal_id where sd.stage='won' and sc.season_id=s.id)),'[]'::jsonb) as seasons
 from partner_deals.capabilities($1::uuid,$2,$3) caps where case when $4='pipeline' then caps.pipeline else caps.shared end`;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new MemberCvError(400, "Check the deal details and try again.");
  return value as Record<string, unknown>;
}
function checkSave(value: unknown): Record<string, unknown> {
  const data = record(value);
  if (typeof data.title !== "string" || !data.title.trim() || data.title.length > 200 || typeof data.organizationId !== "string" ||
      typeof data.stage !== "string" || !["lead", "contacted", "discussion", "proposal", "lost"].includes(data.stage) ||
      !Array.isArray(data.contributions) || data.contributions.length > 100 || !Array.isArray(data.deliverables) || data.deliverables.length > 100 ||
      (data.id !== undefined && (typeof data.id !== "string" || !Number.isSafeInteger(data.expectedRevision) || Number(data.expectedRevision) < 0))) {
    throw new MemberCvError(400, "Check the deal details and try again.");
  }
  if (data.opportunityKind !== undefined && !["deal", "grant"].includes(String(data.opportunityKind))) throw new MemberCvError(400, "Choose Deals or Grants.");
  if (data.contactId != null && typeof data.contactId !== "string") throw new MemberCvError(400, "Choose a valid contact.");
  if (data.contactName !== undefined && (typeof data.contactName !== "string" || data.contactName.length > 160)) throw new MemberCvError(400, "Keep the contact name within 160 characters.");
  if (data.contactEmail !== undefined && (typeof data.contactEmail !== "string" || data.contactEmail.length > 254)) throw new MemberCvError(400, "Keep the contact email within 254 characters.");
  if (data.partnerNotes !== undefined && (typeof data.partnerNotes !== "string" || data.partnerNotes.length > 8000)) throw new MemberCvError(400, "Keep partner contribution notes within 8,000 characters.");
  if (data.seasonId != null && typeof data.seasonId !== "string") throw new MemberCvError(400, "Choose a valid season.");
  if (data.probability != null && (typeof data.probability !== "number" || !Number.isInteger(data.probability) || data.probability < 0 || data.probability > 100)) throw new MemberCvError(400, "Enter a probability between 0 and 100.");
  if (data.sponsorLevel != null && !["partner","service","bronze","silver","gold","platinum","main"].includes(String(data.sponsorLevel))) throw new MemberCvError(400, "Choose a valid sponsor level.");
  if (data.agreementLink !== undefined && data.agreementLink !== "") {
    if (typeof data.agreementLink !== "string") throw new MemberCvError(400, "Enter a valid agreement link.");
    try { if (!["http:","https:"].includes(new URL(data.agreementLink).protocol)) throw new Error(); } catch { throw new MemberCvError(400, "Enter a valid agreement link."); }
  }
  for (const item of data.contributions) {
    const c = record(item);
    if (typeof c.seasonId !== "string" || !["cash", "product", "service"].includes(String(c.kind)) ||
        (c.amountOre != null && (typeof c.amountOre !== "string" || !/^[1-9][0-9]{0,17}$/.test(c.amountOre))) ||
        (c.kind === "cash" && (typeof c.amountOre !== "string" || (c.invoiceDate != null && typeof c.invoiceDate !== "string"))) ||
        (c.kind !== "cash" && c.invoiceDate != null && c.invoiceDate !== "")) throw new MemberCvError(400, "Check the contribution details and try again.");
  }
  for (const item of data.deliverables) {
    const d = record(item);
    if (typeof d.title !== "string" || !d.title.trim() || d.title.length > 200) throw new MemberCvError(400, "Check the deliverable details and try again.");
  }
  // A forecast from an old client must not become a recorded invoice date.
  return {...data,contributions:data.contributions.map(item=>({...record(item),invoiceDate:null}))};
}
function errorFor(error: unknown): never {
  if (error instanceof MemberCvError) throw error;
  const message = error instanceof Error ? error.message : "";
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (message.includes("note_unavailable")) throw new MemberCvError(404, "This note is unavailable or belongs to another member.");
  if (message.includes("comment_unavailable")) throw new MemberCvError(404, "This comment is unavailable or belongs to another member.");
  if (message.includes("invoice_completion_required")) throw new MemberCvError(409, "Record the invoice sent date and payment received date in the invoice task before marking it done. Reopen a completed task before clearing either date.");
  if (message.includes("invoice_payment_forbidden")) throw new MemberCvError(403, "Finance access is required to record money received.");
  if (message.includes("invoice_forbidden")) throw new MemberCvError(403, "You do not have access to update this invoice task.");
  if (message.includes("invoice_closed")) throw new MemberCvError(403, "This invoice belongs to a closed season.");
  if (message.includes("invoice_funding_required")) throw new MemberCvError(409, "Resolve this funding in Sponsor funding reviews before recording payment.");
  if (message.includes("invoice_conflict")) throw new MemberCvError(409, "The invoice or payment changed. Reload the task before saving again.");
  if (message.includes("invoice_invalid_date")) throw new MemberCvError(400, "Choose valid invoice dates that are not in the future.");

  if (message.includes("deal_change_company_closed")) throw new MemberCvError(409,"This agreement has cash in a closed season, so its company cannot be changed.");
  if (message.includes("deal_change_company_finance")) throw new MemberCvError(409,"Ask Finance to change the source of the linked funding to the new company before reconciling.");
  if (message.includes("deal_change_company_cash")) throw new MemberCvError(400,"Change the company first, then add new cash in a separate amendment.");
  if (message.includes("deal_change_closed_finance")) throw new MemberCvError(409,"Request a Finance review of the closed-season funding before reconciling.");
  if (message.includes("deal_change_closed_season")) throw new MemberCvError(409,"A closed season still has active records. Ask Finance and Marketing to review it; this change remains unresolved.");
  if (message.includes("deal_change_cancel_finance")) throw new MemberCvError(409,"Ask Finance to retire unreceived funding before reconciling cancellation.");
  if (message.includes("deal_kind_linked")) throw new MemberCvError(409,"Ask Finance to unlink the funding before changing between Deals and Grants.");
  if (message.includes("deal_change_cancel_invoice")) throw new MemberCvError(409,"Ask Finance to cancel the open invoice task before reconciling cancellation.");
  if (message.includes("deal_change_cancel_task")) throw new MemberCvError(409,"Ask Marketing to cancel open deliverable tasks before reconciling cancellation.");
  if (message.includes("deal_change_reopen_finance")) throw new MemberCvError(409,"Ask Finance to restore matching funding before reconciling reopening.");
  if (message.includes("deal_change_reopen_invoice")) throw new MemberCvError(409,"Ask Finance to reopen the invoice task before reconciling reopening.");
  if (message.includes("deal_change_reopen_task")) throw new MemberCvError(409,"Ask Marketing to reopen deliverable tasks before reconciling reopening.");
  if (message.includes("deal_change_manual_finance_pending")) throw new MemberCvError(409,"Request Finance review and wait for Finance to review the current funding before confirming.");
  if (message.includes("deal_change_manual_required")) throw new MemberCvError(409,"Completed tasks or received funding require documented manual handling and explicit confirmation.");
  if (message.includes("deal_change_retire_finance")) throw new MemberCvError(409,"Ask Finance to retire the unreceived funding before removing this contribution.");
  if (message.includes("deal_change_retire_invoice")) throw new MemberCvError(409,"Ask Finance to cancel the linked invoice task before removing this contribution.");
  if (message.includes("deal_change_retire_task")) throw new MemberCvError(409,"Ask Marketing to cancel the linked task before removing this deliverable.");
  if (message.includes("deal_change_finance_review")) throw new MemberCvError(409,"Ask Finance to update the linked secured funding to the proposed amount before reconciling.");
  if (message.includes("deal_change_invoice_review")) throw new MemberCvError(409,"Ask Finance to update or cancel the linked invoice task before reconciling.");
  if (message.includes("deal_change_task_review")) throw new MemberCvError(409,"Ask Marketing to update the linked task to the proposed details before reconciling.");
  if (message.includes("deal_change_received_locked")) throw new MemberCvError(409,"A received funding amount needs separate handling. The original record was kept.");
  if (message.includes("deal_change_completed_locked")) throw new MemberCvError(409,"A completed task needs separate handling. The original task was kept.");
  if (message.includes("deal_change_pending")) throw new MemberCvError(409,"Reconcile or withdraw the existing agreement change before recording another.");
  if (message.includes("deal_change_cancelled")) throw new MemberCvError(409,"Reopen the agreement before reconciling its amendment.");
  if (message.includes("deal_change_conflict")) throw new MemberCvError(409,"This agreement changed. Reload it before continuing.");
  if (message.includes("deal_change_invalid")) throw new MemberCvError(400,"Check the agreement change and review note.");
  if (message.includes("deal_review_invalid")) throw new MemberCvError(400, "Choose an active review.");
  if (message.includes("deal_review_changed")) throw new MemberCvError(409, "The review or deal changed. Reload before continuing.");
  if (message.includes("deal_review_no_matches")) throw new FundingReviewNoMatchesError(409, "No matching funding currently needs review.");
  if (message.includes("deal_funding_candidates_changed")) throw new MemberCvError(409, "Funding changed. Reload the candidates before continuing.");
  if (message.includes("contact_conflict")) throw new MemberCvError(409, "This contact changed. Reopen it to review the latest details.");
  if (message.includes("contact_duplicate")) throw new MemberCvError(409, "This company already has a contact with that email.");
  if (message.includes("deal_linked_organization")) throw new MemberCvError(409, "This partner has linked funding. Ask Finance to reconcile it before changing the partner name.");
  if (message.includes("deal_funding_stale_link")) throw new MemberCvError(409, "This funding record changed. Reload funding and review it before linking.");
  if (message.includes("deal_funding_possible_duplicate")) throw new DuplicateFundingError(409, "Existing funding may match this partner and season. Review it before confirming the deal.");
  if (message.includes("deal_funding_mismatch")) throw new FundingMismatchError(409, "The funding record does not match this deal or has changed. Review it with Finance.");
  if (message.includes("deal_funding_closed")) throw new MemberCvError(409, "A deal season is closed. Review the agreement with Finance.");
  if (message.includes("deal_forbidden") || code === "42501") throw new MemberCvError(403, "You do not have access to sponsor deals.");
  if (message.includes("deal_linked_contribution")) throw new MemberCvError(409, "This contribution is linked to funding. Ask Finance to unlink it before changing or removing it.");
  if (message.includes("deal_no_current_season")) throw new MemberCvError(409, "Set an active current season before confirming the deal.");
  if (message.includes("deal_task_season_unavailable")) throw new MemberCvError(409, "Tasks are not yet available for the current season.");
  if (message.includes("deal_marketing_lead_missing")) throw new MemberCvError(409, "Assign an active Business & Marketing lead before creating the deliverables project.");
  if (message.includes("deal_marketing_department_missing")) throw new MemberCvError(409, "Set up the Business & Marketing department before confirming the deal.");
  if (message.includes("deal_finance_lead_missing")) throw new MemberCvError(409, "Assign an active Finance lead before confirming the deal.");
  if (message.includes("deal_won_funding_correct_first")) throw new MemberCvError(409, "The funding record does not match the agreement. Reload reviews and correct it first.");
  if (message.includes("deal_finance_department_missing")) throw new MemberCvError(409, "Set up the Finance department before confirming the deal.");
  if (message.includes("deal_invalid_marketing_owner")) throw new MemberCvError(409, "Choose a deliverable owner in the Business & Marketing department.");
  if (message.includes("deal_funding_unavailable")) throw new MemberCvError(503, "Funding is not configured. Ask an administrator to complete setup, then try again.");
  if (message.includes("deal_not_found")) throw new MemberCvError(404, "This deal is no longer available.");
  if (message.includes("deal_conflict") || message.includes("deal_won_locked") || code === "40001") throw new MemberCvError(409, "This deal changed or has been won. Reload it before saving.");
  if (message.includes("deal_invalid") || ["23502","23503","23505","23514","22007","22008","22P02","22003"].includes(code)) throw new MemberCvError(400, "Check the deal details and try again.");
  throw new MemberCvError(503, "Sponsor deals are temporarily unavailable. Your input has been kept.");
}
export function createDealServices(deps: { db: CvDatabase; authenticate(token: string): Promise<WorkspaceIdentity> }): DealServices {
  const identity = async (token: string) => deps.authenticate(token);
  async function readInvoice(actor: WorkspaceIdentity, taskId: string): Promise<InvoiceProgress | null> {
    const query = "select partner_deals.invoice_progress($1::uuid,$2,$3,$4::uuid) as value";
    const args = [actor.userId, actor.googleSub, actor.email, taskId];
    const result = await deps.db.query<{ value: InvoiceProgress | null }>(query, args);
    return result.rows[0]?.value ?? null;
  }

  return {
    // Home shows which agreements to renew. It needs dates, never contributions, contacts or notes.
    async agreementPeriods(token) {
      try {
        const actor = await identity(token);
        const result = await deps.db.query<{ agreements: AgreementPeriodRow[] }>(
          `select coalesce((select jsonb_agg(jsonb_build_object(
             'id', d.id, 'organizationId', d.organization_id, 'organizationName', o.name,
             'opportunityKind', coalesce(to_jsonb(d)->>'opportunity_kind','deal'),
             'startsOn', d.starts_on, 'endsOn', d.ends_on) order by d.ends_on, d.id)
           from partner_deals.deals d join partner.organizations o on o.id=d.organization_id
           where d.stage='won' and d.cancelled_at is null), '[]'::jsonb) as agreements
           from partner_deals.capabilities($1::uuid,$2,$3) caps where caps.shared`,
          [actor.userId, actor.googleSub, actor.email],
        );
        if (!result.rows[0]) throw new MemberCvError(403, "You do not have access to partner agreements.");
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
    async myFollowUps(token) {
      try {
        const actor = await identity(token);
        const result = await deps.db.query<{ items: DealFollowUp[] }>(
          `select coalesce((select jsonb_agg(jsonb_build_object(
             'id', d.id, 'title', d.title, 'organizationName', o.name,
             'opportunityKind', d.opportunity_kind, 'dealNumber', to_jsonb(d)->'deal_number',
             'ownerMemberId', d.owner_member_id, 'followUpOn', d.follow_up_on,
             'createdAt', d.created_at, 'revision', d.revision) order by d.follow_up_on, d.id)
           from partner_deals.deals d join partner.organizations o on o.id=d.organization_id
           where d.owner_member_id=$1::uuid and d.follow_up_on is not null
             and d.stage not in ('won','lost') and d.cancelled_at is null), '[]'::jsonb) as items
           from partner_deals.capabilities($1::uuid,$2,$3) caps where caps.pipeline`,
          [actor.userId, actor.googleSub, actor.email],
        );
        if (!result.rows[0]) throw new MemberCvError(403, "You do not have access to sponsor deals.");
        return result.rows[0].items;
      } catch (error) { return errorFor(error); }
    },
    async comments(token, dealId) {
      try {
        const actor = await identity(token);
        if (typeof dealId !== "string" || !uuid.test(dealId)) throw new MemberCvError(400, "Choose a valid deal.");
        const result = await deps.db.query<{thread:DealComment[]}>(
          `select coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'authorId',c.author_id,
             'body',c.body,'createdAt',c.created_at) order by c.created_at,c.id)
             from partner_deals.comments c where c.deal_id=$4::uuid),'[]'::jsonb) as thread
           from partner_deals.capabilities($1::uuid,$2,$3) caps where caps.pipeline`,
          [actor.userId, actor.googleSub, actor.email, dealId]);
        if (!result.rows[0]) throw new MemberCvError(403, "You do not have access to sponsor deals.");
        return result.rows[0].thread;
      } catch (error) { return errorFor(error); }
    },
    async changeComment(token, body) {
      try {
        const actor = await identity(token);
        const {dealId, commentId, action} = body;
        const text = typeof body.body === "string" ? body.body.trim() : "";
        if (typeof dealId !== "string" || !uuid.test(dealId)) throw new MemberCvError(400, "Choose a valid deal.");
        if (action === "deleteComment") {
          if (typeof commentId !== "string" || !uuid.test(commentId)) throw new MemberCvError(400, "Choose a comment to delete.");
        } else if (action !== "postComment" || !text || text.length > 4000) {
          throw new MemberCvError(400, "Enter a comment of up to 4,000 characters.");
        }
        const result = await deps.db.query<{id:string}>(
          "select partner_deals.change_comment($1::uuid,$2,$3,$4::uuid,$5::uuid,$6) as id",
          [actor.userId, actor.googleSub, actor.email, dealId, action === "deleteComment" ? commentId : null, action === "postComment" ? text : null]);
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
    async companyNotes(token, organizationId) {
      try {
        const actor = await identity(token);
        if (typeof organizationId !== "string" || !uuid.test(organizationId)) throw new MemberCvError(400, "Choose a valid company.");
        // Notes written here come first. Imported notes follow, latest season first.
        const result = await deps.db.query<{notes:CompanyNote[]}>(
          `select coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'authorId',n.author_id,
             'importedAuthor',n.imported_author,'season',n.season_code,'source',n.source,
             'body',n.body,'createdAt',n.created_at)
             order by n.author_id is null,n.season_code desc nulls last,n.created_at desc,n.id)
             from partner_deals.company_notes n where n.organization_id=$4::uuid),'[]'::jsonb) as notes
           from partner_deals.capabilities($1::uuid,$2,$3) caps where caps.pipeline`,
          [actor.userId, actor.googleSub, actor.email, organizationId]);
        if (!result.rows[0]) throw new MemberCvError(403, "You do not have access to company notes.");
        return result.rows[0].notes;
      } catch (error) { return errorFor(error); }
    },
    async changeCompanyNote(token, body) {
      try {
        const actor = await identity(token);
        const {organizationId, noteId, action} = body;
        const text = typeof body.body === "string" ? body.body.trim() : "";
        if (typeof organizationId !== "string" || !uuid.test(organizationId)) throw new MemberCvError(400, "Choose a valid company.");
        const remove = action === "deleteCompanyNote";
        if (remove) {
          if (typeof noteId !== "string" || !uuid.test(noteId)) throw new MemberCvError(400, "Choose a note to delete.");
        } else if (action !== "postCompanyNote" || !text || text.length > 4000) {
          throw new MemberCvError(400, "Enter a note of up to 4,000 characters.");
        }
        const result = await deps.db.query<{id:string}>(
          "select partner_deals.change_company_note($1::uuid,$2,$3,$4::uuid,$5::uuid,$6) as id",
          [actor.userId, actor.googleSub, actor.email, organizationId, remove ? noteId : null, remove ? null : text]);
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
    async budgetLinks(token,dealId){return loadDealBudgetLinks(deps.db,await identity(token),dealId);},
    async saveBudgetLinks(token,body){return saveDealBudgetLinks(deps.db,await identity(token),body);},
    async fundingApplicationCard(token, dealId) {
      try { return await loadFundingApplicationCard(deps.db, await identity(token), dealId); }
      catch (error) { if (error instanceof FinanceError) throw new MemberCvError(error.status, error.message); return errorFor(error); }
    },
    async saveFundingApplication(token, body) {
      try { return await mutateFundingApplication(deps.db, await identity(token), { ...body, action: "saveFundingApplication" }); }
      catch (error) { if (error instanceof FinanceError) throw new MemberCvError(error.status, error.message); return errorFor(error); }
    },
    async invoiceProgress(token, taskId) {
      try {
        if (typeof taskId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)) throw new MemberCvError(400, "Choose a valid task.");
        return await readInvoice(await identity(token), taskId);
      } catch (error) { return errorFor(error); }
    },
    async saveInvoiceProgress(token, value) {
      try {
        const input: InvoiceProgressInput = parseInvoiceProgress(value);
        const actor = await identity(token);
        await deps.db.query("select partner_deals.save_invoice_progress($1::uuid,$2,$3,$4::uuid,$5::integer,$6::integer,$7::date,$8::date)",
          [actor.userId, actor.googleSub, actor.email, input.taskId, input.expectedRevision, input.fundingRevision, input.sentDate, input.receivedDate]);
        return await readInvoice(actor, input.taskId);
      } catch (error) { return errorFor(error); }
    },
    async load(token, view) {
      try {
        if (view !== "pipeline" && view !== "shared") throw new MemberCvError(400, "Choose a valid deal view.");
        const actor = await identity(token);
        const result = await deps.db.query<DealWorkspace & {hasContacts?: boolean; hasComments?: boolean}>(readSql, [actor.userId,actor.googleSub,actor.email,view]);
        if (!result.rows[0]) throw new MemberCvError(403, "You do not have access to sponsor deals.");
        const {hasContacts, hasComments, ...workspace} = result.rows[0];
        if (view === "pipeline" && hasComments) {
          const counts = await deps.db.query<{id:string; count:number}>(
            `select deal_id as id, count(*)::int as count from partner_deals.comments
             where exists (select 1 from partner_deals.capabilities($1::uuid,$2,$3) caps where caps.pipeline)
             group by deal_id`, [actor.userId, actor.googleSub, actor.email]);
          const byDeal = new Map(counts.rows.map(row => [row.id,row.count]));
          for (const item of workspace.deals) {
            const deal = item as {id:string; commentCount:number};
            deal.commentCount = byDeal.get(deal.id) ?? 0;
          }
        }
        if (view === "pipeline" && hasContacts) {
          workspace.contacts = (await deps.db.query<NonNullable<DealWorkspace["contacts"]>[number]>(
            `select c.id, c.organization_id as "organizationId", c.name, c.email, c.revision,
                    coalesce(to_jsonb(c)->>'phone','') as phone, coalesce(to_jsonb(c)->>'job_title','') as "jobTitle"
             from partner_deals.contacts c
             where exists (select 1 from partner_deals.capabilities($1::uuid,$2,$3) caps where caps.pipeline)
             order by lower(c.name), c.email`,
            [actor.userId, actor.googleSub, actor.email],
          )).rows;
        }
        // Recheck after reading so a revoked grant or disabled account cannot
        // receive data captured by the earlier statement snapshot.
        const access = await deps.db.query<{ pipeline: boolean; shared: boolean; can_review_funding: boolean; can_view_finance: boolean }>(
          "select pipeline, shared, pipeline and coalesce((finance.capability_flags($1::uuid)->>'manageFunding')::boolean,false) as can_review_funding, coalesce((finance.capability_flags($1::uuid)->>'financing')::boolean,false) as can_view_finance from partner_deals.capabilities($1::uuid,$2,$3)",
          [actor.userId, actor.googleSub, actor.email],
        );
        const current = access.rows[0];
        if (!current || (view === "pipeline" ? !current.pipeline : !current.shared)) {
          throw new MemberCvError(403, "You do not have access to sponsor deals.");
        }
        if (!current.can_view_finance || (view === "pipeline" && !current.can_review_funding)) workspace.deals=workspace.deals.map(value => {
          const deal=value as Record<string,unknown>;
          return {...deal,contributions:Array.isArray(deal.contributions) ? deal.contributions.map(value => {
            const contribution=value as Record<string,unknown>;
            return {...contribution,
              fundingStatus:current.can_view_finance ? contribution.fundingStatus : null,
              sponsorReceipt:current.can_review_funding ? contribution.sponsorReceipt : null,
              manualReviewNote:current.pipeline || current.can_view_finance ? contribution.manualReviewNote : null,
              fundingNeedsReview:current.pipeline || current.can_view_finance ? contribution.fundingNeedsReview : false};
          }) : []};
        });
        if (view === "shared" && workspace.canManage && !current.pipeline) throw new MemberCvError(403, "Your sponsor deal access changed. Reload the agreements.");
        return { ...workspace, canManage: current.pipeline, canReviewFunding: view === "pipeline" && current.can_review_funding, canViewFinance: current.can_view_finance };
      } catch (error) { return errorFor(error); }
    },
    async recordAgreementChange(token, dealId, revision, kind, reason, terms, confirmed) {
      try {
        if (confirmed!==true || typeof dealId!=="string" || !Number.isSafeInteger(revision) || Number(revision)<0 || !["amendment","cancellation","reopening"].includes(String(kind)) || typeof reason!=="string" || !reason.trim() || reason.length>2000) throw new MemberCvError(400,"Check the agreement change.");
        if (kind==="amendment") {
          const data=record(terms);
          if(typeof data.agreementLink!=="string") throw new MemberCvError(400,"Enter a valid agreement link.");
          if(data.agreementLink) { try { if(!["http:","https:"].includes(new URL(data.agreementLink).protocol)) throw new Error(); } catch { throw new MemberCvError(400,"Enter a valid agreement link."); } }
        }
        const actor=await identity(token);
        const rows=await deps.db.query<{id:string}>("select partner_deals.record_agreement_change($1::uuid,$2,$3,$4::uuid,$5::integer,$6,$7,$8::jsonb) as id",[actor.userId,actor.googleSub,actor.email,dealId,revision,kind,reason,kind==="amendment"?JSON.stringify(terms):null]);
        if(!rows.rows[0]?.id)throw new Error("Missing change identifier");return rows.rows[0];
      } catch(error) { return errorFor(error); }
    },
    async resolveAgreementChange(token, changeId, note, confirmed, manualConfirmed) {
      try {
        if(confirmed!==true || typeof changeId!=="string" || typeof note!=="string" || !note.trim() || note.length>2000) throw new MemberCvError(400,"Enter a review note before reconciling.");
        const actor=await identity(token);
        const rows=await deps.db.query<{id:string}>("select partner_deals.resolve_agreement_change($1::uuid,$2,$3,$4::uuid,$5,$6::boolean) as id",[actor.userId,actor.googleSub,actor.email,changeId,note,manualConfirmed===true]);
        if(!rows.rows[0]?.id)throw new Error("Missing change identifier");return rows.rows[0];
      } catch(error) { return errorFor(error); }
    },
    async withdrawAgreementChange(token, changeId, note, confirmed) {
      try {
        if(confirmed!==true || typeof changeId!=="string" || typeof note!=="string" || !note.trim() || note.length>2000) throw new MemberCvError(400,"Enter a reason before withdrawing.");
        const actor=await identity(token);
        const rows=await deps.db.query<{id:string}>("select partner_deals.withdraw_agreement_change($1::uuid,$2,$3,$4::uuid,$5) as id",[actor.userId,actor.googleSub,actor.email,changeId,note]);
        if(!rows.rows[0]?.id)throw new Error("Missing change identifier");return rows.rows[0];
      } catch(error) { return errorFor(error); }
    },
    async acknowledgeManualFunding(token, dealId, revision, contributionId, reviewToken, note, confirmed) {
      try {
        if (confirmed!==true || typeof dealId!=="string" || !Number.isSafeInteger(revision) || typeof contributionId!=="string" || typeof reviewToken!=="string" || typeof note!=="string" || !note.trim() || note.length>2000) throw new MemberCvError(400,"Enter a review note before confirming.");
        const actor=await identity(token);
        const rows=await deps.db.query<{id:string}>("select partner_deals.acknowledge_manual_funding($1::uuid,$2,$3,$4::uuid,$5::integer,$6::uuid,$7,$8) as id",[actor.userId,actor.googleSub,actor.email,dealId,revision,contributionId,reviewToken,note]);
        if(!rows.rows[0]?.id)throw new Error("Missing review identifier");return rows.rows[0];
      } catch(error) { return errorFor(error); }
    },
    async requestFinanceReview(token, dealId, revision) {
      try {
        if (typeof dealId !== "string" || !Number.isSafeInteger(revision) || Number(revision) < 0) throw new MemberCvError(400,"Choose a valid deal.");
        const actor=await identity(token);
        const result=await deps.db.query<{count:number}>("select partner_deals.request_finance_review($1::uuid,$2,$3,$4::uuid,$5::integer) as count",[actor.userId,actor.googleSub,actor.email,dealId,revision]);
        return {count:Number(result.rows[0]?.count ?? 0)};
      } catch(error) { return errorFor(error); }
    },
    async financeReviewQueue(token) {
      try {
        const actor=await identity(token);
        const result=await deps.db.query<{value:unknown[]}>("select partner_deals.finance_review_queue($1::uuid,$2,$3) as value",[actor.userId,actor.googleSub,actor.email]);
        const check=await deps.db.query<{allowed:boolean}>("select partner_deals.finance_reviewer($1::uuid,$2,$3) as allowed",[actor.userId,actor.googleSub,actor.email]);
        if(!check.rows[0]?.allowed)throw new MemberCvError(403,"Finance access is required.");
        if(!Array.isArray(result.rows[0]?.value))throw new Error("Missing reviews");
        return result.rows[0].value;
      } catch(error) { return errorFor(error); }
    },
    async resolveFinanceReview(token, reviewId, action, fundingId, revision, snapshot, confirmed) {
      try {
        if(confirmed!==true || typeof reviewId!=="string" || !["link","unlink","separate","verified","align"].includes(String(action)) || (["link","unlink","verified","align"].includes(String(action)) && (typeof fundingId!=="string" || !Number.isSafeInteger(revision) || Number(revision)<0)) || (action==="separate" && (!Array.isArray(snapshot) || snapshot.length>100))) throw new MemberCvError(400,"Review the funding before continuing.");
        const actor=await identity(token);
        if (action === "align") {
          await deps.db.query("select partner_deals.align_finance_review($1::uuid,$2,$3,$4::uuid,$5::uuid,$6::integer)", [actor.userId, actor.googleSub, actor.email, reviewId, fundingId, revision]);
          return { ok: true };
        }
        await deps.db.query("select partner_deals.resolve_finance_review($1::uuid,$2,$3,$4::uuid,$5,$6::uuid,$7::integer,$8::jsonb)",[actor.userId,actor.googleSub,actor.email,reviewId,action,action==="link"||action==="unlink"||action==="verified"?fundingId:null,action==="link"||action==="unlink"||action==="verified"?revision:null,action==="separate"?JSON.stringify(snapshot):null]);
        return {ok:true};
      } catch(error) { return errorFor(error); }
    },
    async taskDeal(token, taskId) {
      try {
        if (typeof taskId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)) throw new MemberCvError(400, "Choose a valid task.");
        const actor = await identity(token);
        const query = `select d.id as "dealId" from partner_deals.task_links l
          join partner_deals.deals d on d.id=l.deal_id and d.stage='won'
          where l.task_id=$4::uuid and project_management.can_access_task($1::uuid,l.task_id)
            and coalesce((select shared from partner_deals.capabilities($1::uuid,$2,$3)),false)`;
        const result = await deps.db.query<{ dealId: string }>(query, [actor.userId, actor.googleSub, actor.email, taskId]);
        if (!result.rows[0]) return { dealId: null };
        // Recheck both grants after reading so revoked task or deal access cannot reveal the association.
        const access = await deps.db.query<{ allowed: boolean }>(
          `select coalesce((select shared from partner_deals.capabilities($1::uuid,$2,$3)),false)
            and project_management.can_access_task($1::uuid,$4::uuid) as allowed`,
          [actor.userId, actor.googleSub, actor.email, taskId],
        );
        return { dealId: access.rows[0]?.allowed ? result.rows[0].dealId : null };
      } catch (error) { return errorFor(error); }
    },
    async deleteDirectoryRecord(token, body) {
      const {kind, organizationId, id, expectedRevision, confirmed} = body;
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (confirmed !== true || (kind !== "company" && kind !== "contact") ||
          typeof id !== "string" || !uuid.test(id) || typeof organizationId !== "string" || !uuid.test(organizationId) ||
          (kind === "company" && id !== organizationId) || !Number.isSafeInteger(expectedRevision) ||
          Number(expectedRevision) < 0 || Number(expectedRevision) > 2147483647) {
        throw new MemberCvError(400, "Choose a record and confirm deletion.");
      }
      const actor = await identity(token);
      try {
        await deps.db.query(
          "select partner_deals.delete_directory_record($1::uuid,$2,$3,$4,$5::uuid,$6::uuid,$7::integer)",
          [actor.userId, actor.googleSub, actor.email, kind, organizationId, id, expectedRevision],
        );
        return {ok:true};
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message.includes("directory_linked")) throw new MemberCvError(409, "This record is still linked to other records.");
        if (message.includes("directory_portal")) throw new MemberCvError(409, "Ask a partner administrator to review this company’s portal access first.");
        if (message.includes("directory_conflict")) throw new MemberCvError(409, "This record changed. Review the latest details before deleting it.");
        return errorFor(error);
      }
    },
    async saveCompany(token, body) {
      const {id, expectedRevision, name, description} = body;
      const domain = typeof body.domain === "string" ? companyDomain(body.domain) : null;
      if (typeof name !== "string" || !name.trim() || name.length > 200 || domain === null ||
          typeof description !== "string" || description.length > 2000 ||
          (id !== undefined && (typeof id !== "string" || !id || !Number.isSafeInteger(expectedRevision) || Number(expectedRevision)<0))) {
        throw new MemberCvError(400, "Check the company name, website and description.");
      }
      const actor = await identity(token);
      try {
        const result = await deps.db.query<{id:string}>(
          "select partner_deals.save_company($1::uuid,$2,$3,$4::uuid,$5::integer,$6,$7,$8) as id",
          [actor.userId,actor.googleSub,actor.email,id??null,expectedRevision??null,name.trim(),domain,description.trim()],
        );
        if (!result.rows[0]?.id) throw new Error("Missing identifier");
        return result.rows[0];
      } catch (error) {
        if ((error as {code?:string})?.code==="40001") throw new MemberCvError(409,"This company changed. Reopen it to review the latest details.");
        return errorFor(error);
      }
    },
    async saveContact(token, body) {
      const { id, expectedRevision, organizationId, name, email, jobTitle, phone } = body;
      if ((jobTitle !== undefined && (typeof jobTitle!=="string" || jobTitle.length>120)) ||
          (phone !== undefined && (typeof phone!=="string" || !validPhone(phone.trim())))) {
        throw new MemberCvError(400,"Check the job title and phone number.");
      }
      if (typeof organizationId !== "string" || !organizationId ||
          typeof name !== "string" || !name.trim() || name.trim().length > 160 ||
          typeof email !== "string" || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email.trim()) ||
          (id !== undefined && (typeof id !== "string" || !id || !Number.isSafeInteger(expectedRevision) || Number(expectedRevision) < 0))) {
        throw new MemberCvError(400, "Enter a company, contact name and valid email.");
      }
      try {
        const actor = await identity(token);
        const result = await deps.db.query<{id:string}>(
          "select partner_deals.save_contact_details($1::uuid,$2,$3,$4::uuid,$5::uuid,$6::integer,$7,$8,$9,$10) as id",
          [actor.userId, actor.googleSub, actor.email, organizationId, id ?? null, expectedRevision ?? null, name.trim(), email.trim(),jobTitle?.trim()??null,phone?.trim()??null],
        );
        if (!result.rows[0]?.id) throw new Error("Missing identifier");
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
    async createOrganization(token, name) {
      try {
        if (typeof name !== "string" || !name.trim() || name.length > 200) throw new MemberCvError(400, "Enter a partner name.");
        const actor = await identity(token);
        const result = await deps.db.query<{id: string}>("select partner_deals.create_organization($1::uuid,$2,$3,$4) as id", [actor.userId,actor.googleSub,actor.email,name]);
        if (!result.rows[0]?.id) throw new Error("Missing identifier");
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
    async renameOrganization(token, id, revision, name) {
      try {
        if (typeof id !== "string" || !Number.isSafeInteger(revision) || Number(revision) < 0 || typeof name !== "string" || !name.trim() || name.length > 200) throw new MemberCvError(400, "Check the partner details.");
        const actor = await identity(token);
        const result = await deps.db.query<{id: string}>("select partner_deals.rename_organization($1::uuid,$2,$3,$4::uuid,$5::integer,$6) as id", [actor.userId,actor.googleSub,actor.email,id,revision,name]);
        if (!result.rows[0]?.id) throw new Error("Missing identifier");
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
    async fundingCandidates(token, contributionId) {
      try {
        if (typeof contributionId !== "string") throw new MemberCvError(400, "Choose a cash contribution.");
        const actor = await identity(token);
        const result = await deps.db.query<{ value: FundingCandidates }>("select partner_deals.funding_candidates($1::uuid,$2,$3,$4::uuid) as value", [actor.userId,actor.googleSub,actor.email,contributionId]);
        const recheck = await deps.db.query<{ allowed: boolean }>("select coalesce((select pipeline from partner_deals.capabilities($1::uuid,$2,$3)),false) and coalesce((finance.capability_flags($1::uuid)->>'manageFunding')::boolean,false) as allowed", [actor.userId,actor.googleSub,actor.email]);
        if (!recheck.rows[0]?.allowed) throw new MemberCvError(403, "You do not have access to sponsor funding.");
        if (!result.rows[0]?.value) throw new Error("Missing candidates");
        return result.rows[0].value;
      } catch (error) { return errorFor(error); }
    },
    async approveSeparateFunding(token, contributionId, snapshot, confirmed) {
      try {
        if (confirmed !== true || typeof contributionId !== "string" || !Array.isArray(snapshot) || snapshot.length > 100) throw new MemberCvError(400, "Review the matching funding records before confirming.");
        const actor = await identity(token);
        await deps.db.query("select partner_deals.approve_separate_funding($1::uuid,$2,$3,$4::uuid,$5::jsonb)", [actor.userId,actor.googleSub,actor.email,contributionId,JSON.stringify(snapshot)]);
        return { ok: true };
      } catch (error) { return errorFor(error); }
    },
    async linkFunding(token, contributionId, fundingId, expectedRevision) {
      try {
        if (typeof contributionId !== "string" || typeof fundingId !== "string" || !Number.isSafeInteger(expectedRevision) || Number(expectedRevision) < 0) throw new MemberCvError(400, "Choose a cash contribution and funding record.");
        const actor = await identity(token);
        await deps.db.query("select partner_deals.prepare_funding_link($1::uuid,$2,$3,$4::uuid,$5::uuid,$6::integer)", [actor.userId,actor.googleSub,actor.email,contributionId,fundingId,expectedRevision]);
        return { ok: true };
      } catch (error) { return errorFor(error); }
    },
    async unlinkFunding(token, contributionId) {
      try {
        if (typeof contributionId !== "string") throw new MemberCvError(400, "Choose a cash contribution.");
        const actor = await identity(token);
        await deps.db.query("select partner_deals.remove_funding_link($1::uuid,$2,$3,$4::uuid)", [actor.userId,actor.googleSub,actor.email,contributionId]);
        return { ok: true };
      } catch (error) { return errorFor(error); }
    },
    async confirmWon(token, dealId, revision, confirmed) {
      try {
        if (confirmed !== true || typeof dealId !== "string" || !Number.isSafeInteger(revision) || Number(revision) < 0) throw new MemberCvError(400, "Confirm the agreed deal before continuing.");
        const actor = await identity(token);
        const result = await deps.db.query<{id: string}>("select partner_deals.confirm_won($1::uuid,$2,$3,$4::uuid,$5::integer) as id", [actor.userId,actor.googleSub,actor.email,dealId,revision]);
        if (!result.rows[0]?.id) throw new Error("Missing identifier");
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
    async save(token, body) {
      try {
        const actor = await identity(token); const data = checkSave(body);
        const result = await deps.db.query<{id: string; followUpUnavailable: boolean}>(
          `select partner_deals.save_deal($1::uuid,$2,$3,$4::jsonb) as id,
            ($5::uuid is not null and not exists (
              select 1 from identity.members m
              cross join lateral partner_deals.capabilities(m.id,m.google_sub,m.email) caps
              where m.id=$5::uuid and caps.pipeline
            )) as "followUpUnavailable"`,
          [actor.userId, actor.googleSub, actor.email, JSON.stringify(data),
            data.followUpOn && data.stage !== "lost" ? data.ownerMemberId || null : null],
        );
        if (!result.rows[0]?.id) throw new Error("Missing identifier");
        return result.rows[0];
      } catch (error) { return errorFor(error); }
    },
  };
}
let pool: pg.Pool | undefined;
export function neonDealServices(): DealServices {
  const url = process.env.DATABASE_URL;
  if (!url) throw new MemberCvError(503, "Sponsor deals are not configured.");
  pool ??= new pg.Pool({ connectionString: withVerifyFullSsl(url), max: 1 });
  return createDealServices({ db: { async query<T>(sql: string, params?: unknown[]) { return { rows: (await pool!.query(sql,params)).rows as T[] }; } }, authenticate: token => neonCvServices().authenticate(token) });
}
