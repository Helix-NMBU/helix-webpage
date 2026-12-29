import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createDealServices } from "../../../api/_lib/partner-deals-service.js";
import { createDealHandler } from "../../../api/_lib/partner-deals-handler.js";
import { MemberCvError } from "../../../api/_lib/member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "../../../api/_lib/member-cv-service.js";
const business="00000000-0000-4000-8000-000000000001", marketing="00000000-0000-4000-8000-000000000002", admin="00000000-0000-4000-8000-000000000003", pm="00000000-0000-4000-8000-000000000004";
const season="00000000-0000-4000-8000-000000000005", future="00000000-0000-4000-8000-000000000006";
let pg: PGlite; let services: ReturnType<typeof createDealServices>; let dealId=""; let orgId="";
const identities = new Map([business,marketing,admin,pm].map(id=>[id,{ userId:id, googleSub:`sub-${id}`,email:`${id}@helixnmbu.no` } as WorkspaceIdentity]));
beforeAll(async()=>{
 pg=new PGlite();
 await pg.exec(`create schema identity; create schema neon_auth; create schema partner; create schema finance; create schema project_management;
 create table project_management.tasks(id uuid primary key,title text,status text,deadline date);
 create function project_management.can_access_task(uuid,uuid) returns boolean language sql as $$ select $1 = '${business}'::uuid $$;
 create table neon_auth."user"(id uuid primary key,email text,"emailVerified" boolean,banned boolean);
 create table neon_auth.account("userId" uuid,"providerId" text,"accountId" text);
 create table identity.members(id uuid primary key,auth_user_id uuid,google_sub text,email text);
 create table identity.member_roles(member_id uuid,role_key text);
 create table partner.organizations(id uuid primary key default gen_random_uuid(),name text not null,active boolean not null default false,revoked_at timestamptz,created_at timestamptz default now());
 create table finance.seasons(id uuid primary key,code text,name text,start_date date,end_date date,status text);
 create table finance.settings(setting_key text primary key,setting_value jsonb);
 create function finance.capability_flags(uuid) returns jsonb language sql as $$ select '{"manageFunding":false}'::jsonb $$;
 insert into finance.seasons values('${season}','S27','S27','2026-08-01','2027-07-31','active'),('${future}','S28','S28','2027-08-01','2028-07-31','planning');`);
 for(const [id,actor] of identities) {
  await pg.query(`insert into neon_auth."user" values($1,$2,true,false)`,[id,actor.email]);
  await pg.query(`insert into neon_auth.account values($1,'google',$2)`,[id,actor.googleSub]);
  await pg.query(`insert into identity.members values($1,$1,$2,$3)`,[id,actor.googleSub,actor.email]);
 }
 await pg.exec(`insert into identity.member_roles values('${admin}','platform_administrator'),('${pm}','project_manager');`);
 await pg.exec(readFileSync(new URL("../../../db/migrations/035_partner_deals.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../db/migrations/056_partner_deal_sponsor_level.sql",import.meta.url),"utf8"));
 await pg.exec(`alter table partner_deals.deals add column cancelled_at timestamptz; alter table partner_deals.contributions add column retired_at timestamptz; alter table partner_deals.contributions add column pending_change_id uuid; alter table partner_deals.deliverables add column retired_at timestamptz; alter table partner_deals.deliverables add column pending_change_id uuid; create table finance.funding(id uuid,status text,revision integer,received_date date); create table partner_deals.funding_links(contribution_id uuid,funding_id uuid); create table partner_deals.manual_reconciliation_items(change_id uuid,kind text,item_id uuid); create table partner_deals.agreement_changes(id uuid,deal_id uuid,kind text,reason text,before_terms jsonb,proposed_terms jsonb,status text,created_at timestamptz,resolved_at timestamptz,withdrawn_at timestamptz,resolution_note text); create table partner_deals.manual_funding_reviews(id uuid,contribution_id uuid,note text,reviewed_at timestamptz); create function partner_deals.manual_finance_review_ready(uuid) returns boolean language sql as $$ select false $$; create function partner_deals.manual_funding_needs_review(uuid) returns boolean language sql as $$ select false $$; create function partner_deals.manual_funding_review_token(uuid) returns text language sql as $$ select null::text $$; create function partner_deals.linked_funding_mismatch(uuid) returns boolean language sql as $$ select false $$; create table partner_deals.separate_funding_approvals(contribution_id uuid,candidate_snapshot jsonb); create function partner_deals.funding_candidate_snapshot(uuid) returns jsonb language sql as $$ select '[]'::jsonb $$; create table partner_deals.finance_reviews(contribution_id uuid,organization_name text,season_id uuid,amount_ore bigint,status text); create table partner_deals.task_links(id uuid primary key default gen_random_uuid(),deal_id uuid,task_id uuid,kind text,deliverable_id uuid,season_id uuid,contribution_id uuid);`);
 await pg.exec(readFileSync(new URL("../../../db/migrations/059_imported_partner_deals.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../db/migrations/075_partner_grants.sql",import.meta.url),"utf8").split("-- END CLASSIFICATION SAVE")[0]+"\ncommit;");
 await pg.exec(readFileSync(new URL("../../../db/migrations/081_partner_contribution_notes.sql",import.meta.url),"utf8"));
 await pg.exec(`insert into partner_deals.member_grants values ('${business}','business',true),('${marketing}','marketing',true);`);
 const db: CvDatabase={query:async<T>(sql:string,params?:unknown[])=>({rows:(await pg.query<T>(sql,params)).rows})};
 services=createDealServices({db,authenticate:async token=>{const actor=identities.get(token);if(!actor)throw new MemberCvError(401,"Log in");return actor;}});
});
afterAll(async()=>pg.close());
const input=()=>({sponsorLevel:"silver",probability:65,followUpOn:"2026-11-15",organizationId:orgId,title:"Partner agreement",stage:"lead",ownerMemberId:business,contactName:"Contact",contactEmail:"person@example.test",startsOn:"2026-08-01",endsOn:"2028-07-31",agreementLink:"https://example.test/agreement",negotiationNotes:"Private negotiation",contributions:[{seasonId:season,kind:"cash",amountOre:"100000",invoiceDate:"2026-11-01"},{seasonId:future,kind:"product",amountOre:"12000",description:"Parts"}],deliverables:[{title:"Logo",description:"On car"}]});
describe("partner deals access and persistence",()=>{
 it("separates explicit pipeline grants from marketing, admin and unauthenticated sessions",async()=>{
  await expect(services.load(marketing,"pipeline")).rejects.toMatchObject({status:403});
  await expect(services.load(admin,"pipeline")).rejects.toMatchObject({status:403});
  await expect(services.load("partner-otp","shared")).rejects.toMatchObject({status:401});
  expect((await services.load(pm,"pipeline")).canManage).toBe(true);
  orgId=(await services.createOrganization(business,"Example partner")).id;
  expect((await pg.query<{active:boolean}>("select active from partner.organizations where id=$1",[orgId])).rows[0].active).toBe(false);
  await expect(services.renameOrganization(marketing,orgId,0,"Denied")).rejects.toMatchObject({status:403});
  await services.renameOrganization(business,orgId,0,"Renamed partner");
  await expect(services.renameOrganization(business,orgId,0,"Stale")).rejects.toMatchObject({status:409});
  expect((await pg.query<{active:boolean}>("select active from partner.organizations where id=$1",[orgId])).rows[0].active).toBe(false);
 });
 it("persists separate seasonal contributions and multiple agreements without exposing prospects",async()=>{
  dealId=(await services.save(business,input())).id;
  await services.save(business,{...input(),title:"Second agreement"});
  const pipeline=await services.load(business,"pipeline"); expect(pipeline.deals).toHaveLength(2);
  expect(JSON.stringify(pipeline)).toContain("Private negotiation");
  expect(pipeline.deals[0]).toMatchObject({sponsorLevel:"silver",probability:65,followUpOn:"2026-11-15"});
  expect((await services.load(marketing,"shared")).deals).toHaveLength(0);
  expect((await pg.query("select * from partner_deals.contributions where deal_id=$1",[dealId])).rows).toHaveLength(2);
 });
 it("returns dated open follow-ups only to their current owner with Pipeline access", async () => {
  await expect(services.myFollowUps("partner-otp")).rejects.toMatchObject({status:401});
  await expect(services.myFollowUps(marketing)).rejects.toMatchObject({status:403});
  const mine = await services.myFollowUps(business);
  expect(mine).toHaveLength(2);
  expect(mine.find(item => item.id === dealId)).toMatchObject({
    title: "Partner agreement", organizationName: "Renamed partner", ownerMemberId: business,
    followUpOn: "2026-11-15", opportunityKind: "deal",
  });
  expect(JSON.stringify(mine)).not.toMatch(/negotiation|contactEmail|contributions|agreementLink/i);
  expect(await services.myFollowUps(pm)).toEqual([]);
  await pg.exec("begin");
  try {
    await expect(services.save(business,{...input(),ownerMemberId:marketing})).resolves.toMatchObject({followUpUnavailable:true});
    await expect(services.save(business,{...input(),ownerMemberId:marketing,followUpOn:null})).resolves.toMatchObject({followUpUnavailable:false});
    await pg.query("update partner_deals.deals set owner_member_id=$2, follow_up_on='2027-01-13' where id=$1", [dealId,pm]);
    expect(await services.myFollowUps(business)).toHaveLength(1);
    expect(await services.myFollowUps(pm)).toMatchObject([{id:dealId,followUpOn:"2027-01-13"}]);
    for (const change of ["follow_up_on=null", "owner_member_id=null", "stage='lost'", "cancelled_at=now()"]) {
      await pg.exec("savepoint change_follow_up");
      await pg.query("update partner_deals.deals set " + change + " where id=$1", [dealId]);
      expect(await services.myFollowUps(pm)).toEqual([]);
      await pg.exec("rollback to change_follow_up");
    }
  } finally { await pg.exec("rollback"); }
 });
 it("includes a task deadline only for pipeline members who can open that task", async () => {
  await pg.query(`with task as (
    insert into project_management.tasks values(gen_random_uuid(),'Follow up','todo','2027-02-12') returning id
  ) insert into partner_deals.task_links(deal_id,task_id,kind) select $1,id,'follow_up' from task`, [dealId]);
  for (const member of [business, pm]) {
   const result = await services.load(member, "pipeline");
   expect(result.deals).toContainEqual(expect.objectContaining({
    id: dealId, tasks: [expect.objectContaining({ canOpen: member === business, deadline: member === business ? "2027-02-12" : null })],
   }));
  }
 });
 it("rejects stale revisions and the bypass of the Won transition",async()=>{
  await services.save(business,{...input(),id:dealId,expectedRevision:0,title:"Updated"});
  await expect(services.save(business,{...input(),id:dealId,expectedRevision:0})).rejects.toMatchObject({status:409});
  await expect(services.save(business,{...input(),stage:"won"})).rejects.toMatchObject({status:400});
  expect((await pg.query("select * from partner_deals.audit where deal_id=$1 and action in ('created','updated')",[dealId])).rows).toHaveLength(2);
 });
 it("rejects duplicate seasonal cash and rolls back the entire attempted update",async()=>{
  const before = await services.load(business,"pipeline");
  const payload=input();
  await expect(services.save(business,{...payload,id:dealId,expectedRevision:1,title:"Should roll back",contributions:[payload.contributions[0],payload.contributions[0]]})).rejects.toMatchObject({status:400});
  expect(await services.load(business,"pipeline")).toEqual(before);
  await expect(services.save(business,{...payload,agreementLink:"javascript:alert(1)"})).rejects.toMatchObject({status:400});
 });
 it("only exposes won terms to shared readers and never returns negotiation notes",async()=>{
  await pg.query("update partner_deals.deals set stage='won',won_at=now(),won_by_member_id=$2 where id=$1",[dealId,business]);
  expect((await services.myFollowUps(business)).some(item => item.id === dealId)).toBe(false);
  const shared=await services.load(marketing,"shared"); expect(shared.deals).toHaveLength(1);
  await expect(services.agreementPeriods("partner-otp")).rejects.toMatchObject({status:401});
  await expect(services.agreementPeriods(admin)).rejects.toMatchObject({status:403});
  const {startsOn,endsOn}=input();
  // Only the signed agreement, and nothing beyond its partner and dates.
  expect(await services.agreementPeriods(marketing)).toEqual({agreements:[{id:dealId,organizationId:orgId,organizationName:"Renamed partner",opportunityKind:"deal",startsOn,endsOn}]});
  expect(shared.deals[0]).toMatchObject({ contributions: expect.arrayContaining([
   expect.objectContaining({ seasonCode:"S27", seasonName:"S27" }),
   expect.objectContaining({ seasonCode:"S28", seasonName:"S28" }),
  ]) });
  expect(shared.seasons).toEqual(expect.arrayContaining([expect.objectContaining({code:"S27"}),expect.objectContaining({code:"S28"})]));
  expect(JSON.stringify(shared)).not.toContain("Private negotiation");
  await expect(services.save(business,{...input(),id:dealId,expectedRevision:1})).rejects.toMatchObject({status:409});
 });
 it("returns no deal data when a grant is revoked during a read",async()=>{
  let revoked=false;
  const db: CvDatabase={query:async<T>(sql:string,params?:unknown[])=>{
   const rows=(await pg.query<T>(sql,params)).rows;
   if (!revoked && sql.includes('as "canManage"')) {
    revoked=true;
    await pg.query("update partner_deals.member_grants set active=false where member_id=$1",[marketing]);
   }
   return {rows};
  }};
  const reading=createDealServices({db,authenticate:async token=>{const actor=identities.get(token);if(!actor)throw new MemberCvError(401,"Log in");return actor;}});
  const handler=createDealHandler(()=>reading);
  const response={setHeader:vi.fn(),status:vi.fn(),json:vi.fn()}; response.status.mockReturnValue(response);
  await handler({method:"GET",headers:{authorization:`Bearer ${marketing}`},query:{view:"shared"}} as never,response as never);
  expect(revoked).toBe(true);
  expect(response.status).toHaveBeenCalledWith(403);
  expect(response.json).toHaveBeenCalledWith({error:"You do not have access to sponsor deals."});
  expect(JSON.stringify(response.json.mock.calls)).not.toContain("Partner agreement");
  await pg.query("update partner_deals.member_grants set active=true where member_id=$1",[marketing]);
 });
 it("keeps invoice dates out of draft amounts",async()=>{
  const draft = input();
  const id=(await services.save(business,{...draft,title:"No invoice date",seasonId:season,contributions:[{...draft.contributions[0],invoiceDate:null}]})).id;
  const saved=(await pg.query<{amount_ore:string;invoice_date:string|null}>("select amount_ore::text,invoice_date::text from partner_deals.contributions where deal_id=$1",[id])).rows[0];
  expect(saved).toMatchObject({amount_ore:"100000",invoice_date:null});
  expect((await pg.query<{season_id:string}>("select primary_season_id as season_id from partner_deals.deals where id=$1",[id])).rows[0].season_id).toBe(season);
  expect((await pg.query<{stage:string}>("select stage from partner_deals.deals where id=$1",[id])).rows[0].stage).toBe("lead");
 });

it("persists grant classification and preserves it when older clients omit the field",async()=>{
 const {id:organizationId}=await services.createOrganization(business,"Grant source");
 const grant={...input(),organizationId,opportunityKind:"grant",contributions:[{seasonId:season,kind:"cash",amountOre:"10000",invoiceDate:null}],deliverables:[]};
 const {id}=await services.save(business,grant);
 expect((await services.load(business,"pipeline")).deals.find(value=>(value as {id:string}).id===id)).toMatchObject({opportunityKind:"grant"});
 const {opportunityKind:_kind,...older}=grant;
 await services.save(business,{...older,id,expectedRevision:0,title:"Updated grant"});
 expect((await pg.query<{opportunity_kind:string}>("select opportunity_kind from partner_deals.deals where id=$1",[id])).rows[0].opportunity_kind).toBe("grant");
 await expect(services.save(business,{...grant,opportunityKind:"unknown"})).rejects.toMatchObject({status:400});
 await expect(services.save(marketing,grant)).rejects.toMatchObject({status:403});
});

 it("stores contribution notes independently, preserves them for older clients and keeps them private",async()=>{
  const draft={...input(),title:"Notes persistence",partnerNotes:"- Workshop access\n- Components"};
  const {id}=await services.save(business,draft);
  expect((await services.load(business,"pipeline")).deals.find(value=>(value as {id:string}).id===id)).toMatchObject({partnerNotes:draft.partnerNotes});
  const financial=async()=> (await pg.query("select season_id,kind,amount_ore::text,invoice_date::text,description from partner_deals.contributions where deal_id=$1 order by kind",[id])).rows;
  const before=await financial();
  await services.save(business,{...draft,id,expectedRevision:0,partnerNotes:"- Updated commitments"});
  expect(await financial()).toEqual(before);
  await services.save(business,{...input(),id,expectedRevision:1});
  expect((await pg.query<{partner_notes:string}>("select partner_notes from partner_deals.deals where id=$1",[id])).rows[0].partner_notes).toBe("- Updated commitments");
  await expect(services.save(business,{...draft,id,expectedRevision:0})).rejects.toMatchObject({status:409});
  await expect(services.save(marketing,draft)).rejects.toMatchObject({status:403});
  for(const partnerNotes of [null,42,"x".repeat(8001)])await expect(services.save(business,{...draft,partnerNotes})).rejects.toMatchObject({status:400});
  await pg.query("update partner_deals.deals set stage='won',won_at=now(),won_by_member_id=$2 where id=$1",[id,business]);
  const shared=(await services.load(marketing,"shared")).deals.find(value=>(value as {id:string}).id===id);
  expect(shared).not.toHaveProperty("partnerNotes");
  expect(JSON.stringify(shared)).not.toContain("Updated commitments");
 });
 it("links existing deals by company and email without changing signed contact details or portal access",async()=>{
  await pg.exec(readFileSync(new URL("../../../db/migrations/089_pipeline_contacts.sql",import.meta.url),"utf8"));
  expect(await services.load(business,"pipeline")).not.toHaveProperty("contacts");
  await pg.exec(readFileSync(new URL("../../../db/migrations/090_partner_directory.sql",import.meta.url),"utf8"));
  const backfilled=await services.load(business,"pipeline");
  expect(backfilled.contacts).toHaveLength(2); // Same email at the grant source is a separate contact.
  const contactId=backfilled.contacts!.find(c=>c.organizationId===orgId)!.id;
  for(const deal of backfilled.deals as {organizationId:string;contactId:string}[]) {
    expect(deal.contactId).toBe(backfilled.contacts!.find(c=>c.organizationId===deal.organizationId)!.id);
  }
  const anotherCompany=(await services.createOrganization(business,"Another company")).id;
  const updated=await services.save(business,{...input(),contactEmail:"PERSON@EXAMPLE.TEST",contactName:"New name"});
  const other=await services.save(business,{...input(),organizationId:anotherCompany});
  const nameOnly=await services.save(business,{...input(),contactEmail:""});
  // Editing an older deal's unrelated fields must not revert the directory name.
  const original=backfilled.deals.find(value=>(value as {title:string}).title==="Second agreement") as {id:string;revision:number};
  await services.save(business,{...input(),id:original.id,expectedRevision:original.revision,title:"Revised title"});
  const pipeline=await services.load(business,"pipeline");
  expect(pipeline.contacts).toHaveLength(3);
  expect(pipeline.contacts).toContainEqual({id:contactId,organizationId:orgId,name:"New name",email:"person@example.test",revision:1,jobTitle:"",phone:""});
  expect(pipeline.deals).toContainEqual(expect.objectContaining({id:updated.id,contactId}));
  expect(pipeline.deals).toContainEqual(expect.objectContaining({id:other.id,contactId:pipeline.contacts!.find(c=>c.organizationId===anotherCompany)!.id}));
  expect(pipeline.deals).toContainEqual(expect.objectContaining({id:nameOnly.id,contactId:null}));
  await services.save(business,{...input(),id:updated.id,expectedRevision:0,contactEmail:""});
  expect((await services.load(business,"pipeline")).deals).toContainEqual(expect.objectContaining({id:updated.id,contactId:null}));
  const shared=await services.load(marketing,"shared");
  expect(shared).not.toHaveProperty("contacts");
  expect(shared.deals[0]).not.toHaveProperty("contactId");
  expect(shared.deals[0]).toMatchObject({contactName:"Contact",contactEmail:"person@example.test"});
  expect((await pg.query("select id from partner.organizations where active")).rows).toEqual([]);
 });
 it("manages company contacts without requiring a deal or granting partner access",async()=>{
  const contact={organizationId:orgId,name:"Lee",email:"LEE@example.test",phone:"+47 12345678",jobTitle:"Director"};
  await expect(services.saveContact(marketing,contact)).rejects.toMatchObject({status:403});
  await expect(services.saveContact(business,{...contact,email:"bad address"})).rejects.toMatchObject({status:400});
  const {id}=await services.saveContact(business,contact);
  await expect(services.saveContact(business,{...contact,email:"lee@example.test"})).rejects.toMatchObject({status:409});
  const data=await services.load(business,"pipeline");
  expect(data.contacts).toContainEqual({...contact,email:"lee@example.test",revision:0,id});
  const linked=data.contacts!.find(c=>c.organizationId===orgId&&c.email==="person@example.test")!;
  const edit={...linked,email:"new@example.test",expectedRevision:linked.revision};
  await services.saveContact(business,edit);
  await expect(services.saveContact(business,edit)).rejects.toMatchObject({status:409});
  const after=await services.load(business,"pipeline");
  expect(after.contacts).toContainEqual({...linked,email:edit.email,revision:linked.revision+1});
  expect(after.deals).toContainEqual(expect.objectContaining({id:dealId,contactId:linked.id,contactEmail:"person@example.test"}));
  expect((await services.load(marketing,"shared")).deals[0]).toMatchObject({contactEmail:"person@example.test"});
  expect((await pg.query("select id from partner.organizations where active")).rows).toEqual([]);
 });
 it("keeps company profiles private and enforces revisions and pipeline permissions",async()=>{
   const profile={name:"Partner AS",domain:"https://EXAMPLE.org/team",description:"Manufacturing"};
   await expect(services.saveCompany(marketing,profile)).rejects.toMatchObject({status:403});
   await expect(services.saveCompany(business,{...profile,domain:"javascript:alert(1)"})).rejects.toMatchObject({status:400});
   const {id}=await services.saveCompany(business,profile);
   const update={...profile,id,expectedRevision:0,description:"Production"};
   await services.saveCompany(business,update);
   await expect(services.saveCompany(business,update)).rejects.toMatchObject({status:409});
   await services.saveCompany(business,{...update,expectedRevision:1,name:"Partner Ltd"});
   expect((await services.load(business,"pipeline")).organizations).toContainEqual({id,revision:2,name:"Partner Ltd",description:"Production",domain:"example.org"});
   expect((await services.load(marketing,"shared")).organizations).toEqual([]);
 });
 it("requires confirmed, current Pipeline access and preserves linked records and portal access",async()=>{
  await pg.exec("create table partner.memberships(organization_id uuid references partner.organizations(id) on delete cascade)");
  await pg.exec(readFileSync(new URL("../../../db/migrations/093_directory_deletion.sql",import.meta.url),"utf8"));
  const {id}=await services.saveCompany(business,{name:"Standalone",domain:"",description:""});
  const company={kind:"company",organizationId:id,id,expectedRevision:0,confirmed:true};
  const handler=createDealHandler(()=>services);
  const post=async(token:string,body:Record<string,unknown>)=>{
    const response={setHeader:vi.fn(),status:vi.fn(),json:vi.fn()};response.status.mockReturnValue(response);
    await handler({method:"POST",headers:{authorization:"Bearer "+token},body:{action:"deleteDirectoryRecord",...body}} as never,response as never);
    return response.status.mock.calls[0][0];
  };
  expect(await post("partner-otp",company)).toBe(401);
  expect(await post(marketing,company)).toBe(403);
  for(const patch of [{confirmed:false},{confirmed:"true"},{kind:"other"},{id:"bad"},{expectedRevision:null},{expectedRevision:-1}])
    expect(await post(business,{...company,...patch})).toBe(400);
  expect(await post(business,{...company,expectedRevision:1})).toBe(409);
  await pg.query("update partner.organizations set active=true where id=$1",[id]);
  expect(await post(business,company)).toBe(409);
  await pg.query("update partner.organizations set active=false where id=$1",[id]);
  await pg.query("insert into partner.memberships values ($1)",[id]);
  await expect(services.deleteDirectoryRecord(business,company)).rejects.toMatchObject({status:409,message:expect.stringContaining("portal")});
  expect((await pg.query("select * from partner.memberships where organization_id=$1",[id])).rows).toHaveLength(1);
  await pg.query("delete from partner.memberships where organization_id=$1",[id]);
  const saved=await services.saveContact(business,{organizationId:id,name:"Casey",email:"casey@example.test"});
  const contact={...company,kind:"contact",id:saved.id};
  expect(await post(business,company)).toBe(409);
  expect(await post(marketing,contact)).toBe(403);
  expect(await post(business,{...contact,organizationId:orgId})).toBe(409);
  expect(await post(business,{...contact,expectedRevision:1})).toBe(409);
  const dealOnly=(await services.createOrganization(business,"No contact")).id;
  await services.save(business,{...input(),organizationId:dealOnly,contactEmail:"",contactName:""});
  expect(await post(business,{...company,id:dealOnly,organizationId:dealOnly})).toBe(409);
  const before=await services.load(business,"pipeline");
  const linked=before.contacts!.find(c=>c.organizationId===orgId && c.email==="new@example.test")!;
  expect(await post(business,{...contact,id:linked.id,organizationId:orgId,expectedRevision:linked.revision})).toBe(409);
  expect(await post(business,contact)).toBe(200);
  expect(await post(business,contact)).toBe(200);
  expect(await post(business,company)).toBe(200);
  expect(await post(business,company)).toBe(200);
  const after=await services.load(business,"pipeline");
  expect(after.contacts).toEqual(before.contacts!.filter(c=>c.id!==saved.id));
  expect(after.organizations).toEqual(before.organizations.filter(o=>(o as {id:string}).id!==id));
  expect(after.deals).toEqual(before.deals);
  const history=await pg.query("select action from partner_deals.organization_audit where deleted_organization_id=$1 order by id",[id]);
  expect(history.rows).toEqual([{action:"created"},{action:"profile_updated"},{action:"deleted"}]);
 });
 it("assigns permanent numbers and saves contacts by company-scoped id",async()=>{
  await pg.exec(readFileSync(new URL("../../../db/migrations/095_pipeline_records.sql",import.meta.url),"utf8"));
  const before=await services.load(business,"pipeline");
  const numbers=(before.deals as {dealNumber:number}[]).map(d=>d.dealNumber);
  expect(numbers.every(n=>Number.isInteger(n) && n>0)).toBe(true);
  expect(new Set(numbers).size).toBe(numbers.length);
  const person=before.contacts!.find(c=>c.organizationId===orgId)!;
  const command={...input(),contactId:person.id,contactName:"Stale",contactEmail:"old@example.test"};
  await expect(services.save(marketing,command)).rejects.toMatchObject({status:403});
  await expect(services.save(business,{...command,organizationId:before.contacts!.find(c=>c.organizationId!==orgId)!.organizationId})).rejects.toMatchObject({status:409});
  const {id}=await services.save(business,command);
  const current=async()=>(await services.load(business,"pipeline")).deals.find(d=>(d as {id:string}).id===id) as {dealNumber:number};
  const saved=await current();
  expect(saved).toMatchObject({contactId:person.id,contactName:person.name,contactEmail:person.email});
  expect(saved.dealNumber).toBeGreaterThan(Math.max(...numbers));
  await services.save(business,{...command,id,expectedRevision:0,contactId:null});
  expect(await current()).toMatchObject({dealNumber:saved.dealNumber,contactId:null,contactName:"",contactEmail:""});
 });
 it("keeps comments private to pipeline members and only lets the authenticated author delete",async()=>{
  await pg.exec(readFileSync(new URL("../../../db/migrations/096_deal_comments.sql",import.meta.url),"utf8"));
  const post={action:"postComment",dealId,body:"  Please follow up  ",authorId:pm};
  await expect(services.changeComment(marketing,post)).rejects.toMatchObject({status:403});
  await expect(services.comments(marketing,dealId)).rejects.toMatchObject({status:403});
  await expect(services.changeComment(business,{...post,body:"  "})).rejects.toMatchObject({status:400});
  const {id}=await services.changeComment(business,post);
  expect(await services.comments(pm,dealId)).toEqual([expect.objectContaining({id,authorId:business,body:"Please follow up"})]);
  expect((await services.load(business,"pipeline")).deals).toContainEqual(expect.objectContaining({id:dealId,commentCount:1}));
  expect(JSON.stringify(await services.load(marketing,"shared"))).not.toMatch(/Please follow up|commentCount/);
  const remove={action:"deleteComment",commentId:id,dealId,authorId:business};
  await expect(services.changeComment(pm,remove)).rejects.toMatchObject({status:404});
  await expect(services.changeComment(business,{...remove,dealId:orgId})).rejects.toMatchObject({status:404});
  expect(await services.comments(business,dealId)).toHaveLength(1);
  await services.changeComment(business,remove);
  expect(await services.comments(business,dealId)).toEqual([]);
 });
 it("keeps company notes private, protects other members' notes and removes them with the company",async()=>{
  await pg.exec(readFileSync(new URL("../../../db/migrations/117_company_notes.sql",import.meta.url),"utf8"));
  const {id:company}=await services.createOrganization(business,"Noted company");
  const note={action:"postCompanyNote",organizationId:company,body:"  Call after the summer  ",authorId:pm};
  await expect(services.changeCompanyNote(marketing,note)).rejects.toMatchObject({status:403});
  await expect(services.companyNotes(marketing,company)).rejects.toMatchObject({status:403});
  await expect(services.changeCompanyNote(business,{...note,body:"  "})).rejects.toMatchObject({status:400});
  await expect(services.changeCompanyNote(business,{...note,body:"x".repeat(4001)})).rejects.toMatchObject({status:400});
  const {id}=await services.changeCompanyNote(business,note);
  const imported=(key:string,season:string)=>pg.query<{id:string}>(
   `insert into partner_deals.company_notes(organization_id,body,season_code,imported_author,source,import_key)
    values($1,'Met at the career fair',$2,'Robin Example','Contact list',$3) returning id`,[company,season,key]);
  const old=(await imported("contact-list:1","S25")).rows[0].id, recent=(await imported("contact-list:2","S26")).rows[0].id;
  await expect(imported("contact-list:1","S25")).rejects.toThrow();
  // A note is either written by a member or imported, never something in between.
  await expect(pg.query("insert into partner_deals.company_notes(organization_id,body) values($1,'Unknown')",[company])).rejects.toThrow();
  const notes=await services.companyNotes(pm,company);
  expect(notes.map(n=>n.id)).toEqual([id,recent,old]);
  expect(notes[0]).toMatchObject({authorId:business,body:"Call after the summer",season:null,source:null});
  expect(notes[1]).toMatchObject({authorId:null,importedAuthor:"Robin Example",season:"S26",source:"Contact list"});
  expect(JSON.stringify(await services.load(marketing,"shared"))).not.toContain("Call after the summer");
  const remove={action:"deleteCompanyNote",organizationId:company,noteId:id};
  await expect(services.changeCompanyNote(pm,remove)).rejects.toMatchObject({status:404});
  await expect(services.changeCompanyNote(business,{...remove,organizationId:orgId})).rejects.toMatchObject({status:404});
  await expect(services.changeCompanyNote(marketing,{...remove,noteId:old})).rejects.toMatchObject({status:403});
  await services.changeCompanyNote(pm,{...remove,noteId:old});
  await services.changeCompanyNote(business,remove);
  expect((await services.companyNotes(business,company)).map(n=>n.id)).toEqual([recent]);
  await services.deleteDirectoryRecord(business,{kind:"company",id:company,organizationId:company,expectedRevision:0,confirmed:true});
  expect((await pg.query("select 1 from partner_deals.company_notes where organization_id=$1",[company])).rows).toEqual([]);
 });
 it("rechecks account and grant revocation",async()=>{
  await pg.query("update partner_deals.member_grants set active=false where member_id=$1",[marketing]);
  await expect(services.load(marketing,"shared")).rejects.toMatchObject({status:403});
  await pg.query('update neon_auth."user" set banned=true where id=$1',[business]);
  await expect(services.load(business,"pipeline")).rejects.toMatchObject({status:403});
 });
});
