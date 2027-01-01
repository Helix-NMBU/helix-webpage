import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createDealServices } from "../../../api/_lib/partner-deals-service.js";
import { applyFundingMutation } from "../../../api/_lib/finance-funding.js";
import { loadSeasonMoneyFlow } from "../../../api/_lib/season-money-flow.js";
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
 for(const n of ['011_finance_core','012_finance_season_budgets','013_finance_funding','024_financials_member_role','035_partner_deals','037_partner_deal_funding','038_partner_won_handoff','039_partner_deal_funding_recovery','041_project_current_season','083_season_schedules','042_partner_funding_hardening','043_partner_finance_review','044_partner_due_invoices','045_partner_finance_review_unlink','046_partner_agreement_changes','047_partner_invoice_history','048_partner_review_notifications','049_partner_added_items','050_partner_change_reconciliation','051_won_finance_recovery','052_partner_manual_history','053_partner_manual_review','054_partner_manual_finance_review','055_partner_manual_review_gate','078_partner_invoice_progress','085_finance_income_receipts','093_remove_member_notifications','094_member_calendar','139_won_deals_finance_review']) await db.exec(read(n));
 await db.exec(read('101_project_module_overrides'));
 await db.exec(emptySchedule);
 await db.exec("alter table partner_deals.deals add column if not exists primary_season_id uuid");
 await db.exec(`insert into partner_deals.member_grants values('${id(2)}','finance',true),('${id(3)}','marketing',true);
 insert into finance.seasons(id,code,name,start_date,end_date,status,created_by_member_id,updated_by_member_id) values('${id(20)}','S27','S27','2026-08-01','2027-07-31','active','${id(1)}','${id(1)}'),('${id(21)}','S28','S28','2027-08-01','2028-07-31','planning','${id(1)}','${id(1)}');
 insert into finance.settings(setting_key,setting_value,description,updated_by_member_id) values('current_season','"S27"','Current season','${id(1)}');`);
},60000);
afterAll(async()=>db.close());

async function won(number:number) {
 await setupDeal(number,`Payer ${number}`,[20]);
 await confirm(0,number+1);
 return (await db.query<{contribution:string;funding:string;task:string}>("select l.contribution_id contribution,fl.funding_id funding,l.task_id task from partner_deals.task_links l join partner_deals.funding_links fl on fl.contribution_id=l.contribution_id where l.deal_id=$1 and l.kind='invoice'",[id(number+1)])).rows[0];
}
const pay=(payment:number,contribution:string,amount:number,date='2026-11-02',actor=1,reference:string|null=null)=>db.query(
 'select partner_deals.record_payment($1,$2,$3,$4,$5,$6,$7,$8,$9)',[people[actor].userId,people[actor].googleSub,people[actor].email,id(payment),contribution,amount,date,'bank_transfer',reference]);
const voidPayment=(payment:string,reason='Entered twice')=>db.query('select partner_deals.void_payment($1,$2,$3,$4,$5)',[id(2),'finance','finance@helixnmbu.no',payment,reason]);
const close=(contribution:string,reason:string|null)=>db.query('select partner_deals.close_outstanding($1,$2,$3,$4,$5)',[id(2),'finance','finance@helixnmbu.no',contribution,reason]);
const balance=async(contribution:string)=>(await db.query<Record<string,number>>('select agreed_ore::int agreed,paid_ore::int paid,outstanding_ore::int outstanding,closed_ore::int closed from partner_deals.contribution_balances where contribution_id=$1',[contribution])).rows[0];
const funding=async(target:string)=>(await db.query<{status:string;date:string|null;revision:number}>('select status,received_date::text date,revision from finance.funding where id=$1',[target])).rows[0];
const edit=async(target:string,patch:Record<string,unknown>,request:number)=>applyFundingMutation(db,id(2),{action:'editFunding',requestId:id(request),fundingId:target,expectedRevision:(await funding(target)).revision,patch},false);
const complete=async(taskId:string)=>{
 const task=(await projectService(1).load('test')).tasks.find(row=>row.id===taskId)!;
 return projectService(1).mutate('test',{action:'set_status',id:taskId,expectedRevision:task.revision,status:'done',blockedReason:''});
};
// The same received total from payments as from the funding records they replace.
const parity=async()=>(await db.query<{same:boolean}>("select (select coalesce(sum(amount_ore),0) from partner_deals.payments where voided_at is null)=(select coalesce(sum(f.amount_ore),0) from finance.funding f join partner_deals.funding_links l on l.funding_id=f.id where f.status='received') same")).rows[0].same;

it('moves received money onto its deal and keeps the season total',async()=>{
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'financials')",[id(2)]);
 const paid=await won(400),open=await won(410);
 await edit(paid.funding,{status:'received',receivedDate:'2026-11-02'},901);
 const before=await loadSeasonMoneyFlow(db,'S27');
 await db.exec(read('140_deal_payments'));
 expect(await balance(paid.contribution)).toEqual({agreed:10000,paid:10000,outstanding:0,closed:0});
 expect(await balance(open.contribution)).toEqual({agreed:10000,paid:0,outstanding:10000,closed:0});
 expect(await loadSeasonMoneyFlow(db,'S27')).toEqual(before);
 expect(await parity()).toBe(true);
});
it('follows changes made on the funding record and in the invoice task',async()=>{
 const deal=await won(420);
 await edit(deal.funding,{status:'received',receivedDate:'2026-11-02'},902);
 await edit(deal.funding,{receivedDate:'2026-11-03'},903);
 expect((await db.query("select received_on::text date,voided_at is null active from partner_deals.payments where contribution_id=$1 order by received_on",[deal.contribution])).rows).toEqual([{date:'2026-11-02',active:false},{date:'2026-11-03',active:true}]);
 await edit(deal.funding,{status:'secured',receivedDate:null},904);
 expect(await balance(deal.contribution)).toMatchObject({paid:0,outstanding:10000});
 const progress=(await dealService(1).invoiceProgress('test',deal.task))!;
 await dealService(1).saveInvoiceProgress('test',{taskId:deal.task,expectedRevision:progress.revision,fundingRevision:progress.fundingRevision,sentDate:'2026-11-01',receivedDate:'2026-11-04'});
 expect(await balance(deal.contribution)).toMatchObject({paid:10000,outstanding:0});
 expect(await parity()).toBe(true);
});
it('adds up part payments, marks the record received when all is paid and ignores a repeated request',async()=>{
 const deal=await won(430);
 await pay(1001,deal.contribution,4000,'2026-11-05',1,'KID-1');
 await pay(1001,deal.contribution,4000,'2026-11-05',1,'KID-1');
 expect(await balance(deal.contribution)).toMatchObject({paid:4000,outstanding:6000});
 expect(await funding(deal.funding)).toMatchObject({status:'secured',date:null});
 await expect(pay(1001,deal.contribution,5000)).rejects.toThrow('payment_conflict');
 await expect(pay(1002,deal.contribution,1000,'2026-11-05',1,'kid-1')).rejects.toThrow('payment_duplicate_reference');
 await expect(pay(1002,deal.contribution,6001)).rejects.toThrow('payment_exceeds_outstanding');
 await expect(pay(1002,deal.contribution,6000,'2999-01-01')).rejects.toThrow('payment_invalid');
 await pay(1002,deal.contribution,6000,'2026-11-09');
 expect(await funding(deal.funding)).toMatchObject({status:'received',date:'2026-11-09'});
 await expect(edit(deal.funding,{status:'secured',receivedDate:null},905)).rejects.toThrow();
 await expect(db.query('delete from partner_deals.funding_links where contribution_id=$1',[deal.contribution])).rejects.toThrow('payment_recorded');
 await voidPayment(id(1002));
 expect(await funding(deal.funding)).toMatchObject({status:'secured',date:null});
 expect(await balance(deal.contribution)).toMatchObject({paid:4000,outstanding:6000});
 await expect(voidPayment(id(1002))).rejects.toThrow('payment_conflict');
});
it('keeps payments when the agreed amount changes',async()=>{
 const deal=await won(440);
 await pay(1010,deal.contribution,10000);
 await db.query('update partner_deals.contributions set amount_ore=15000 where id=$1',[deal.contribution]);
 expect(await balance(deal.contribution)).toMatchObject({agreed:15000,paid:10000,outstanding:5000});
 await pay(1011,deal.contribution,5000);
 await db.query('update partner_deals.contributions set amount_ore=12000 where id=$1',[deal.contribution]);
 expect(await balance(deal.contribution)).toMatchObject({agreed:12000,paid:15000,outstanding:0});
});
it('removes a payment that came from a funding record and counts a linked one once',async()=>{
 const deal=await won(480);
 await edit(deal.funding,{status:'received',receivedDate:'2026-11-02'},906);
 const moved=(await db.query<{id:string}>('select id from partner_deals.payments where contribution_id=$1 and voided_at is null',[deal.contribution])).rows[0].id;
 await voidPayment(moved);
 expect(await funding(deal.funding)).toMatchObject({status:'secured',date:null});
 expect(await balance(deal.contribution)).toMatchObject({paid:0,outstanding:10000});
 await db.query('delete from partner_deals.funding_links where contribution_id=$1',[deal.contribution]);
 await pay(1040,deal.contribution,4000);
 await edit(deal.funding,{status:'received',receivedDate:'2026-11-06'},907);
 expect(await balance(deal.contribution)).toMatchObject({paid:4000});
 await db.query('insert into partner_deals.funding_links values($1,$2,$3)',[deal.contribution,deal.funding,id(2)]);
 expect(await funding(deal.funding)).toMatchObject({status:'received',date:'2026-11-06'});
 expect(await balance(deal.contribution)).toMatchObject({paid:10000,outstanding:0});
});
it('closes the rest with a reason, which also lets the invoice task finish',async()=>{
 const deal=await won(450);
 const progress=(await dealService(1).invoiceProgress('test',deal.task))!;
 await dealService(1).saveInvoiceProgress('test',{taskId:deal.task,expectedRevision:progress.revision,fundingRevision:progress.fundingRevision,sentDate:'2026-11-01',receivedDate:null});
 await pay(1020,deal.contribution,8000);
 await expect(complete(deal.task)).rejects.toMatchObject({status:409});
 await close(deal.contribution,'Bank fee');
 expect(await balance(deal.contribution)).toEqual({agreed:10000,paid:8000,outstanding:0,closed:2000});
 await expect(pay(1021,deal.contribution,2000)).rejects.toThrow('payment_exceeds_outstanding');
 await close(deal.contribution,null);
 expect(await balance(deal.contribution)).toMatchObject({outstanding:2000,closed:0});
 await close(deal.contribution,'Bank fee');
 await complete(deal.task);
 await expect(close(deal.contribution,null)).rejects.toThrow('invoice_completion_required');
});
it('only lets Finance record payments, and never in a closed season or on an open deal',async()=>{
 const deal=await won(460);
 for(const actor of [0,2,3]) await expect(pay(1030,deal.contribution,1000,'2026-11-02',actor)).rejects.toThrow('payment_forbidden');
 await setupDeal(470,'Open payer',[20]);
 const open=(await db.query<{id:string}>('select id from partner_deals.contributions where deal_id=$1',[id(471)])).rows[0].id;
 await expect(pay(1030,open,1000)).rejects.toThrow('payment_invalid');
 await db.query("update finance.seasons set status='closed' where id=$1",[id(20)]);
 await expect(pay(1030,deal.contribution,1000)).rejects.toThrow('payment_closed_season');
});
