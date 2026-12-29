import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createDealServices } from "../../../api/_lib/partner-deals-service.js";
import { emptySchedule } from "./empty-schedule.js";
const id=(n:number)=>`81000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const people=['manager','finance','marketing','outsider'].map((name,i)=>({userId:id(i+1),googleSub:name,email:`${name}@helixnmbu.no`,name}));
const read=(name:string)=>readFileSync(new URL(`../../../db/migrations/${name}.sql`,import.meta.url),'utf8');
let db:PGlite;
const service=(n:number)=>createDealServices({db,authenticate:async()=>people[n]});
type Row=Record<string,unknown>;
const rows=async(sql:string,values:unknown[]=[])=>(await db.query<Row>(sql,values)).rows;
const one=async(sql:string,values:unknown[]=[])=>(await rows(sql,values))[0];
const seasonStatus=(season:number,status:string)=>db.query('update finance.seasons set status=$2 where id=$1',[id(season),status]);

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
 await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'lead' from project_management.departments where name='Business & Marketing'",[id(3)]);
 for(const n of ['011_finance_core','012_finance_season_budgets','013_finance_funding','024_financials_member_role','035_partner_deals','037_partner_deal_funding','038_partner_won_handoff','039_partner_deal_funding_recovery','041_project_current_season','083_season_schedules','042_partner_funding_hardening','043_partner_finance_review','044_partner_due_invoices','045_partner_finance_review_unlink','046_partner_agreement_changes','047_partner_invoice_history','048_partner_review_notifications','049_partner_added_items','050_partner_change_reconciliation','051_won_finance_recovery','052_partner_manual_history','053_partner_manual_review','054_partner_manual_finance_review','055_partner_manual_review_gate','056_partner_deal_sponsor_level','059_imported_partner_deals','060_imported_partner_finance_review','075_partner_grants','085_finance_income_receipts']) await db.exec(read(n));
 await db.exec(read('101_project_module_overrides'));
 await db.exec(emptySchedule);
 await db.exec("alter table partner_deals.deals add column if not exists primary_season_id uuid");
 await db.exec(`insert into partner_deals.member_grants values('${id(2)}','finance',true),('${id(3)}','marketing',true);
 insert into finance.seasons(id,code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id) values('${id(20)}','S27','S27','2026-08-01','2027-07-31','active','${id(1)}','${id(1)}'),('${id(21)}','S28','S28','2027-08-01','2028-07-31','planning','${id(1)}','${id(1)}');
 insert into finance.settings(setting_key,setting_value,description,updated_by_member_id) values('current_season','"S27"','Current season','${id(1)}');`);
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
 await db.exec(read("125_won_deal_corrections"));
 await db.query("insert into partner.organizations(id,name,active) values($1,'Correct Co',false)",[id(50)]);
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'financials')",[id(2)]);
},60000);
afterAll(async()=>db.close());

/** A won agreement with one invoice of 100 kr and one open deliverable. */
async function wonDeal(number:number,name:string,season=20){
 await db.query('insert into partner.organizations(id,name,active) values($1,$2,false)',[id(number),name]);
 await db.query("insert into partner_deals.deals(id,organization_id,title,stage,owner_member_id,contact_name,contact_email,created_by_member_id,updated_by_member_id) values($1,$2,'Agreement','proposal',$3,'','',$3,$3)",[id(number+1),id(number),id(1)]);
 await db.query("insert into partner_deals.contributions(id,deal_id,season_id,kind,amount_ore,invoice_date) values($1,$2,$3,'cash',10000,'2026-11-01')",[id(number+2),id(number+1),id(season)]);
 await db.query("insert into partner_deals.deliverables(id,deal_id,title,owner_member_id) values($1,$2,'Publish logo',$3)",[id(number+3),id(number+1),id(3)]);
 await service(0).confirmWon('test',id(number+1),0,true);
 return {deal:id(number+1),organization:id(number),cash:id(number+2),deliverable:id(number+3)};
}
type Won=Awaited<ReturnType<typeof wonDeal>>;
const revision=async(won:Won)=>Number((await one('select revision from partner_deals.deals where id=$1',[won.deal])).revision);
const funding=(won:Won)=>one('select f.id,f.source_name,f.status,f.revision from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id where l.contribution_id=$1',[won.cash]);
const tasks=(won:Won)=>rows('select t.title,t.partner_name,t.status,p.name project from partner_deals.task_links l join project_management.tasks t on t.id=l.task_id join project_management.projects p on p.id=t.project_id where l.deal_id=$1 order by l.kind',[won.deal]);
const terms=(won:Won,changes:Row={},details:Row={})=>({title:'Agreement',contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',
 cashChanges:[{id:won.cash,amountOre:'10000'}],inKindChanges:[],deliverableChanges:[{id:won.deliverable,title:'Publish logo',description:'',dueDate:null}],
 newCash:[],newInKind:[],newDeliverables:[],...changes,details:{organizationId:won.organization,ownerMemberId:id(1),seasonId:null,sponsorLevel:null,...details}});
const propose=async(won:Won,kind:string,data:unknown=null)=>(await service(0).recordAgreementChange('test',won.deal,await revision(won),kind,'Correct the record',data,true)).id;
const resolve=(change:string,manual=false)=>service(0).resolveAgreementChange('test',change,'Checked with Finance',true,manual);
const reviews=async(name:string)=>(await service(1).financeReviewQueue('test') as Row[]).filter(item=>item.partner===name);

describe('correcting a won deal',()=>{
 it('corrects owner, season and level without requiring linked funding',async()=>{
  const won=await wonDeal(100,'Imported Co');
  await db.query('delete from partner_deals.funding_links where contribution_id=$1',[won.cash]);
  const before=await rows('select * from finance.funding order by id');
  await resolve(await propose(won,'amendment',terms(won,{},{ownerMemberId:id(3),seasonId:id(21),sponsorLevel:'gold'})));
  expect(await one('select owner_member_id,primary_season_id,sponsor_level,revision from partner_deals.deals where id=$1',[won.deal])).toEqual({owner_member_id:id(3),primary_season_id:id(21),sponsor_level:'gold',revision:3});
  expect(await rows('select * from finance.funding order by id')).toEqual(before);
  expect(await rows("select 1 from partner_deals.audit where deal_id=$1 and action='agreement_details_corrected'",[won.deal])).toHaveLength(1);
 });
 it('still checks funding when the amendment also changes the terms',async()=>{
  const won=await wonDeal(110,'Unlinked Co');
  await db.query('delete from partner_deals.funding_links where contribution_id=$1',[won.cash]);
  const change=await propose(won,'amendment',terms(won,{cashChanges:[{id:won.cash,amountOre:'20000'}]},{sponsorLevel:'gold'}));
  await expect(resolve(change)).rejects.toMatchObject({status:409});
  expect(await one('select sponsor_level from partner_deals.deals where id=$1',[won.deal])).toEqual({sponsor_level:null});
 });
 it('moves the company only after Finance renames the funding, and relabels open work',async()=>{
  const won=await wonDeal(120,'Wrong Co');
  const logo=await one("select t.id,t.revision from partner_deals.task_links l join project_management.tasks t on t.id=l.task_id where l.deal_id=$1 and l.kind='marketing'",[won.deal]);
  await createProjectServices({db,authenticate:async()=>people[2]}).mutate('test',{action:'set_status',id:logo.id,expectedRevision:logo.revision,status:'done',blockedReason:''});
  const change=await propose(won,'amendment',terms(won,{},{organizationId:id(50)}));
  await expect(resolve(change)).rejects.toMatchObject({status:409,message:expect.stringContaining('Finance')});
  expect(await one('select organization_id from partner_deals.deals where id=$1',[won.deal])).toEqual({organization_id:won.organization});
  await db.query("update finance.funding set source_name='Correct Co',status='received',received_date='2026-11-05' where id=$1",[(await funding(won)).id]);
  const saved=await funding(won);
  await resolve(change);
  expect(await one('select organization_id from partner_deals.deals where id=$1',[won.deal])).toEqual({organization_id:id(50)});
  expect(await funding(won)).toEqual(saved);
  expect(await tasks(won)).toEqual([
   expect.objectContaining({title:'Invoice Correct Co',partner_name:'Correct Co',project:'Correct Co invoicing'}),
   expect.objectContaining({partner_name:'Wrong Co',status:'done',project:'Wrong Co partnership'}),
  ]);
 });
 it('refuses new cash with a company change, closed-season cash and invalid details',async()=>{
  const won=await wonDeal(130,'Guarded Co',21);
  const cash=[{id:id(139),seasonId:id(20),amountOre:'500',invoiceDate:'2026-12-01'}];
  await expect(propose(won,'amendment',terms(won,{newCash:cash},{organizationId:id(50)}))).rejects.toMatchObject({status:400});
  await expect(propose(won,'amendment',terms(won,{},{organizationId:id(999)}))).rejects.toMatchObject({status:400});
  await expect(propose(won,'amendment',terms(won,{},{sponsorLevel:'diamond'}))).rejects.toMatchObject({status:400});
  const change=await propose(won,'amendment',terms(won,{},{organizationId:id(50)}));
  await seasonStatus(21,'closed');
  try { await expect(resolve(change)).rejects.toMatchObject({status:409,message:expect.stringContaining('closed season')}); }
  finally { await seasonStatus(21,'planning'); }
 });
 it('keeps older clients working and denies everyone without pipeline access',async()=>{
  const won=await wonDeal(140,'Older Co');
  const {details,...old}=terms(won,{title:'Renamed'});
  await expect(service(2).recordAgreementChange('test',won.deal,1,'amendment','No access',{...old,details},true)).rejects.toMatchObject({status:403});
  const change=await propose(won,'amendment',old);
  await expect(service(2).resolveAgreementChange('test',change,'No access',true,false)).rejects.toMatchObject({status:403});
  await resolve(change);
  expect(await one('select title,organization_id from partner_deals.deals where id=$1',[won.deal])).toEqual({title:'Renamed',organization_id:won.organization});
 });
});

describe('closed-season agreements',()=>{
 it.each([['cancellation',160,'Cancelled Co'],['reopening',170,'Reopened Co']] as const)('requires Finance sign-off for a %s and preserves the records',async(kind,number,name)=>{
  const won=await wonDeal(number,name);
  if(kind==='reopening'){
   await db.query("update project_management.tasks set status='cancelled' where id in (select task_id from partner_deals.task_links where deal_id=$1)",[won.deal]);
   await db.query("update finance.funding set status='rejected' where id=$1",[(await funding(won)).id]);
   await resolve(await propose(won,'cancellation'));
  }
  await seasonStatus(20,'closed');
  try {
   const change=await propose(won,kind);
   const savedFunding=await funding(won), savedTasks=await tasks(won);
   await expect(resolve(change,true)).rejects.toMatchObject({status:409,message:expect.stringContaining("Finance review")});
   await service(0).requestFinanceReview('test',won.deal,await revision(won));
   const queue=await reviews(name);
   expect(queue).toHaveLength(1);
   await expect(resolve(change,true)).rejects.toMatchObject({status:409});
   await service(1).resolveFinanceReview('test',queue[0].id,'verified',savedFunding.id,savedFunding.revision,undefined,true);
   await expect(resolve(change,false)).rejects.toMatchObject({status:409});
   await resolve(change,true);
   expect(await funding(won)).toEqual(savedFunding);
   expect(await tasks(won)).toEqual(savedTasks);
   expect((await one('select cancelled_at from partner_deals.deals where id=$1',[won.deal])).cancelled_at===null).toBe(kind==='reopening');
   const loaded=(await service(0).load('test','pipeline')).deals.find(item=>(item as Row).id===won.deal) as {contributions:Row[]};
   expect(loaded.contributions[0]).toMatchObject({manualHandling:true,fundingNeedsReview:false});
  } finally { await seasonStatus(20,'active'); }
 });
 it('asks Finance again when the same agreement is cancelled a second time',async()=>{
  const won=await wonDeal(180,'Twice Co');
  await seasonStatus(20,'closed');
  try {
   const cancel=async()=>{
    const change=await propose(won,'cancellation');
    await expect(resolve(change,true)).rejects.toMatchObject({status:409,message:expect.stringContaining('Finance review')});
    await service(0).requestFinanceReview('test',won.deal,await revision(won));
    const [review]=await reviews('Twice Co'); const record=await funding(won);
    await service(1).resolveFinanceReview('test',review.id,'verified',record.id,record.revision,undefined,true);
    await resolve(change,true);
   };
   await cancel();
   // The funding is still secured, so reopening needs no further review.
   await resolve(await propose(won,'reopening'),true);
   await cancel();
   expect(await rows("select 1 from partner_deals.agreement_changes where deal_id=$1 and status='pending'",[won.deal])).toHaveLength(0);
  } finally { await seasonStatus(20,'active'); }
 });
});
