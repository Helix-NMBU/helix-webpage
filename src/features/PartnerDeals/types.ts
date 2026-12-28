export const stages = ["lead", "contacted", "discussion", "proposal", "won", "lost"] as const;
export type DealStage = typeof stages[number];
export const stageLabels: Record<DealStage,string> = { lead:"Lead", contacted:"Contacted", discussion:"In discussion", proposal:"Proposal sent", won:"Won", lost:"Lost" };
export type SponsorReceipt = { fundingId: string; revision: number; receivedDate: string | null };
export type Contribution = { id?: string; fundingOrganizationId?: string | null; retiredAt?:string|null; seasonId: string; seasonCode?: string; seasonName?: string; kind: "cash" | "product" | "service"; description: string; amountOre: string | null; invoiceDate: string | null; sponsorReceipt?: SponsorReceipt | { fundingId: null } | null };
export type Deliverable = { id?: string; retiredAt?:string|null; title: string; description: string; dueDate: string | null; ownerMemberId: string | null };
export const sponsorLevels = ["partner", "service", "bronze", "silver", "gold", "platinum", "main"] as const;
export const sponsorLevelLabels: Record<string,string> = {partner:"Partner",service:"Service",bronze:"Bronze",silver:"Silver",gold:"Gold",platinum:"Platinum",main:"Main sponsor"};
export type OpportunityKind = "deal" | "grant";
export type DealContact = { jobTitle?: string; phone?: string; id:string; organizationId:string; name:string; email:string; revision:number };
export type ContactInput = Pick<DealContact, "organizationId" | "name" | "email" | "jobTitle" | "phone"> & { id?:string; expectedRevision?:number };
export type CompanyInput = {id?:string; expectedRevision?:number; name:string; domain:string; description:string};
export type DirectoryDeletion = {kind:"company"|"contact"; organizationId:string; id:string; expectedRevision:number};
/** Imported notes have no author account. They keep the season and source document instead. */
export type CompanyNote = { id:string; authorId:string|null; importedAuthor?:string|null; season?:string|null; source?:string|null; body:string; createdAt:string };
export type CompanyNoteAction = { action:"postCompanyNote"; body:string } | { action:"deleteCompanyNote"; noteId:string };
export interface DirectoryRepository extends PipelineRepository { companyNotes(organizationId:string):Promise<CompanyNote[]>; changeCompanyNote(organizationId:string, action:CompanyNoteAction):Promise<void>; deleteRecord(input:DirectoryDeletion):Promise<void>; saveCompany(input:CompanyInput):Promise<string>; saveContact(input:ContactInput):Promise<string> }
export type DealTask = { deadline?: string | null; id: string; title: string; status: string; kind: "marketing" | "invoice" | "finance_review" | "follow_up"; deliverableId: string | null; seasonId: string | null; contributionId: string | null; canOpen: boolean };
export type DealComment = { id:string; authorId:string; body:string; createdAt:string };
export type CommentAction = { action:"postComment"; body:string } | { action:"deleteComment"; commentId:string };
/** A shared thread on one record, such as a deal or a task. */
export interface CommentRepository { comments(recordId:string):Promise<DealComment[]>; changeComment(recordId:string, action:CommentAction):Promise<void> }
export type Deal = { wonAt?:string|null; wonByMemberId?:string|null; commentCount?:number; dealNumber?:number; tasks?:DealTask[]; contactId?:string|null; opportunityKind?: OpportunityKind; id: string; organizationId: string; organizationName: string; title: string; stage: DealStage; ownerMemberId: string | null; seasonId?: string | null; sponsorLevel?: string | null; probability?: number | null; followUpOn?: string | null; createdAt?: string; contactName: string; contactEmail: string; startsOn: string | null; endsOn: string | null; agreementLink: string; negotiationNotes: string; partnerNotes?: string; revision: number; cancelledAt?:string|null; financeReviews?: {contributionId:string;status:"pending"|"linked"|"separate"|"unlinked"|"stale"}[]; contributions: Contribution[]; deliverables: Deliverable[] };
export type DealFollowUp = Pick<Deal, "id" | "title" | "organizationName" | "opportunityKind" | "dealNumber" | "revision"> & {
  ownerMemberId: string;
  followUpOn: string;
  createdAt: string;
};
export type DealInput = Omit<Deal,"wonAt" | "wonByMemberId" | "commentCount" | "dealNumber" | "tasks" | "organizationName" | "id" | "revision" | "stage" | "createdAt"> & { id?:string; expectedRevision?:number; stage: Exclude<DealStage,"won"> };
export type Organization = { domain?:string; description?:string; id:string; name:string; revision:number };
export type Season = { id:string; code:string; name:string; startDate:string; endDate:string; status:string };
export type PipelineData = { contacts?: DealContact[]; canManage:boolean; canReviewFunding?:boolean; deals:Deal[]; organizations:Organization[]; seasons:Season[] };
export interface PipelineRepository {
 comments(dealId:string):Promise<DealComment[]>;
 changeComment(dealId:string, action:CommentAction):Promise<void>;
 load(): Promise<PipelineData>; save(deal:DealInput):Promise<{id:string;followUpUnavailable?:boolean}|void>; createOrganization(name:string):Promise<string>; renameOrganization(id:string,revision:number,name:string):Promise<void>; requestFinanceReview(id:string,revision:number):Promise<void>; confirmWon(id:string,revision:number):Promise<void>; }
export function editableDeal(deal:Deal, stage:Exclude<DealStage,"won"> = deal.stage === "won" ? "lead" : deal.stage):DealInput {
 const { id,revision,commentCount: _comments,dealNumber: _number,tasks: _tasks,contactId,organizationName: _name,createdAt: _created,wonAt: _wonAt,wonByMemberId: _wonBy,financeReviews: _reviews,cancelledAt: _cancelled, ...rest } = deal;
 return {...rest,...(contactId ? {contactId} : {}),id,expectedRevision:revision,stage,contributions:rest.contributions.map(({id,seasonId,kind,description,amountOre})=>({id,seasonId,kind,description,amountOre,invoiceDate:null})),deliverables:rest.deliverables.map(({id,title,description,dueDate,ownerMemberId})=>({id,title,description,dueDate,ownerMemberId}))};
}
