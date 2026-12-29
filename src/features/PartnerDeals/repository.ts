import { companyDomain, validPhone } from "./directory-fields";
import { isLocalPlatformTester } from "../MemberPlatform/local-platform-profile";
import { publishFinanceUpdate } from "../Finance/finance-events";
import { activateLocalDealBudgetLinks, ensureLocalFundingFixtures, localFundingRole } from "../Finance/funding-application-local";
import { memberSessionToken } from "../MemberCV/session";
import { localMemberHasPartnerSpace } from "../MemberPlatform/member-access-api";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { editableDeal } from "./types";
import type { CompanyNote, Deal, DealFollowUp, DealComment, DealInput, PipelineData, DirectoryRepository } from "./types";
import { addLocalWonEffects, localPipelineData, linkLocalContact, readLocalPartnerState, writeLocalPartnerState } from "./local-fixture";
export class PipelineError extends Error { constructor(message:string,public status:number,public code?:string){super(message);} }
// Drafts display the current directory entry. Signed agreements keep the recorded terms.
function currentContacts(data:PipelineData):PipelineData {
 const contacts=new Map(data.contacts?.map(contact=>[contact.id,contact]));
 if(!contacts.size)return data;
 return {...data,deals:data.deals.map(deal=>{
  const contact=deal.contactId && contacts.get(deal.contactId);
  return contact && deal.stage!=="won" && contact.organizationId===deal.organizationId
    ? {...deal,contactName:contact.name,contactEmail:contact.email} : deal;
 })};
}
export function createPipelineRepository(token?:()=>Promise<string>, request:typeof fetch=fetch):DirectoryRepository & { myFollowUps(): Promise<DealFollowUp[]> } {
 const owner={current:null as string|null};
 async function call(body?:unknown, query = "?view=pipeline"):Promise<unknown> {
  const accessToken=await (token ? token() : memberSessionToken(owner));
  const response=await request(`/api/partner-deals${body?"":query}`,{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:`Bearer ${accessToken}`,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new PipelineError(typeof data.error === "string" ? data.error : "Please try again.",response.status, typeof data.code === "string" ? data.code : undefined);
  if (body && typeof window !== "undefined") window.dispatchEvent(new Event("helix-partner-records-updated"));
  return data;
 }
 return {load:async()=>currentContacts(await call() as PipelineData),
 myFollowUps:async()=>await call(undefined, "?view=myFollowUps") as DealFollowUp[],
 comments:async dealId=>await call(undefined, "?view=comments&dealId="+encodeURIComponent(dealId)) as DealComment[],
 changeComment:async (dealId,action)=>{await call({...action,dealId});},
 companyNotes:async organizationId=>await call(undefined, "?view=companyNotes&organizationId="+encodeURIComponent(organizationId)) as CompanyNote[],
 changeCompanyNote:async (organizationId,action)=>{await call({...action,organizationId});},
 deleteRecord:async input=>{
   const result=await call({...input,action:"deleteDirectoryRecord",confirmed:true}) as {ok?:boolean};
   if(!result?.ok)throw new PipelineError("Could not confirm deletion.",503);
 },
 saveCompany:async input=>(await call({...input,action:"saveCompany"}) as {id:string}).id,
 saveContact:async input=>(await call({...input,action:"saveContact"}) as {id:string}).id,
 save:async deal=>await call({action:"saveDeal",deal}) as {id:string;followUpUnavailable?:boolean},createOrganization:async name=>(await call({action:"createOrganization",name}) as {id:string}).id,renameOrganization:async(id,expectedRevision,name)=>{await call({action:"renameOrganization",id,expectedRevision,name});},requestFinanceReview:async(dealId,expectedRevision)=>{await call({action:"requestFinanceReview",dealId,expectedRevision});},confirmWon:async(dealId,expectedRevision)=>{await call({action:"confirmWon",dealId,expectedRevision,confirmed:true});publishFinanceUpdate();}};
}
function assertLocalPipeline() {
 if ((localFundingRole() === "head_of_finance" && !isLocalPlatformTester()) || !localMemberHasPartnerSpace("pipeline")) throw new PipelineError("You do not have access to the pipeline.", 403);
}
// Every operation rechecks the dedicated signed-in loopback development mode.
const localRepository:DirectoryRepository={
 async load(){ensureLocalFundingFixtures();const data=localPipelineData();assertLocalPipeline();return currentContacts(data);},
 async comments(dealId){
   const state=readLocalPartnerState();
   assertLocalPipeline();
   return state.comments?.[dealId] ?? [];
 },
 async changeComment(dealId,action){
   const {createLocalProjectRepository}=await import("../ProjectManagement/local-repository");
   const {viewerId}=await createLocalProjectRepository().load();
   const state=readLocalPartnerState();
   assertLocalPipeline();
   if(!state.deals.some(deal=>deal.id===dealId))throw new PipelineError("This deal is no longer available.",404);
   const comments=state.comments??={};
   const thread=comments[dealId]??=[];
   if(action.action==="postComment"){
     const body=action.body.trim();
     if(!body||body.length>4000)throw new PipelineError("Enter a comment of up to 4,000 characters.",400);
     thread.push({id:crypto.randomUUID(),authorId:viewerId,body,createdAt:new Date().toISOString()});
   }else{
     const index=thread.findIndex(comment=>comment.id===action.commentId&&comment.authorId===viewerId);
     if(index<0)throw new PipelineError("This comment is unavailable or belongs to another member.",404);
     thread.splice(index,1);
   }
   writeLocalPartnerState(state);
 },
 async companyNotes(organizationId){
   const state=readLocalPartnerState();
   assertLocalPipeline();
   return state.companyNotes?.[organizationId] ?? [];
 },
 async changeCompanyNote(organizationId,action){
   const {createLocalProjectRepository}=await import("../ProjectManagement/local-repository");
   const {viewerId}=await createLocalProjectRepository().load();
   const state=readLocalPartnerState();
   assertLocalPipeline();
   if(!state.organizations.some(company=>company.id===organizationId))throw new PipelineError("This company is no longer available.",404);
   const notes=(state.companyNotes??={})[organizationId]??=[];
   if(action.action==="postCompanyNote"){
     const body=action.body.trim();
     if(!body||body.length>4000)throw new PipelineError("Enter a note of up to 4,000 characters.",400);
     notes.unshift({id:crypto.randomUUID(),authorId:viewerId,body,createdAt:new Date().toISOString()});
   }else{
     const index=notes.findIndex(note=>note.id===action.noteId&&(!note.authorId||note.authorId===viewerId));
     if(index<0)throw new PipelineError("This note is unavailable or belongs to another member.",404);
     notes.splice(index,1);
   }
   writeLocalPartnerState(state);
 },
 async deleteRecord({kind,organizationId,id,expectedRevision}){
   const state=readLocalPartnerState();
   assertLocalPipeline();
   const company=kind==="company";
   const record=company?state.organizations.find(o=>o.id===id):state.contacts?.find(c=>c.id===id);
   if(!record)return;
   if(record.revision!==expectedRevision || ("organizationId" in record?record.organizationId:record.id)!==organizationId)
     throw new PipelineError("This record changed. Review the latest details before deleting it.",409);
   const linked=company
     ? state.contacts?.some(c=>c.organizationId===id) || state.deals.some(d=>d.organizationId===id || d.contributions.some(c=>c.fundingOrganizationId===id))
     : state.deals.some(d=>d.contactId===id);
   if(linked)throw new PipelineError("This record is still linked to other records.",409);
   if(company){state.organizations=state.organizations.filter(o=>o.id!==id);delete state.companyNotes?.[id];}
   else state.contacts=state.contacts?.filter(c=>c.id!==id);
   writeLocalPartnerState(state);
 },
 async saveCompany(input){
   const state=readLocalPartnerState();
   assertLocalPipeline();
   const domain=companyDomain(input.domain),name=input.name.trim(),description=input.description.trim();
   if(!name||name.length>200||domain===null||description.length>2000)throw new PipelineError("Check the company name, website and description.",400);
   const id=input.id??crypto.randomUUID();
   if(input.id){
     const company=state.organizations.find(o=>o.id===id);
     if(!company||company.revision!==input.expectedRevision)throw new PipelineError("This company changed. Reopen it to review the latest details.",409);
     if(company.name!==name && state.deals.some(d=>d.organizationId===id&&d.stage==="won"&&d.contributions.some(c=>c.kind==="cash")))
       throw new PipelineError("This partner has linked funding. Ask Finance to reconcile it before changing the partner name.",409);
     Object.assign(company,{name,domain,description,revision:company.revision+1});
     for(const deal of state.deals)if(deal.organizationId===id)deal.organizationName=name;
   }else state.organizations.push({id,name,domain,description,revision:0});
   writeLocalPartnerState(state);
   return id;
 },
 async saveContact(input){
   const state=readLocalPartnerState();
   assertLocalPipeline();
   const {organizationId,id,expectedRevision}=input;
   const email=input.email.trim().toLowerCase(),name=input.name.trim();
   if(!state.organizations.some(c=>c.id===organizationId)||!name||name.length>160||email.length>254||!/^[^\s@]+@[^\s@]+$/.test(email))
     throw new PipelineError("Enter a company, contact name and valid email.",400);
   const fields={jobTitle:input.jobTitle?.trim(),phone:input.phone?.trim()};
   if(!validPhone(fields.phone??"")||(fields.jobTitle?.length??0)>120)throw new PipelineError("Check the job title and phone number.",400);
   if(fields.jobTitle===undefined)delete fields.jobTitle;
   if(fields.phone===undefined)delete fields.phone;
   const contacts=state.contacts??=[];
   if(contacts.some(c=>c.organizationId===organizationId&&c.email===email&&c.id!==id))
     throw new PipelineError("This company already has a contact with that email.",409);
   const contactId=id??crypto.randomUUID();
   if(id){
     const contact=contacts.find(c=>c.id===id&&c.organizationId===organizationId);
     if(!contact||contact.revision!==expectedRevision)throw new PipelineError("This contact changed. Reopen it to review the latest details.",409);
     Object.assign(contact,{...fields,name,email,revision:contact.revision+1});
   } else contacts.push({...fields,id:contactId,organizationId,name,email,revision:0});
   writeLocalPartnerState(state);
   return contactId;
 },
 async createOrganization(name){const state=readLocalPartnerState();assertLocalPipeline();const id=crypto.randomUUID();state.organizations.push({id,name:name.trim(),revision:0});writeLocalPartnerState(state);return id;},
 async renameOrganization(id,revision,name){const state=readLocalPartnerState();assertLocalPipeline();const org=state.organizations.find(o=>o.id===id);if(!org||org.revision!==revision)throw new PipelineError("This partner changed. Reload and try again.",409);if(state.deals.some(d=>d.organizationId===id&&d.stage==='won'&&d.contributions.some(c=>c.kind==='cash')))throw new PipelineError("This partner has linked funding. Ask Finance to reconcile it before changing the partner name.",409);org.name=name.trim();org.revision++;state.deals=state.deals.map(d=>d.organizationId===id?{...d,organizationName:org.name}:d);writeLocalPartnerState(state);},
 async save(input:DealInput){const state=readLocalPartnerState();assertLocalPipeline();const existing=state.deals.find(d=>d.id===input.id);if(existing&&existing.revision!==input.expectedRevision)throw new PipelineError("This deal changed. Reload and try again.",409);if(existing?.stage==='won')throw new PipelineError("This deal has been won. Reload before saving.",409);const org=state.organizations.find(o=>o.id===input.organizationId);if(!org)throw new PipelineError("Choose a partner.",400);
   const contact = state.contacts?.find(c=>c.id===input.contactId && c.organizationId===org.id);
   if(input.contactId && !contact) throw new PipelineError("This contact changed. Reopen it to review the latest details.",409);
   const dealNumber = existing?.dealNumber ?? state.deals.reduce((max,d)=>Math.max(max,d.dealNumber??0),0)+1;
   const next={...input,dealNumber,id:existing?.id??crypto.randomUUID(),organizationName:org.name,revision:existing?existing.revision+1:0,createdAt:existing?.createdAt??new Date().toISOString(),contributions:input.contributions.map(c=>({...c,invoiceDate:null,id:c.id??crypto.randomUUID()})),deliverables:input.deliverables.map(d=>({...d,id:d.id??crypto.randomUUID()}))} as Deal;
   if(input.contactId !== undefined) {
     next.contactName=contact?.name??"";
     next.contactEmail=contact?.email??"";
   } else linkLocalContact(state,next,existing);
   if(existing)state.deals[state.deals.indexOf(existing)]=next;else state.deals.push(next);writeLocalPartnerState(state);return {id:next.id};},
 async requestFinanceReview(){readLocalPartnerState();throw new PipelineError("Finance review is unavailable. Try again later.",503);},
 async confirmWon(id,revision){const state=readLocalPartnerState();assertLocalPipeline();const deal=state.deals.find(d=>d.id===id);if(!deal)throw new PipelineError("This deal is no longer available.",404);if(deal.stage==='won')return;if(deal.revision!==revision)throw new PipelineError("This deal changed. Reload and try again.",409);if(deal.stage==='lost')throw new PipelineError("Move this deal from Lost before confirming it.",400);addLocalWonEffects(state,deal);deal.stage='won';deal.wonAt=new Date().toISOString();deal.revision++;writeLocalPartnerState(state);activateLocalDealBudgetLinks(deal);}
};
function isOpenFollowUp(deal: Deal): deal is Deal & { followUpOn: string } {
  return !!deal.followUpOn && !deal.cancelledAt && deal.stage !== "won" && deal.stage !== "lost";
}

export async function loadMyFollowUps(): Promise<DealFollowUp[]> {
  if (!import.meta.env.DEV || !isLocalMemberMode()) return createPipelineRepository().myFollowUps();
  const { createLocalProjectRepository } = await import("../ProjectManagement/local-repository");
  const { viewerId } = await createLocalProjectRepository().load();
  const { deals } = await localRepository.load();
  return deals.flatMap(deal => {
    if (deal.ownerMemberId !== viewerId || !isOpenFollowUp(deal)) return [];
    const { id, title, organizationName, opportunityKind, dealNumber, revision, followUpOn } = deal;
    return [{ id, title, organizationName, opportunityKind, dealNumber, revision,
      ownerMemberId: viewerId, followUpOn, createdAt: deal.createdAt ?? "" }];
  });
}

// Use the same revision check and audit trail as clearing the date on the card.
export async function completeFollowUp(item: DealFollowUp, repo: Pick<DirectoryRepository, "load" | "save"> = pipelineRepository()) {
  const { deals } = await repo.load();
  const deal = deals.find(candidate => candidate.id === item.id);
  if (!deal || deal.ownerMemberId !== item.ownerMemberId || deal.revision !== item.revision ||
      deal.followUpOn !== item.followUpOn || !isOpenFollowUp(deal)) return false;
  await repo.save({ ...editableDeal(deal), followUpOn: null });
  return true;
}

export function pipelineRepository():DirectoryRepository{return import.meta.env.DEV && isLocalMemberMode()?localRepository:createPipelineRepository();}

export type FinanceReviewCandidate = {id:string;revision:number;reference:string;status:string;amountOre:string;expectedDate:string|null};
export type FinanceReview = {id:string;manualFunding?:boolean;partner:string;season:string;amountOre:string;candidates:FinanceReviewCandidate[];linkedFunding:(Omit<FinanceReviewCandidate,"expectedDate"> & {matchesAgreement?:boolean;canUnlink?:boolean})|null};
export interface FinanceReviewRepository { load():Promise<FinanceReview[]>; resolve(id:string, resolution:"link"|"unlink"|"separate"|"verified", fundingId?:string, expectedRevision?:number, snapshot?:FinanceReviewCandidate[]):Promise<void> }
export function financeReviewRepository():FinanceReviewRepository {
 if(import.meta.env.DEV && isLocalPlatformTester())return {
  load:async()=>(await import("./local-finance-reviews")).localFinanceReviews.load(),
  resolve:async(...args)=>(await import("./local-finance-reviews")).localFinanceReviews.resolve(...args),
 };
 const owner={current:null as string|null};
 async function request(body?:unknown) {
  const token=await memberSessionToken(owner);
  const response=await fetch(`/api/partner-deals${body?"":"?view=financeReviews"}`,{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:`Bearer ${token}`,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new PipelineError(typeof result.error === "string" ? result.error : "Please try again.",response.status);
  return result;
 }
 return {load:async()=>await request() as FinanceReview[],resolve:async(reviewId,resolution,fundingId,expectedRevision,snapshot)=>{await request({action:"resolveFinanceReview",reviewId,resolution,fundingId,expectedRevision,snapshot,confirmed:true});}};
}
