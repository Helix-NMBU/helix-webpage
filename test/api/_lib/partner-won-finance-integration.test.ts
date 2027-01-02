import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createDealServices } from "../../../api/_lib/partner-deals-service.js";
import { applyFundingMutation } from "../../../api/_lib/finance-funding.js";
import { loadSeasonMoneyFlow } from "../../../api/_lib/season-money-flow.js";
import { loadWonIncome } from "../../../api/_lib/finance-income-read.js";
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
 for(const n of ['011_finance_core','012_finance_season_budgets','013_finance_funding','024_financials_member_role','035_partner_deals','037_partner_deal_funding','038_partner_won_handoff','039_partner_deal_funding_recovery','041_project_current_season','083_season_schedules','042_partner_funding_hardening','043_partner_finance_review','044_partner_due_invoices','045_partner_finance_review_unlink','046_partner_agreement_changes','047_partner_invoice_history','048_partner_review_notifications','049_partner_added_items','050_partner_change_reconciliation','051_won_finance_recovery','052_partner_manual_history','053_partner_manual_review','054_partner_manual_finance_review','055_partner_manual_review_gate','056_partner_deal_sponsor_level','059_imported_partner_deals','060_imported_partner_finance_review','075_partner_grants','085_finance_income_receipts','139_won_deals_finance_review']) await db.exec(read(n));
 await db.exec(read('101_project_module_overrides'));
 await db.exec(emptySchedule);
 await db.exec("alter table partner_deals.deals add column if not exists primary_season_id uuid");
 await db.exec(`insert into partner_deals.member_grants values('${id(2)}','finance',true),('${id(3)}','marketing',true);
 insert into finance.seasons(id,code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id) values('${id(20)}','S27','S27','2026-08-01','2027-07-31','active','${id(1)}','${id(1)}'),('${id(21)}','S28','S28','2027-08-01','2028-07-31','planning','${id(1)}','${id(1)}');
 insert into finance.settings(setting_key,setting_value,description,updated_by_member_id) values('current_season','"S27"','Current season','${id(1)}');`);
},60000);
afterAll(async()=>db.close());
it('confirms once with real secured funding, audited season links and department-scoped tasks',async()=>{
 await setupDeal(30,'Acme',[20,21]);
 await db.query("insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,description) values($1,$2,'product',12345,'Parts')",[id(31),id(20)]);
 await expect(confirm(2,31)).rejects.toMatchObject({status:403});
 await confirm(0,31); await confirm(0,31);
 const funding=await db.query<{status:string; funding_type:string; received_date:string|null}>('select status,funding_type,received_date from finance.funding order by public_ref');
 expect(funding.rows).toEqual([{status:'secured',funding_type:'sponsor_cash',received_date:null},{status:'secured',funding_type:'sponsor_cash',received_date:null}]);
 expect((await db.query('select * from partner_deals.funding_links')).rows).toHaveLength(2);
 expect((await db.query("select * from finance.audit_log where entity='funding'")).rows.length).toBeGreaterThan(0);
 expect((await db.query('select * from partner_deals.task_links where deal_id=$1',[id(31)])).rows).toHaveLength(2);
 expect((await db.query("select * from partner_deals.audit where deal_id=$1 and action='won'",[id(31)])).rows).toHaveLength(1);
 const marketing=await dealService(2).load('test','shared'); expect(marketing.deals).toHaveLength(1);expect(JSON.stringify(marketing)).not.toContain('Private negotiation');
 await expect(dealService(2).load('test','pipeline')).rejects.toMatchObject({status:403});
 await expect(dealService(3).load('test','shared')).rejects.toMatchObject({status:403});
 const links=(await db.query<{kind:string;task_id:string}>('select kind,task_id from partner_deals.task_links where deal_id=$1',[id(31)])).rows;
 const invoice=links.find(x=>x.kind==='invoice')!.task_id, logo=links.find(x=>x.kind==='marketing')!.task_id;
 expect((await projectService(1).load('test')).tasks.some(t=>t.id===invoice)).toBe(true);
 expect((await projectService(2).load('test')).tasks.some(t=>t.id===invoice)).toBe(false);
 expect((await projectService(2).load('test')).tasks.some(t=>t.id===logo)).toBe(true);
 await projectService(1).mutate('test',{action:'set_status',id:invoice,expectedRevision:1,status:'in_progress',blockedReason:''});
 await projectService(2).mutate('test',{action:'set_status',id:logo,expectedRevision:1,status:'done',blockedReason:''});
});
it('wins the deal and leaves a possible duplicate for Finance to link',async()=>{
 await setupDeal(40,'DuplicateCo',[20]);
 await db.query("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-998','DuplicateCo','Owner','sponsor_cash',10000,'secured',$2,$2)",[id(20),id(1)]);
 const before=(await db.query('select * from finance.funding')).rows.length;
 const counter=async()=>(await db.query("select * from finance.reference_counters order by counter_key")).rows;
 const references=await counter();
 await confirm(0,41); await confirm(0,41);
 expect((await db.query('select * from finance.funding')).rows).toHaveLength(before);
 expect(await counter()).toEqual(references);
 expect((await db.query<{stage:string}>('select stage from partner_deals.deals where id=$1',[id(41)])).rows[0].stage).toBe('won');
 expect((await db.query('select * from partner_deals.task_links where deal_id=$1',[id(41)])).rows).toHaveLength(2);
 expect((await db.query("select * from partner_deals.audit where deal_id=$1 and action='finance_review_requested'",[id(41)])).rows).toHaveLength(1);
 const existing=(await db.query<{id:string}>("select id from finance.funding where public_ref='F-S27-998'")).rows[0].id;
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'financials')",[id(1)]);
 const [review]=await dealService(0).financeReviewQueue('test') as {id:string;partner:string;candidates:{id:string}[]}[];
 expect(review).toMatchObject({opportunityKind:'deal',partner:'DuplicateCo',candidates:[{id:existing}]});
 await dealService(0).resolveFinanceReview('test',review.id,'link',existing,0,null,true);
 expect(await dealService(0).financeReviewQueue('test')).toEqual([]);
 expect((await db.query('select * from finance.funding')).rows).toHaveLength(before);
 const pipeline = await dealService(0).load('test','pipeline');
 expect(pipeline.deals).toEqual(expect.arrayContaining([
  expect.objectContaining({id:id(41),contributions:[expect.objectContaining({sponsorReceipt:{fundingId:existing,revision:0,receivedDate:null}})]}),
  expect.objectContaining({id:id(31),contributions:expect.arrayContaining([expect.objectContaining({seasonCode:"S28",sponsorReceipt:null})])}),
 ]));
 const payment = { action:"editFunding", requestId:id(501), fundingId:existing, expectedRevision:0, patch:{status:"received",receivedDate:"2026-11-01"} };
 await applyFundingMutation(db,id(1),payment,false);
 await applyFundingMutation(db,id(1),payment,false);
 expect(await loadSeasonMoneyFlow(db,"S27")).toMatchObject({moneyInNok:"100.00",months:expect.arrayContaining([{month:"2026-11",moneyInNok:"100.00",moneyOutNok:"0.00"}])});
 expect((await dealService(0).load('test','pipeline')).deals).toEqual(expect.arrayContaining([
  expect.objectContaining({id:id(41),contributions:[expect.objectContaining({sponsorReceipt:{fundingId:existing,revision:1,receivedDate:"2026-11-01"}})]}),
 ]));
 await applyFundingMutation(db,id(1),{...payment,requestId:id(502),expectedRevision:1,patch:{status:"received",receivedDate:"2026-10-30"}},false);
 expect(await loadSeasonMoneyFlow(db,"S27")).toMatchObject({moneyInNok:"100.00",months:expect.arrayContaining([
  {month:"2026-10",moneyInNok:"100.00",moneyOutNok:"0.00"},
  {month:"2026-11",moneyInNok:"0.00",moneyOutNok:"0.00"},
 ])});
});
it('marks won income that may already be received until Finance resolves the review',async()=>{
 const income=async(deal:number)=>(await loadWonIncome(db.query.bind(db),'S27')).find(row=>row.dealId===id(deal));
 for(const [number,status,resolution] of [[200,'received','link'],[210,'received','separate'],[220,'secured',null]] as const){
  await setupDeal(number,`Paid ${number}`,[20]);
  const funding=(await db.query<{id:string}>("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,received_date,created_by_member_id,updated_by_member_id) values($1,$2,$3,'Owner','sponsor_cash',10000,$4,$5,$6,$6) returning id",[id(20),`F-S27-${number}`,`Paid ${number}`,status,status==='received'?'2026-11-01':null,id(1)])).rows[0].id;
  await confirm(0,number+1);
  expect(await income(number+1)).toMatchObject({fundingId:null,mayBeReceived:status==='received'});
  if(!resolution)continue;
  const review=(await dealService(0).financeReviewQueue('test') as {id:string;partner:string;candidates:unknown[]}[]).find(item=>item.partner===`Paid ${number}`)!;
  await dealService(0).resolveFinanceReview('test',review.id,resolution,resolution==='link'?funding:null,resolution==='link'?0:null,review.candidates,true);
  expect(await income(number+1)).toMatchObject({fundingId:resolution==='link'?funding:expect.any(String),mayBeReceived:false});
 }
});
it('rolls back earlier season effects if a later deal season is closed',async()=>{
 await setupDeal(50,'ClosedCo',[20,21]);
 await db.query("update finance.seasons set status='closed' where id=$1",[id(21)]);
 const before=(await db.query('select * from finance.funding')).rows.length;
 await expect(confirm(0,51)).rejects.toMatchObject({status:409});
 expect((await db.query('select * from finance.funding')).rows).toHaveLength(before);
 expect((await db.query('select * from partner_deals.task_links where deal_id=$1',[id(51)])).rows).toHaveLength(0);
 expect((await db.query("select l.* from partner_deals.funding_links l join partner_deals.contributions c on c.id=l.contribution_id where c.deal_id=$1",[id(51)])).rows).toHaveLength(0);
 expect((await db.query<{stage:string}>('select stage from partner_deals.deals where id=$1',[id(51)])).rows[0].stage).toBe('proposal');
});
it('rolls back funding when task creation fails after funding was inserted',async()=>{
 await setupDeal(60,'TaskFailCo',[20]);
 const before=(await db.query('select * from finance.funding')).rows.length;
 await db.exec(`create function project_management.test_reject_invoice() returns trigger language plpgsql as $$ begin if new.kind='task' and new.category='operations' then raise exception 'test_invoice_write_failed'; end if; return new; end $$;
 create trigger test_reject_invoice before insert on project_management.tasks for each row execute function project_management.test_reject_invoice();`);
 await expect(confirm(0,61)).rejects.toMatchObject({status:503});
 expect((await db.query('select * from finance.funding')).rows).toHaveLength(before);
 expect((await db.query('select * from partner_deals.task_links where deal_id=$1',[id(61)])).rows).toHaveLength(0);
 expect((await db.query("select l.* from partner_deals.funding_links l join partner_deals.contributions c on c.id=l.contribution_id where c.deal_id=$1",[id(61)])).rows).toHaveLength(0);
 expect((await db.query<{stage:string}>('select stage from partner_deals.deals where id=$1',[id(61)])).rows[0].stage).toBe('proposal');
 await db.exec('drop trigger test_reject_invoice on project_management.tasks; drop function project_management.test_reject_invoice();');
 await confirm(0,61);
 expect((await db.query('select * from partner_deals.task_links where deal_id=$1',[id(61)])).rows).toHaveLength(2);
});


it('provisions a future season without changing the active setting and denies non-admins',async()=>{
 await expect(db.query("select finance.provision_future_season($1,'S29','S29','2028-08-01','2029-07-31')",[id(2)])).rejects.toThrow('deal_operator_forbidden');
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'platform_administrator')",[id(1)]);
 const future=await db.query<{id:string}>("select finance.provision_future_season($1,'S29','S29','2028-08-01','2029-07-31') as id",[id(1)]);
 const again=await db.query<{id:string}>("select finance.provision_future_season($1,'S29','S29','2028-08-01','2029-07-31') as id",[id(1)]);
 expect(future.rows[0].id).toBe(again.rows[0].id);
 expect((await db.query<{code:string}>("select setting_value #>> '{}' as code from finance.settings where setting_key='current_season'")).rows[0].code).toBe('S27');
 await expect(db.query("select finance.provision_future_season($1,'S29','S29','2028-09-01','2029-07-31')",[id(1)])).rejects.toThrow('finance:SEASON_CONFLICT');
 await expect(db.query("select finance.provision_future_season($1,'S30','S30','2029-01-01','2030-07-31')",[id(1)])).rejects.toThrow('finance:SEASON_OVERLAP');
 await expect(db.query("insert into finance.seasons(code,name,start_date,end_date,created_by_member_id,updated_by_member_id) values('S30','S30','2029-01-01','2030-07-31',$1,$1)",[id(1)])).rejects.toMatchObject({code:'23P01'});
});

it('reports a due invoice blocked by a pending amendment, then catches up after resolution',async()=>{
 await setupDeal(160,'PendingInvoiceCo',[20]);
 await db.query("update partner_deals.deals set stage='won',won_at=now(),won_by_member_id=$2 where id=$1",[id(161),id(1)]);
 const contribution=(await db.query<{id:string}>("select id from partner_deals.contributions where deal_id=$1 and kind='cash'",[id(161)])).rows[0].id;
 await db.query('select partner_deals.attach_one_cash($1,$2,$3)',[id(1),id(161),contribution]);
 const change=(await db.query<{id:string}>("insert into partner_deals.agreement_changes(deal_id,kind,reason,before_terms,proposed_terms,created_by) values($1,'amendment','Review','{}','{}',$2) returning id",[id(161),id(1)])).rows[0].id;
 const blocked=(await db.query<{r:{created:number;failed:number;failures:{contributionId:string;code:string}[]}}>("select partner_deals.materialize_invoices_on('2027-01-01') r")).rows[0].r;
 expect(blocked.failures).toEqual(expect.arrayContaining([expect.objectContaining({contributionId:contribution,code:'agreement_change_pending'})]));expect(blocked.failed).toBeGreaterThan(0);
 expect((await db.query('select * from partner_deals.task_links where contribution_id=$1',[contribution])).rows).toHaveLength(0);
 await db.query("update partner_deals.agreement_changes set status='resolved',resolved_by=$2,resolved_at=now(),resolution_note='Reviewed' where id=$1",[change,id(1)]);
 const result=(await db.query<{r:{created:number;failed:number}}>("select partner_deals.materialize_invoices_on('2027-01-02') r")).rows[0].r;
 expect(result.created).toBeGreaterThan(0);
 expect((await db.query('select * from partner_deals.task_links where contribution_id=$1',[contribution])).rows).toHaveLength(1);
});

it("links imported Won cash to an existing funding record before recording payment", async () => {
 await setupDeal(180, "ImportedCo", [20]);
 await db.query("update partner_deals.deals set stage='won',won_at=now(),won_by_member_id=$2 where id=$1", [id(181), id(1)]);
 const service = dealService(0);
 const receipt = async () => (await service.load("test", "pipeline")).deals.find(deal => (deal as { id: string }).id === id(181));
 expect(await receipt()).toMatchObject({ contributions: [{ sponsorReceipt: { fundingId: null } }] });
 await expect(service.requestFinanceReview("test", id(181), 0)).rejects.toMatchObject({ code: "funding_no_matches" });
 const { rows: [funding] } = await db.query<{ id: string }>(
  "insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-997','ImportedCo','Owner','sponsor_cash',10000,'secured',$2,$2) returning id",
  [id(20), id(1)],
 );
 await service.requestFinanceReview("test", id(181), 0);
 const { rows: [review] } = await db.query<{ id: string }>(
  "select r.id from partner_deals.finance_reviews r join partner_deals.contributions c on c.id=r.contribution_id where c.deal_id=$1", [id(181)],
 );
 await service.resolveFinanceReview("test", review.id, "link", funding.id, 0, undefined, true);
 expect(await receipt()).toMatchObject({ contributions: [{ sponsorReceipt: { fundingId: funding.id, revision: 0, receivedDate: null } }] });
});

it('attaches only added cash when an earlier funded season is closed',async()=>{
 await db.query("update finance.seasons set status='planning' where id=$1",[id(21)]);
 await setupDeal(170,'PastSeasonCo',[20]);await confirm(0,171);
 const old=(await db.query<{id:string;status:string}>("select f.id,f.status from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id join partner_deals.contributions c on c.id=l.contribution_id where c.deal_id=$1",[id(171)])).rows[0];
 await db.query("update finance.seasons set status='closed' where id=$1",[id(20)]);
 const change=(await db.query<{id:string}>("insert into partner_deals.agreement_changes(deal_id,kind,reason,before_terms,proposed_terms,created_by) values($1,'amendment','Add next season','{}','{}',$2) returning id",[id(171),id(1)])).rows[0].id;
 const added=(await db.query<{id:string}>("insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date,pending_change_id) values($1,$2,'cash',20000,'2027-11-01',$3) returning id",[id(171),id(21),change])).rows[0].id;
 await db.query('select partner_deals.attach_change_funding($1,$2,$3)',[id(1),id(171),change]);
 await db.query('select partner_deals.attach_change_funding($1,$2,$3)',[id(1),id(171),change]);
 expect((await db.query('select * from partner_deals.funding_links where contribution_id=$1',[added])).rows).toHaveLength(1);
 expect((await db.query<{status:string}>('select status from finance.funding where id=$1',[old.id])).rows[0].status).toBe(old.status);
});

it('persists and awards grants without invoice dates or invoice tasks, including scheduler retries',async()=>{
 await db.query("update finance.seasons set status='active' where id=$1",[id(20)]);
 await db.query("update finance.settings set setting_value='\"S27\"' where setting_key='current_season'");
 const service=dealService(0);
 const {id:organizationId}=await service.createOrganization('test','NU grant award');
 const {id:grantId}=await service.save('test',{opportunityKind:'grant',organizationId,title:'NU research award',stage:'proposal',ownerMemberId:id(1),contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',negotiationNotes:'',contributions:[{seasonId:id(20),kind:'cash',amountOre:'5000000',invoiceDate:null}],deliverables:[]});
 await expect(dealService(3).confirmWon('test',grantId,0,true)).rejects.toMatchObject({status:403});
 await service.confirmWon('test',grantId,0,true); await service.confirmWon('test',grantId,0,true);
 expect((await service.load('test','pipeline')).deals.find(value=>(value as {id:string}).id===grantId)).toMatchObject({opportunityKind:'grant',stage:'won'});
 const linked=(await db.query<{funding_type:string;status:string}>("select f.funding_type,f.status from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id join partner_deals.contributions c on c.id=l.contribution_id where c.deal_id=$1",[grantId])).rows;
 expect(linked).toEqual([{funding_type:'grant',status:'secured'}]);
 await db.query("select partner_deals.materialize_invoices_on('2026-11-22')");
 await db.query("select partner_deals.materialize_invoices_on('2026-11-22')");
 expect((await db.query("select * from partner_deals.task_links where deal_id=$1 and kind in ('invoice','finance_review')",[grantId])).rows).toHaveLength(0);
 expect((await db.query("select * from project_management.projects where name='NU grant award invoicing'")).rows).toHaveLength(0);
 await expect(service.save('test',{id:grantId,expectedRevision:1,opportunityKind:'deal',organizationId,title:'Changed',stage:'proposal',ownerMemberId:id(1),contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',negotiationNotes:'',contributions:[],deliverables:[]})).rejects.toMatchObject({status:409});
});

it('never compares a deal with a grant from the same organization',async()=>{
 const service=dealService(0);
 const {id:organizationId}=await service.createOrganization('test','Both kinds');
 await db.query("insert into finance.funding(season_id,public_ref,source_name,owner_name,funding_type,amount_ore,status,created_by_member_id,updated_by_member_id) values($1,'F-S27-996','Both kinds','Owner','grant',500000,'applied',$2,$2)",[id(20),id(1)]);
 const draft={organizationId,stage:'proposal',ownerMemberId:id(1),contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',negotiationNotes:'',contributions:[{seasonId:id(20),kind:'cash',amountOre:'500000',invoiceDate:null}],deliverables:[]};
 const sponsor=await service.save('test',{...draft,opportunityKind:'deal',title:'Sponsorship'});
 await db.query("update partner_deals.contributions set invoice_date='2026-11-01' where deal_id=$1",[sponsor.id]);
 await service.confirmWon('test',sponsor.id,0,true);
 const reviews=async()=>(await service.financeReviewQueue('test') as {partner:string;opportunityKind:string}[]).filter(item=>item.partner==='Both kinds');
 expect(await reviews()).toEqual([]);
 const grant=await service.save('test',{...draft,opportunityKind:'grant',title:'Research grant'});
 await service.confirmWon('test',grant.id,0,true);
 expect(await reviews()).toMatchObject([{opportunityKind:'grant',candidates:[{reference:'F-S27-996'}]}]);
});

it('adds current-season grant funding through a reviewed amendment without materializing invoice work',async()=>{
 const service=dealService(0);
 const {id:organizationId}=await service.createOrganization('test','Research programme');
 const {id:grantId}=await service.save('test',{opportunityKind:'grant',organizationId,title:'Research programme award',stage:'proposal',ownerMemberId:id(1),contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',negotiationNotes:'',contributions:[],deliverables:[]});
 await service.confirmWon('test',grantId,0,true);
 const terms={title:'Research programme award',contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',cashChanges:[],inKindChanges:[],deliverableChanges:[],newCash:[{id:id(990),seasonId:id(20),amountOre:'100000',invoiceDate:''}],newInKind:[],newDeliverables:[]};
 const change=await service.recordAgreementChange('test',grantId,1,'amendment','Add the funding award',terms,true);
 await service.resolveAgreementChange('test',change.id,'Reviewed award',true,false);
 const rows=(await db.query<{funding_type:string}>("select f.funding_type from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id where l.contribution_id=$1",[id(990)])).rows;
 expect(rows).toEqual([{funding_type:'grant'}]);
 expect((await db.query("select * from partner_deals.task_links where deal_id=$1 and kind='invoice'",[grantId])).rows).toHaveLength(0);
 await db.query("select partner_deals.materialize_invoices_on('2026-11-22')");
 expect((await db.query("select * from partner_deals.task_links where deal_id=$1 and kind='invoice'",[grantId])).rows).toHaveLength(0);
});

describe("current partner project handoff", () => {
beforeAll(async () => {
 // This fixture omits the project budget module. Mirror 082's delegation around the real handoff.
 await db.exec(read("078_partner_invoice_progress"));
 await db.exec(`
   alter function partner_deals.confirm_won(uuid,text,text,uuid,integer) rename to confirm_won_before_budget_links;
   create function partner_deals.confirm_won(uuid,text,text,uuid,integer) returns uuid language sql as $$
     select partner_deals.confirm_won_before_budget_links($1,$2,$3,$4,$5)
   $$;
   alter table project_management.projects add column if not exists lead_ids uuid[];
 `);
 await db.exec(read("088_partner_project_leads"));
 await db.exec(read("097_invoice_on_send"));
 await db.exec(read("029_pending_members_multiple_leads"));
 await db.exec(read("098_pending_marketing_project_leads"));
});

it("hands an undated invoice to Finance once and shows only the recorded sent date", async () => {
 const service=dealService(0);
 const {id:organizationId}=await service.createOrganization("test","Undated sponsor");
 const {id:dealId}=await service.save("test",{opportunityKind:"deal",organizationId,title:"Undated sponsor",stage:"proposal",seasonId:id(20),ownerMemberId:id(1),contactName:"",contactEmail:"",startsOn:null,endsOn:null,agreementLink:"",negotiationNotes:"",contributions:[{seasonId:id(20),kind:"cash",amountOre:"120000",invoiceDate:null}],deliverables:[]});
 await service.confirmWon("test",dealId,0,true);
 await service.confirmWon("test",dealId,0,true);
 const tasks=(await db.query<{id:string;deadline:string|null;contribution_id:string}>(`select t.id,t.deadline,l.contribution_id from project_management.tasks t
   join partner_deals.task_links l on l.task_id=t.id where l.deal_id=$1 and l.kind='invoice'`,[dealId])).rows;
 expect(tasks).toHaveLength(1);
 expect(tasks[0].deadline).toBeNull();
 const agreement=async()=>(await service.load("test","shared")).deals.find(item=>(item as {id:string}).id===dealId);
 expect(await agreement()).toMatchObject({stage:"won",contributions:[{invoiceDate:null}]});
 const finance=dealService(1);
 const taskId=tasks[0].id;
 const initial=await finance.invoiceProgress("test",taskId);
 expect(initial).toMatchObject({sentDate:null,canRecordSent:true});
 await finance.saveInvoiceProgress("test",{taskId,expectedRevision:initial!.revision,fundingRevision:initial!.fundingRevision,sentDate:"2025-09-16",receivedDate:null});
 expect(await agreement()).toMatchObject({contributions:[{invoiceDate:"2025-09-16"}]});
 const terms = {
   title:"Undated sponsor",contactName:"",contactEmail:"",startsOn:null,endsOn:null,
   agreementLink:"https://example.com/agreement",
   cashChanges:[{id:tasks[0].contribution_id,amountOre:"120000"}],
   inKindChanges:[],deliverableChanges:[],newCash:[],newInKind:[],newDeliverables:[],
 };
 const change = await service.recordAgreementChange("test",dealId,1,"amendment","Add agreement link",terms,true);
 await service.resolveAgreementChange("test",change.id,"Checked the updated link",true,false);
 expect(await agreement()).toMatchObject({agreementLink:terms.agreementLink,contributions:[{invoiceDate:"2025-09-16"}]});
});

it("shows unassigned deliverables to Marketing before its lead signs in", async () => {
 const pending = id(902);
 await db.query("insert into identity.members(id,email,full_name,verified_at) values($1,'pending@helixnmbu.no','Pending lead',null)",[pending]);
 await db.query(`insert into project_management.department_members(department_id,member_id,access_level)
   select id,$1,'lead' from project_management.departments where name='Business & Marketing' and season='S27'`,[pending]);
 await setupDeal(910,'Pending lead sponsor',[20]);
 await db.query('update partner_deals.deliverables set owner_member_id=null where deal_id=$1',[id(911)]);
 await confirm(0,911);
 await confirm(0,911);
 const tasks = (await db.query<{task_id:string;lead_ids:string[];departments:string[];assignee:string|null}>(`
   select l.task_id,p.lead_ids,p.departments,a.member_id assignee from partner_deals.task_links l
   join project_management.tasks t on t.id=l.task_id and t.kind='task'
   join project_management.projects p on p.id=t.project_id
   left join project_management.task_assignees a on a.task_id=t.id
   where l.deal_id=$1 and l.kind='marketing'`,[id(911)])).rows;
 expect(tasks).toEqual([{task_id:expect.any(String),lead_ids:[pending],departments:['Business & Marketing'],assignee:null}]);
 expect((await projectService(2).load('test')).tasks.some(t=>t.id===tasks[0].task_id)).toBe(true);
 expect((await projectService(1).load('test')).tasks.some(t=>t.id===tasks[0].task_id)).toBe(false);
 await expect(db.query("select partner_deals.confirm_won($1,null,'pending@helixnmbu.no',$2,0)",[pending,id(911)])).rejects.toThrow("deal_forbidden");
});
});
