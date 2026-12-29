import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createDealServices } from "../../../api/_lib/partner-deals-service.js";
import type { CvDatabase } from "../../../api/_lib/member-cv-service.js";
import { emptySchedule } from "./empty-schedule.js";
const id=(n:number)=>`70000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const people=["manager","finance","marketing"].map((name,i)=>({userId:id(i+1),googleSub:name,email:`${name}@helixnmbu.no`,name}));
const read=(name:string)=>readFileSync(new URL(`../../../db/migrations/${name}.sql`,import.meta.url),'utf8');
let db:PGlite;
beforeAll(async()=>{
 db=new PGlite();
 await db.exec('create schema neon_auth;create table neon_auth."user"(id uuid primary key,name text,email text,"emailVerified" boolean,banned boolean);create table neon_auth.account(id uuid primary key default gen_random_uuid(),"accountId" text,"providerId" text,"userId" uuid references neon_auth."user"(id),"createdAt" timestamptz default now());');
 for(const n of ["001_member_cv","002_member_helix_role","009_platform_access_and_managed_positions","009_project_management","010_department_lead_tasks","011_task_assignees","012_project_milestones","013_project_hierarchy","014_milestone_field_updates","015_project_departments","016_fixed_departments","017_workspace_directory","020_project_start_dates","021_project_creation_milestones","018_department_homes","019_department_settings_permissions","025_workspace_space_access","026_department_access_levels","032_estimated_task_history","033_project_status","022_task_backlog_status"]) await db.exec(read(n));
 await db.exec(`create schema partner; create table partner.organizations(id uuid primary key,name text,active boolean); create schema finance; create table finance.seasons(id uuid primary key,code text unique,name text,start_date date,end_date date,status text); create table finance.settings(setting_key text,setting_value jsonb);`);
 for(const p of people){
  await db.query('insert into neon_auth."user" values($1,$2,$3,true,false)',[p.userId,p.name,p.email]);
  await db.query('insert into neon_auth.account("accountId","providerId","userId") values($1,\'google\',$2)',[p.googleSub,p.userId]);
  await db.query('insert into identity.members(id,auth_user_id,google_sub,email,full_name) values($1,$1,$2,$3,$4)',[p.userId,p.googleSub,p.email,p.name]);
 }
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'project_manager')",[people[0].userId]);
 await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'lead' from project_management.departments where name='Finance'",[people[1].userId]);
 await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'member' from project_management.departments where name='Business & Marketing'",[people[2].userId]);
 await db.exec(`insert into partner.organizations values('${id(10)}','Acme',false); insert into finance.seasons values('${id(11)}','S27','S27','2026-08-01','2027-07-31','active'); insert into finance.settings values('current_season','"S27"');`);
 await db.exec(read('035_partner_deals'));
 await db.exec(read('083_season_schedules'));
 await db.exec(read('101_project_module_overrides'));
 await db.exec(emptySchedule);
 await db.exec("alter table partner_deals.deals add column if not exists primary_season_id uuid");
 await db.exec('create function partner_deals.attach_won_funding(uuid,uuid) returns void language plpgsql as $$ begin return; end $$;');
 await db.exec(read('038_partner_won_handoff'));
 await db.exec(read('041_project_current_season'));

 await db.exec(`insert into partner_deals.deals(id,organization_id,title,stage,created_by_member_id,updated_by_member_id) values('${id(12)}','${id(10)}','Agreement','proposal','${id(1)}','${id(1)}'); insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date) values('${id(12)}','${id(11)}','cash',10000,'2026-11-01'); insert into partner_deals.deliverables(deal_id,title,owner_member_id) values('${id(12)}','Publish logo','${id(3)}');`);
},60000);
afterAll(async()=>db.close());
it('creates tasks that the respective department members can see and update',async()=>{
 await db.query('select partner_deals.confirm_won($1,$2,$3,$4,0)',[id(1),'manager','manager@helixnmbu.no',id(12)]);
 const links=await db.query<{kind:string;task_id:string}>('select kind,task_id from partner_deals.task_links');
 const invoice=links.rows.find(x=>x.kind==='invoice')!.task_id, marketing=links.rows.find(x=>x.kind==='marketing')!.task_id;
 const finance=createProjectServices({db,authenticate:async()=>people[1]});
 const marketingService=createProjectServices({db,authenticate:async()=>people[2]});
 expect((await finance.load('test')).tasks.some(x=>x.id===invoice)).toBe(true);
 const delivery = await marketingService.load('test');
 const linked = delivery.tasks.find(x=>x.id===marketing);
 expect(linked).toBeDefined();
 expect(delivery.projects.find(p=>p.id===linked?.projectId)?.moduleKeys).toEqual(['business']);
 expect((await marketingService.load('test')).tasks.some(x=>x.id===invoice)).toBe(false);
 await finance.mutate('test',{action:'set_status',id:invoice,expectedRevision:1,status:'in_progress',blockedReason:''});
 await marketingService.mutate('test',{action:'set_status',id:marketing,expectedRevision:1,status:'done',blockedReason:''});
});

it('reveals the agreement link only while both task and shared-deal access remain valid',async()=>{
 const marketingTask=(await db.query<{task_id:string}>("select task_id from partner_deals.task_links where kind='marketing'")).rows[0].task_id;
 const queryDb: CvDatabase={query:async<T>(sql:string,params?:unknown[])=>({rows:(await db.query<T>(sql,params)).rows})};
 const service=createDealServices({db:queryDb,authenticate:async()=>people[2]});
 expect(await service.taskDeal('test',marketingTask)).toEqual({dealId:null});
 await db.query("insert into partner_deals.member_grants values($1,'marketing',true)",[id(3)]);
 expect(await service.taskDeal('test',marketingTask)).toEqual({dealId:id(12)});
 const financeTask=(await db.query<{task_id:string}>("select task_id from partner_deals.task_links where kind='invoice'")).rows[0].task_id;
 expect(await service.taskDeal('test',financeTask)).toEqual({dealId:null});
 let revoked=false;
 const revokingDb: CvDatabase={query:async<T>(sql:string,params?:unknown[])=>{
  const rows=(await db.query<T>(sql,params)).rows;
  if (!revoked && sql.includes('select d.id as "dealId"')) { revoked=true; await db.query("update partner_deals.member_grants set active=false where member_id=$1",[id(3)]); }
  return {rows};
 }};
 const revoking=createDealServices({db:revokingDb,authenticate:async()=>people[2]});
 expect(await revoking.taskDeal('test',marketingTask)).toEqual({dealId:null});
 expect(revoked).toBe(true);
});

it('creates future invoice tasks at season start, catches up safely and lets Finance update them',async()=>{
 await db.query("insert into identity.member_roles(member_id,role_key) values($1,'platform_administrator')",[id(1)]);
 await db.exec(`create function finance.format_ore(bigint) returns text language sql immutable as $$ select ($1 / 100)::text || '.' || lpad(($1 % 100)::text,2,'0') $$; create function finance.require_operator(uuid) returns void language plpgsql as $$ begin if $1 <> '${id(1)}' then raise exception 'forbidden'; end if; end $$;`);
 await db.exec(read('044_partner_due_invoices'));
 await db.query("insert into finance.seasons values($1,'S28','S28','2027-08-01','2028-07-31','planning')",[id(20)]);
 await db.query("insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date) values($1,$2,'cash',50000,'2027-11-01')",[id(12),id(20)]);
 const before=await db.query<{result:{created:number,failed:number}}>("select partner_deals.materialize_invoices_on('2027-07-31') result");
 expect(before.rows[0].result).toMatchObject({created:0,failed:0});
 await db.exec(`update finance.seasons set status='closed' where code='S27';update finance.seasons set status='active' where code='S28';update finance.settings set setting_value='"S28"' where setting_key='current_season';`);
 await expect(db.query('select project_management.provision_current_departments($1)',[id(2)])).rejects.toThrow('forbidden');
 await db.query('select project_management.provision_current_departments($1)',[id(1)]);
 expect((await db.query("select * from project_management.department_members dm join project_management.departments d on d.id=dm.department_id where d.season='S28'")).rows).toHaveLength(0);
 await expect(db.query("select partner_deals.materialize_invoices_on('2027-08-02')")).rejects.toThrow('deal_invoice_finance_lead_missing');
 expect((await db.query("select * from partner_deals.task_links where season_id=$1",[id(20)])).rows).toHaveLength(0);
 await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'lead' from project_management.departments where season='S28' and name='Finance'",[id(2)]);
 await db.query('update neon_auth."user" set banned=true where id=$1',[id(2)]);
 await expect(db.query("select partner_deals.materialize_invoices_on('2027-08-02')")).rejects.toThrow('deal_invoice_finance_lead_missing');
 await db.query('update neon_auth."user" set banned=false where id=$1',[id(2)]);
 const after=await db.query<{result:{created:number,failed:number}}>("select partner_deals.materialize_invoices_on('2027-08-02') result");
 expect(after.rows[0].result).toMatchObject({created:1,failed:0});
 const repeat=await db.query<{result:{created:number,failed:number}}>("select partner_deals.materialize_invoices_on('2027-08-03') result");
 expect(repeat.rows[0].result).toMatchObject({created:0,failed:0});
 const invoice=(await db.query<{task_id:string}>("select task_id from partner_deals.task_links where season_id=$1 and kind='invoice'",[id(20)])).rows[0].task_id;
 const finance=createProjectServices({db,authenticate:async()=>people[1]});
 const tasks=(await finance.load('test')).tasks; const task=tasks.find(x=>x.id===invoice);
 expect(task).toMatchObject({season:'S28',deadline:'2027-11-01'});
 expect(task?.description).toContain('500.00 NOK');
 await finance.mutate('test',{action:'set_status',id:invoice,expectedRevision:1,status:'in_progress',blockedReason:''});
 expect((await finance.load('test')).tasks.find(x=>x.id===invoice)?.status).toBe('in_progress');
 const old=(await db.query<{task_id:string}>("select task_id from partner_deals.task_links where season_id=$1 and kind='invoice'",[id(11)])).rows[0].task_id;
 expect((await db.query<{allowed:boolean}>('select project_management.can_access_task($1,$2) allowed',[id(2),old])).rows[0].allowed).toBe(false);
 expect((await db.query<{allowed:boolean}>('select project_management.can_access_task($1,$2) allowed',[id(1),old])).rows[0].allowed).toBe(false);
 expect((await db.query("select * from partner_deals.task_links where season_id=$1 and kind='invoice'",[id(20)])).rows).toHaveLength(1);
});

it('records failed materialization and creates the task after a safe retry',async()=>{
 await db.exec(`insert into partner.organizations values('${id(30)}','Broken',false); insert into partner_deals.deals(id,organization_id,title,stage,won_at,won_by_member_id,created_by_member_id,updated_by_member_id) values('${id(31)}','${id(30)}','Agreement','won',now(),'${id(1)}','${id(1)}','${id(1)}'); insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date) values('${id(31)}','${id(20)}','cash',32000,'2027-11-01');
 create function project_management.reject_test_invoice() returns trigger language plpgsql as $$ begin if new.title='Invoice Broken' then raise exception 'synthetic'; end if;return new;end $$;
 create trigger reject_test_invoice before insert on project_management.tasks for each row execute function project_management.reject_test_invoice();`);
 const failed=(await db.query<{result:{created:number,failed:number}}>("select partner_deals.materialize_invoices_on('2027-08-03') result")).rows[0].result;
 expect(failed).toMatchObject({created:0,failed:1});
 expect((await db.query("select * from partner_deals.task_links where deal_id=$1",[id(31)])).rows).toHaveLength(0);
 await db.exec('drop trigger reject_test_invoice on project_management.tasks;');
 const recovered=(await db.query<{result:{created:number,failed:number}}>("select partner_deals.materialize_invoices_on('2027-08-05') result")).rows[0].result;
 expect(recovered).toMatchObject({created:1,failed:0});
});

it('serializes concurrent runner attempts for the same contribution',async()=>{
 await db.exec(`insert into partner.organizations values('${id(40)}','Concurrent',false); insert into partner_deals.deals(id,organization_id,title,stage,won_at,won_by_member_id,created_by_member_id,updated_by_member_id) values('${id(41)}','${id(40)}','Agreement','won',now(),'${id(1)}','${id(1)}','${id(1)}'); insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date) values('${id(41)}','${id(20)}','cash',44000,'2027-11-01');`);
 const attempts=await Promise.all([db.query<{result:{created:number,failed:number}}>("select partner_deals.materialize_invoices_on('2027-08-05') result"),db.query<{result:{created:number,failed:number}}>("select partner_deals.materialize_invoices_on('2027-08-05') result")]);
 expect(attempts.reduce((sum,x)=>sum+x.rows[0].result.created,0)).toBe(1);
 expect(attempts.reduce((sum,x)=>sum+x.rows[0].result.failed,0)).toBe(0);
 expect((await db.query("select * from partner_deals.task_links where deal_id=$1 and kind='invoice'",[id(41)])).rows).toHaveLength(1);
});


it('does not confirm a cash deal when its Finance lead is revoked',async()=>{
 await db.exec(`insert into partner.organizations values('${id(50)}','Leadless',false); insert into partner_deals.deals(id,organization_id,title,stage,created_by_member_id,updated_by_member_id) values('${id(51)}','${id(50)}','Agreement','proposal','${id(1)}','${id(1)}'); insert into partner_deals.contributions(deal_id,season_id,kind,amount_ore,invoice_date) values('${id(51)}','${id(20)}','cash',25000,'2027-11-01');`);
 await db.query('update neon_auth."user" set banned=true where id=$1',[id(2)]);
 await expect(db.query('select partner_deals.confirm_won($1,$2,$3,$4,0)',[id(1),'manager','manager@helixnmbu.no',id(51)])).rejects.toThrow('deal_finance_lead_missing');
 expect((await db.query<{stage:string}>('select stage from partner_deals.deals where id=$1',[id(51)])).rows[0].stage).toBe('proposal');
 expect((await db.query('select * from partner_deals.task_links where deal_id=$1',[id(51)])).rows).toHaveLength(0);
 await db.query('update neon_auth."user" set banned=false where id=$1',[id(2)]);
 await db.query('select partner_deals.confirm_won($1,$2,$3,$4,0)',[id(1),'manager','manager@helixnmbu.no',id(51)]);
 expect((await db.query("select * from partner_deals.task_links where deal_id=$1 and kind='invoice'",[id(51)])).rows).toHaveLength(1);
});


it('requires an eligible Marketing lead for unassigned deliverables and recovers after setup',async()=>{
 await db.exec(`insert into partner.organizations values('${id(60)}','Unassigned',false); insert into partner_deals.deals(id,organization_id,title,stage,created_by_member_id,updated_by_member_id) values('${id(61)}','${id(60)}','Agreement','proposal','${id(1)}','${id(1)}'); insert into partner_deals.deliverables(deal_id,title) values('${id(61)}','Publish campaign');`);
 await expect(db.query('select partner_deals.confirm_won($1,$2,$3,$4,0)',[id(1),'manager','manager@helixnmbu.no',id(61)])).rejects.toThrow('deal_marketing_lead_missing');
 expect((await db.query<{stage:string}>('select stage from partner_deals.deals where id=$1',[id(61)])).rows[0].stage).toBe('proposal');
 expect((await db.query('select * from partner_deals.task_links where deal_id=$1',[id(61)])).rows).toHaveLength(0);
 await db.query("insert into project_management.department_members(department_id,member_id,access_level) select id,$1,'lead' from project_management.departments where season='S28' and name='Business & Marketing'",[id(3)]);
 await db.query('update neon_auth."user" set banned=true where id=$1',[id(3)]);
 await expect(db.query('select partner_deals.confirm_won($1,$2,$3,$4,0)',[id(1),'manager','manager@helixnmbu.no',id(61)])).rejects.toThrow('deal_marketing_lead_missing');
 await db.query('update neon_auth."user" set banned=false where id=$1',[id(3)]);
 await db.query('select partner_deals.confirm_won($1,$2,$3,$4,0)',[id(1),'manager','manager@helixnmbu.no',id(61)]);
 const task=(await db.query<{task_id:string}>("select task_id from partner_deals.task_links where deal_id=$1 and kind='marketing'",[id(61)])).rows[0].task_id;
 const marketing=createProjectServices({db,authenticate:async()=>people[2]});
 expect((await marketing.load('test')).tasks.some(t=>t.id===task)).toBe(true);
 await marketing.mutate('test',{action:'set_status',id:task,expectedRevision:1,status:'in_progress',blockedReason:''});
 expect((await marketing.load('test')).tasks.find(t=>t.id===task)?.status).toBe('in_progress');
});
