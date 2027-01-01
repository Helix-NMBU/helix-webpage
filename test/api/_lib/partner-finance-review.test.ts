import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createMemberAccessServices } from "../../../api/_lib/member-access-service.js";
import { createDealServices } from "../../../api/_lib/partner-deals-service.js";
import { emptySchedule } from "./empty-schedule.js";
const id=(n:number)=>`80000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const people=['manager','finance','marketing','outsider'].map((name,i)=>({userId:id(i+1),googleSub:name,email:`${name}@helixnmbu.no`,name}));
const read=(name:string)=>readFileSync(new URL(`../../../db/migrations/${name}.sql`,import.meta.url),'utf8');
let db:PGlite;
const auth=(n:number)=>async()=>people[n];
const dealService=(n:number)=>createDealServices({db,authenticate:auth(n)});
const projectService=(n:number)=>createProjectServices({db,authenticate:auth(n)});
const confirm=(n:number,deal:number)=>dealService(n).confirmWon('test',id(deal),0,true);
async function setupDeal(number:number,orgName:string,seasons:number[]){
 await db.query('insert into partner.organizations(id,name,active) values($1,$2,false)',[id(number),orgName]);
 await db.query("insert into partner_deals.deals(id,organization_id,title,stage,negotiation_notes,created_by_member_id,updated_by_member_id) values($1,$2,'Agreement','proposal','Private negotiation',$3,$3)",[id(number+1),id(number),id(1)]);
 for(const season of seasons) await db.query("insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date) values($1,$2,'cash',10000,'2026-11-01')",[id(number+1),id(season)]);
 await db.query("insert into partner_deals.deliverables(deal_id,title,owner_member_id) values($1,'Publish logo',$2)",[id(number+1),id(3)]);
}
beforeAll(async()=>{
 db=new PGlite();
 await db.exec('create schema neon_auth;create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean);create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"createdAt" timestamptz default now()); create role anon; create role authenticated; create role anonymous;');
 for(const n of ["001_member_cv","002_member_helix_role","009_platform_access_and_managed_positions","009_project_management","010_department_lead_tasks","011_task_assignees","012_project_milestones","013_project_hierarchy","014_milestone_field_updates","015_project_departments","016_fixed_departments","017_workspace_directory","020_project_start_dates","021_project_creation_milestones","018_department_homes","019_department_settings_permissions","025_workspace_space_access","026_department_access_levels","032_estimated_task_history","033_project_status","022_task_backlog_status"]) await db.exec(read(n));
 await db.exec(`create schema partner; create table partner.organizations(id uuid primary key default gen_random_uuid(),name text,active boolean);`);
 for(const p of people){
  await db.query('insert into neon_auth."user" values($1,$2,$3,true,false)',[p.userId,p.name,p.email]);
  await db.query('insert into neon_auth.account("accountId","providerId","userId") values($1,\'google\',$2)',[p.googleSub,p.userId]);
  await db.query('insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)',[p.userId,p.googleSub,p.email,p.name]);
 }
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')",[id(1)]);
 await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'lead' from project_management.departments where name='Finance'",[id(2)]);
 await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'member' from project_management.departments where name='Business & Marketing'",[id(3)]);
 for(const n of ['011_finance_core','012_finance_season_budgets','013_finance_funding','024_financials_member_role','035_partner_deals','037_partner_deal_funding','038_partner_won_handoff','039_partner_deal_funding_recovery','040_partner_stable_draft_items','041_project_current_season','083_season_schedules','042_partner_funding_hardening','043_partner_finance_review','044_partner_due_invoices','045_partner_finance_review_unlink','046_partner_agreement_changes','047_partner_invoice_history','048_partner_review_notifications','049_partner_added_items','050_partner_change_reconciliation','051_won_finance_recovery','052_partner_manual_history','053_partner_manual_review','054_partner_manual_finance_review','055_partner_manual_review_gate','093_remove_member_notifications','094_member_calendar','139_won_deals_finance_review']) await db.exec(read(n));
 await db.exec(read('101_project_module_overrides'));
 await db.exec(emptySchedule);
 await db.exec("alter table partner_deals.deals add column if not exists primary_season_id uuid");
 await db.exec(`insert into partner_deals.member_grants values('${id(2)}','finance',true),('${id(3)}','marketing',true);
 insert into finance.seasons(id,code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id) values('${id(20)}','S27','S27','2026-08-01','2027-07-31','active','${id(1)}','${id(1)}'),('${id(21)}','S28','S28','2027-08-01','2028-07-31','planning','${id(1)}','${id(1)}');
 insert into finance.settings(setting_key,setting_value,description,updated_by_member_id) values('current_season','"S27"','Current season','${id(1)}');`);
 await db.exec(read("058_partner_deal_space_access"));
 await db.exec(read("003_member_gmail"));
 await db.exec(read("100_feature_toggles"));
},60000);
afterAll(async()=>db.close());
it("reports the same sponsor permissions as the protected pages for each member", async () => {
  await db.query("insert into identity.member_roles(member_id, role_key) values ($1, 'financials')", [id(2)]);
  try {
    const cases = [
      { pipeline: true, agreements: true, financeReviews: false },
      { pipeline: false, agreements: true, financeReviews: true },
      { pipeline: false, agreements: true, financeReviews: false },
      { pipeline: false, agreements: false, financeReviews: false },
    ];
    for (const [index, expected] of cases.entries()) {
      const access = createMemberAccessServices({ db, authenticate: auth(index) });
      expect((await access.self("test")).sponsorPages).toEqual({ ...expected, directory: false, requests: false });
      const deals = dealService(index);
      const pipeline = deals.load("test", "pipeline");
      if (expected.pipeline) await expect(pipeline).resolves.toMatchObject({ canManage: true });
      else await expect(pipeline).rejects.toMatchObject({ status: 403 });
      const agreements = deals.load("test", "shared");
      if (expected.agreements) await expect(agreements).resolves.toMatchObject({ canManage: expected.pipeline });
      else await expect(agreements).rejects.toMatchObject({ status: 403 });
      const reviews = deals.financeReviewQueue("test");
      if (expected.financeReviews) await expect(reviews).resolves.toEqual([]);
      else await expect(reviews).rejects.toMatchObject({ status: 403 });
    }
  } finally {
    await db.query("delete from identity.member_roles where member_id = $1 and role_key = 'financials'", [id(2)]);
  }
});
it('allows only a requested narrow Finance review and retries the deal after linking',async()=>{
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'financials')",[id(2)]);
 await setupDeal(80,'ReviewCo',[20]);
 await db.query("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-900','ReviewCo','Owner','sponsor_cash',10000,'secured',$2,$2)",[id(20),id(1)]);
 await expect(dealService(2).financeReviewQueue('test')).rejects.toMatchObject({status:403});
 await expect(dealService(3).financeReviewQueue('test')).rejects.toMatchObject({status:403});
 expect(await dealService(1).financeReviewQueue('test')).toEqual([]);
 await expect(dealService(1).load('test','pipeline')).rejects.toMatchObject({status:403});
 await expect(dealService(1).requestFinanceReview('test',id(81),0)).rejects.toMatchObject({status:403});
 await expect(dealService(1).resolveFinanceReview('test',id(999),'link',id(1),0,null,true)).rejects.toMatchObject({status:400});
 expect(await dealService(0).requestFinanceReview('test',id(81),0)).toEqual({count:1});
 expect(await dealService(0).requestFinanceReview('test',id(81),0)).toEqual({count:1});
 expect((await db.query("select * from partner_deals.audit where deal_id=$1 and action='finance_review_requested'",[id(81)])).rows).toHaveLength(1);
 let revoked=false;
 const revokingDb={query:async<T>(sql:string,params?:unknown[])=>{const rows=(await db.query<T>(sql,params)).rows;if(!revoked&&sql.includes('finance_review_queue')){revoked=true;await db.query('update neon_auth."user" set banned=true where id=$1',[id(2)]);}return {rows};}};
 const revokedService=createDealServices({db:revokingDb,authenticate:auth(1)});
 await expect(revokedService.financeReviewQueue('test')).rejects.toMatchObject({status:403});
 await db.query('update neon_auth."user" set banned=false where id=$1',[id(2)]);
 const queue=await dealService(1).financeReviewQueue('test') as {id:string;partner:string;season:string;amountOre:string;candidates:{id:string;revision:number}[]}[];
 expect(queue).toHaveLength(1);expect(queue[0]).toMatchObject({partner:'ReviewCo',season:'S27',amountOre:'10000'});
 expect(JSON.stringify(queue)).not.toContain('Private negotiation');
 const candidate=queue[0].candidates[0];
 await expect(dealService(2).resolveFinanceReview('test',queue[0].id,'link',candidate.id,candidate.revision,null,true)).rejects.toMatchObject({status:403});
 await expect(dealService(1).resolveFinanceReview('test',queue[0].id,'link',candidate.id,candidate.revision+1,null,true)).rejects.toMatchObject({status:409});
 await dealService(1).resolveFinanceReview('test',queue[0].id,'link',candidate.id,candidate.revision,null,true);
 await dealService(1).resolveFinanceReview('test',queue[0].id,'link',candidate.id,candidate.revision,null,true);
 expect(await dealService(1).financeReviewQueue('test')).toEqual([]);
 const pipeline=await dealService(0).load('test','pipeline');
 expect(JSON.stringify(pipeline)).toContain('linked');
 await confirm(0,81);
 expect((await db.query("select * from partner_deals.task_links where deal_id=$1",[id(81)])).rows).toHaveLength(2);
});
it('allows Finance to approve a distinct record only for a requested unchanged snapshot',async()=>{
 await setupDeal(90,'SeparateCo',[20]);
 await db.query("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-901','SeparateCo','Owner','sponsor_cash',10000,'secured',$2,$2)",[id(20),id(1)]);
 await dealService(0).requestFinanceReview('test',id(91),0);
 const queue=await dealService(1).financeReviewQueue('test') as {id:string;candidates:{id:string;revision:number}[]}[];
 await expect(dealService(1).resolveFinanceReview('test',queue[0].id,'separate',null,null,[],true)).rejects.toMatchObject({status:409});
 await dealService(1).resolveFinanceReview('test',queue[0].id,'separate',null,null,queue[0].candidates,true);
 await dealService(1).resolveFinanceReview('test',queue[0].id,'separate',null,null,queue[0].candidates,true);
 await db.query("update finance.funding set revision=revision+1 where source_name='SeparateCo'");
 expect(JSON.stringify(await dealService(0).load('test','pipeline'))).toContain('stale');
 await confirm(0,91);
 expect((await db.query("select * from finance.funding where source_name='SeparateCo'")).rows).toHaveLength(1);
 const updated=await dealService(1).financeReviewQueue('test') as {id:string;candidates:{id:string;revision:number}[]}[];
 expect(updated).toHaveLength(1);
 await dealService(1).resolveFinanceReview('test',updated[0].id,'separate',null,null,updated[0].candidates,true);
 expect((await db.query("select * from finance.funding where source_name='SeparateCo'")).rows).toHaveLength(2);
});
it('invalidates changed requests and denies revoked Finance and partner-only sessions',async()=>{
 await setupDeal(100,'ChangedCo',[20]);
 await db.query("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-902','ChangedCo','Owner','sponsor_cash',10000,'secured',$2,$2)",[id(20),id(1)]);
 await dealService(0).requestFinanceReview('test',id(101),0);
 const queue=await dealService(1).financeReviewQueue('test') as {id:string;candidates:{id:string;revision:number}[]}[];
 const review=queue.find(r=>r.candidates.some(c=>c.id))!;
 await db.query('update partner_deals.contributions set amount_ore=20000 where deal_id=$1',[id(101)]);
 expect(await dealService(1).financeReviewQueue('test')).toEqual([]);
 await expect(dealService(1).resolveFinanceReview('test',review.id,'separate',null,null,review.candidates,true)).rejects.toMatchObject({status:409});
 await dealService(0).requestFinanceReview('test',id(101),0);
 expect(await dealService(1).financeReviewQueue('test')).toHaveLength(1);
 await db.query('update neon_auth."user" set banned=true where id=$1',[id(2)]);
 await expect(dealService(1).financeReviewQueue('test')).rejects.toMatchObject({status:403});
 const partnerOnly=createDealServices({db,authenticate:async()=>{throw new (await import('../../../api/_lib/member-cv-error.js')).MemberCvError(401,'Sign in');}});
 await expect(partnerOnly.financeReviewQueue('partner-otp')).rejects.toMatchObject({status:401});
});

it('lets separate Finance safely unlink a mismatched draft and resolve remaining matches',async()=>{
 await db.query('update neon_auth."user" set banned=false where id=$1',[id(2)]);
 await setupDeal(110,'MismatchCo',[20]);
 await db.query("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-903','MismatchCo','Owner','sponsor_cash',10000,'secured',$2,$2)",[id(20),id(1)]);
 await dealService(0).requestFinanceReview('test',id(111),0);
 const initial=await dealService(1).financeReviewQueue('test') as {id:string;partner:string;candidates:{id:string;revision:number}[]}[];
 const review=initial.find(r=>r.partner==='MismatchCo')!;const funding=review.candidates[0];
 await dealService(1).resolveFinanceReview('test',review.id,'link',funding.id,funding.revision,null,true);
 await db.query("update finance.funding set amount_ore=25000,revision=revision+1 where id=$1",[funding.id]);
 expect(JSON.stringify(await dealService(0).load('test','pipeline'))).toContain('stale');
 await dealService(0).requestFinanceReview('test',id(111),0);
 const list=await dealService(1).financeReviewQueue('test') as {id:string;linkedFunding:{id:string;revision:number;amountOre:string}|null;candidates:unknown[]}[];
 const mismatch=list.find(r=>r.id===review.id)!;
 expect(mismatch.linkedFunding).toMatchObject({id:funding.id,amountOre:'25000'});
 expect(JSON.stringify(mismatch)).not.toContain('Private negotiation');
 await expect(dealService(2).resolveFinanceReview('test',review.id,'unlink',funding.id,mismatch.linkedFunding!.revision,null,true)).rejects.toMatchObject({status:403});
 await expect(dealService(1).resolveFinanceReview('test',review.id,'unlink',funding.id,mismatch.linkedFunding!.revision-1,null,true)).rejects.toMatchObject({status:409});
 await dealService(1).resolveFinanceReview('test',review.id,'unlink',funding.id,mismatch.linkedFunding!.revision,null,true);
 await dealService(1).resolveFinanceReview('test',review.id,'unlink',funding.id,mismatch.linkedFunding!.revision,null,true);
 expect((await db.query('select * from finance.funding where id=$1',[funding.id])).rows).toHaveLength(1);
 expect((await db.query('select * from partner_deals.funding_links where funding_id=$1',[funding.id])).rows).toHaveLength(0);
 const after=await dealService(1).financeReviewQueue('test') as {id:string;linkedFunding:unknown;candidates:unknown[]}[];
 const remaining=after.find(r=>r.id===review.id)!;expect(remaining.linkedFunding).toBeNull();expect(remaining.candidates).toHaveLength(1);
 await dealService(1).resolveFinanceReview('test',review.id,'separate',null,null,remaining.candidates,true);
 await confirm(0,111);
 await expect(dealService(1).resolveFinanceReview('test',review.id,'unlink',funding.id,mismatch.linkedFunding!.revision,null,true)).rejects.toMatchObject({status:409});
 expect((await db.query("select * from finance.funding where source_name='MismatchCo'")).rows).toHaveLength(2);
});

it('finishes review when a rejected linked record has no remaining candidate',async()=>{
 await setupDeal(120,'RejectedCo',[20]);
 await db.query("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-904','RejectedCo','Owner','sponsor_cash',10000,'secured',$2,$2)",[id(20),id(1)]);
 await dealService(0).requestFinanceReview('test',id(121),0);
 const initial=await dealService(1).financeReviewQueue('test') as {id:string;partner:string;candidates:{id:string;revision:number}[]}[];
 const review=initial.find(r=>r.partner==='RejectedCo')!;const funding=review.candidates[0];
 await dealService(1).resolveFinanceReview('test',review.id,'link',funding.id,funding.revision,null,true);
 await db.query("update finance.funding set status='rejected',revision=revision+1 where id=$1",[funding.id]);
 await dealService(0).requestFinanceReview('test',id(121),0);
 const current=await dealService(1).financeReviewQueue('test') as {id:string;linkedFunding:{revision:number}|null}[];
 const linked=current.find(r=>r.id===review.id)!.linkedFunding!;
 await dealService(1).resolveFinanceReview('test',review.id,'unlink',funding.id,linked.revision,null,true);
 expect((await dealService(1).financeReviewQueue('test') as {id:string}[]).some(r=>r.id===review.id)).toBe(false);
 expect(JSON.stringify(await dealService(0).load('test','pipeline'))).toContain('unlinked');
 await confirm(0,121);
 expect((await db.query("select * from finance.funding where source_name='RejectedCo'")).rows).toHaveLength(2);
});

it('lets Finance resolve an existing won-deal discrepancy without seeing the pipeline',async()=>{
 await setupDeal(130,'WonReviewCo',[20]);await confirm(0,131);
 const cash=(await db.query<{id:string}>('select id from partner_deals.contributions where deal_id=$1 and kind=\'cash\'',[id(131)])).rows[0].id;
 const funding=(await db.query<{id:string}>("select funding_id as id from partner_deals.funding_links where contribution_id=$1",[cash])).rows[0].id;
 await db.query('update finance.funding set amount_ore=25000,revision=revision+1 where id=$1',[funding]);
 const revision=(await db.query<{revision:number}>('select revision from partner_deals.deals where id=$1',[id(131)])).rows[0].revision;
 await expect(dealService(1).requestFinanceReview('test',id(131),revision)).rejects.toMatchObject({status:403});
 expect(await dealService(0).requestFinanceReview('test',id(131),revision)).toEqual({count:1});
 await expect(dealService(2).financeReviewQueue('test')).rejects.toMatchObject({status:403});
 const queue=await dealService(1).financeReviewQueue('test') as {id:string;partner:string;linkedFunding:{id:string;revision:number;matchesAgreement:boolean;canUnlink:boolean}}[];
 const review=queue.find(x=>x.partner==='WonReviewCo')!;
 expect(review.linkedFunding).toMatchObject({id:funding,matchesAgreement:false,canUnlink:false});
 expect(JSON.stringify(review)).not.toContain('Private negotiation');
 await expect(dealService(1).resolveFinanceReview('test',review.id,'unlink',funding,review.linkedFunding.revision,null,true)).rejects.toMatchObject({status:409});
 expect((await db.query('select * from partner_deals.funding_links where contribution_id=$1',[cash])).rows).toHaveLength(1);
 await db.query('update finance.funding set amount_ore=10000,revision=revision+1 where id=$1',[funding]);
 const corrected=(await dealService(1).financeReviewQueue('test') as typeof queue).find(x=>x.id===review.id)!;
 expect(corrected.linkedFunding.matchesAgreement).toBe(true);
 await expect(dealService(1).resolveFinanceReview('test',review.id,'verified',funding,corrected.linkedFunding.revision-1,null,true)).rejects.toMatchObject({status:409});
 await dealService(1).resolveFinanceReview('test',review.id,'verified',funding,corrected.linkedFunding.revision,null,true);
 await dealService(1).resolveFinanceReview('test',review.id,'verified',funding,corrected.linkedFunding.revision,null,true);
 expect((await dealService(1).financeReviewQueue('test') as typeof queue).some(x=>x.id===review.id)).toBe(false);
 expect((await db.query("select * from partner_deals.audit where deal_id=$1 and action='finance_review_verified'",[id(131)])).rows).toHaveLength(1);
});

it('replaces a rejected won-deal funding link without modifying historical funding',async()=>{
 await setupDeal(140,'WonRejectedCo',[20]);await confirm(0,141);
 const cash=(await db.query<{id:string}>("select id from partner_deals.contributions where deal_id=$1 and kind='cash'",[id(141)])).rows[0].id;
 const previous=(await db.query<{id:string}>("select funding_id as id from partner_deals.funding_links where contribution_id=$1",[cash])).rows[0].id;
 await db.query("update finance.funding set status='rejected',revision=revision+1 where id=$1",[previous]);
 const revision=(await db.query<{revision:number}>('select revision from partner_deals.deals where id=$1',[id(141)])).rows[0].revision;
 await dealService(0).requestFinanceReview('test',id(141),revision);
 const review=(await dealService(1).financeReviewQueue('test') as {id:string;partner:string;linkedFunding:{id:string;revision:number;canUnlink:boolean}}[]).find(x=>x.partner==='WonRejectedCo')!;
 expect(review.linkedFunding.canUnlink).toBe(true);
 await dealService(1).resolveFinanceReview('test',review.id,'unlink',previous,review.linkedFunding.revision,null,true);
 expect((await db.query<{status:string}>('select status from finance.funding where id=$1',[previous])).rows[0].status).toBe('rejected');
 const fresh=(await db.query<{id:string;status:string}>("select f.id,f.status from partner_deals.funding_links l join finance.funding f on f.id=l.funding_id where l.contribution_id=$1",[cash])).rows[0];
 expect(fresh.id).not.toBe(previous);expect(fresh.status).toBe('secured');
});

type WonReview={id:string;partner:string;candidates:{id:string;revision:number}[];linkedFunding:{id:string;matchesAgreement:boolean}|null};
async function reviewOf(partner:string){return (await dealService(1).financeReviewQueue('test') as WonReview[]).find(item=>item.partner===partner);}
async function addFunding(ref:string,source:string,amount:number,status:string){
 return (await db.query<{id:string}>("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,$2,$3,'Owner','sponsor_cash',$4,$5,$6,$6) returning id",[id(20),ref,source,amount,status,id(1)])).rows[0].id;
}
it('wins a deal beside an application for another amount, then lets Finance use that record at the agreed amount',async()=>{
 await setupDeal(150,'AppliedCo',[20]);
 const existing=await addFunding('F-S27-905','AppliedCo',20000,'applied');
 await confirm(0,151);
 expect(JSON.stringify(await dealService(0).load('test','pipeline'))).toContain('pending');
 const review=(await reviewOf('AppliedCo'))!;
 await expect(dealService(1).resolveFinanceReview('test',review.id,'link',existing,0,null,true)).rejects.toMatchObject({status:409});
 await expect(dealService(2).resolveFinanceReview('test',review.id,'align',existing,0,null,true)).rejects.toMatchObject({status:403});
 await expect(dealService(1).resolveFinanceReview('test',review.id,'align',existing,7,null,true)).rejects.toMatchObject({status:409});
 await dealService(1).resolveFinanceReview('test',review.id,'align',existing,0,null,true);
 expect((await db.query("select f.amount_ore::text as amount,f.status from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id where f.id=$1",[existing])).rows).toEqual([{amount:'10000',status:'secured'}]);
 expect((await db.query("select field_name from finance.audit_log where entity_id=$1 and field_name in ('amount_nok','status') order by 1",[existing])).rows).toEqual([{field_name:'amount_nok'},{field_name:'status'}]);
 expect(await reviewOf('AppliedCo')).toBeUndefined();
 expect((await db.query("select * from finance.funding where source_name='AppliedCo'")).rows).toHaveLength(1);
});
it('creates the agreed funding when Finance rejects the only match after the win',async()=>{
 await setupDeal(160,'WithdrawnCo',[20]);
 const existing=await addFunding('F-S27-906','WithdrawnCo',20000,'applied');
 await confirm(0,161);
 await db.query("update finance.funding set status='rejected',revision=revision+1 where id=$1",[existing]);
 const review=(await reviewOf('WithdrawnCo'))!;
 expect(review.candidates).toEqual([]);
 await dealService(1).resolveFinanceReview('test',review.id,'separate',null,null,[],true);
 expect(await reviewOf('WithdrawnCo')).toBeUndefined();
 expect((await db.query("select f.amount_ore::text as amount,f.status from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id where f.source_name='WithdrawnCo'")).rows).toEqual([{amount:'10000',status:'secured'}]);
});
it('wins a deal whose linked funding changed and asks Finance to correct it',async()=>{
 await setupDeal(170,'DriftCo',[20]);
 const existing=await addFunding('F-S27-907','DriftCo',10000,'secured');
 await dealService(0).requestFinanceReview('test',id(171),0);
 await dealService(1).resolveFinanceReview('test',(await reviewOf('DriftCo'))!.id,'link',existing,0,null,true);
 await db.query("update finance.funding set amount_ore=25000,revision=revision+1 where id=$1",[existing]);
 await confirm(0,171);
 expect((await reviewOf('DriftCo'))!.linkedFunding).toMatchObject({id:existing,matchesAgreement:false});
 const drift=(await reviewOf('DriftCo'))!;
 await dealService(1).resolveFinanceReview('test',drift.id,'align',existing,1,null,true);
 expect(await reviewOf('DriftCo')).toBeUndefined();
 expect((await db.query("select amount_ore::text as amount from finance.funding where source_name='DriftCo'")).rows).toEqual([{amount:'10000'}]);
});
it('does not change received money or funding for a deal that is not won',async()=>{
 await setupDeal(180,'PaidCo',[20]);
 const paid=await addFunding('F-S27-908','PaidCo',20000,'received');
 await dealService(0).requestFinanceReview('test',id(181),0);
 const review=(await reviewOf('PaidCo'))!;
 await expect(dealService(1).resolveFinanceReview('test',review.id,'align',paid,0,null,true)).rejects.toMatchObject({status:409});
 await confirm(0,181);
 await expect(dealService(1).resolveFinanceReview('test',review.id,'align',paid,0,null,true)).rejects.toMatchObject({status:409});
 expect((await db.query("select amount_ore::text as amount,status from finance.funding where id=$1",[paid])).rows).toEqual([{amount:'20000',status:'received'}]);
});

it("enables the migrated directory for pipeline members only", async () => {
  await db.exec(read("089_pipeline_contacts"));
  await db.exec(read("090_partner_directory"));
  for (const index of [0, 1, 2, 3]) {
    const access = createMemberAccessServices({ db, authenticate: auth(index) });
    const { sponsorPages } = await access.self("test");
    expect(sponsorPages.directory).toBe(index === 0);
  }
});
