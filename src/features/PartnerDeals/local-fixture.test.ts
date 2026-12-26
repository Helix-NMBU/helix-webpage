// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
const env=vi.hoisted(()=>({local:true,signedIn:true}));
vi.mock('../MemberPlatform/local-mode',()=>({isLocalMemberMode:()=>env.local,localMemberSignedIn:()=>env.signedIn}));
vi.mock('../MemberPlatform/member-access-api',()=>({localMemberHasFinancials:()=>true,localMemberHasPartnerSpace:()=>env.local&&env.signedIn}));
import { pipelineRepository, createPipelineRepository } from './repository';
import { saveLocalInvoiceProgress, localSponsorFunding, localTaskDealId, localWonDeals, readLocalPartnerState } from './local-fixture';
import { createLocalProjectRepository } from '../ProjectManagement/local-repository';
import { editableDeal } from './types';
import { createFinanceApi } from '../Finance/repository';

describe('local sponsor workflow',()=>{
 beforeEach(()=>{localStorage.clear();env.local=true;env.signedIn=true;});
 it('persists Won handoff once across shared agreements, tasks and current-season funding',async()=>{
  const repo=pipelineRepository(), partner=await repo.createOrganization('Example partner');
  await repo.save({organizationId:partner,title:'Season agreement',stage:'proposal',ownerMemberId:null,contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',negotiationNotes:'Private',contributions:[{seasonId:'s27',kind:'cash',description:'Support',amountOre:'100000',invoiceDate:'2026-11-01'},{seasonId:'s28',kind:'cash',description:'Next season',amountOre:'200000',invoiceDate:'2027-11-01'},{seasonId:'s27',kind:'product',description:'Parts',amountOre:'9000',invoiceDate:null}],deliverables:[{title:'Logo on car',description:'Side panel',dueDate:'2026-12-01',ownerMemberId:null}]});
  const deal=(await repo.load()).deals[0];expect(deal.contributions.every(c=>c.id)).toBe(true);
  await repo.save(editableDeal(deal,'contacted'));
  await expect(repo.confirmWon(deal.id,deal.revision)).rejects.toMatchObject({status:409});
  const updated=(await repo.load()).deals[0];await repo.confirmWon(updated.id,updated.revision);await repo.confirmWon(updated.id,updated.revision);
  const state=readLocalPartnerState();expect(state.taskLinks).toHaveLength(2);
  expect(state.deals[0].stage).toBe('won');
  const shared=localWonDeals().deals[0];expect(shared.tasks).toHaveLength(2);expect(shared.negotiationNotes).toBeUndefined();
  expect(shared.contributions.find(c=>c.seasonId==='s28')?.seasonCode).toBe('S28');
  expect(localSponsorFunding()).toMatchObject([{sourceName:'Example partner',status:'secured',amountNok:'1000.00',expectedDate:null}]);
  const financing=await createFinanceApi({current:null}).financing();expect(financing.seasonCode).toBe('S27');expect(financing.funding).toMatchObject([{sourceName:'Example partner',amountNok:'1000.00',status:'secured'}]);
  const projects=createLocalProjectRepository();const workspace=await projects.load();const task=workspace.tasks.find(t=>t.title==='Logo on car')!;
  expect(task).toBeDefined();expect(localTaskDealId(task.id)).toBe(deal.id);
  await projects.mutate({action:'set_status',id:task.id,expectedRevision:task.revision,status:'done',blockedReason:''});
  expect(localWonDeals().deals[0].tasks.find(t=>t.id===task.id)?.status).toBe('done');
  // Completing marketing work never means an invoice was sent.
  expect((await createFinanceApi({current:null}).financing()).wonIncome).toMatchObject([{invoiceSent:false}]);
  const invoice=workspace.tasks.find(t=>t.title==='Invoice Example partner')!;
  expect(invoice.deadline).toBeNull();
  expect(shared.contributions.every(c=>c.invoiceDate===null)).toBe(true);
  await expect(projects.mutate({action:'set_status',id:invoice.id,expectedRevision:invoice.revision,status:'done',blockedReason:''})).rejects.toThrow('record both');
  saveLocalInvoiceProgress({taskId:invoice.id,expectedRevision:0,fundingRevision:0,sentDate:'2026-11-01',receivedDate:'2026-11-02'});
  expect(localWonDeals().deals[0].contributions.map(c=>c.invoiceDate)).toEqual(['2026-11-01',null,null]);
  expect((await repo.load()).deals[0].contributions[0].invoiceDate).toBe('2026-11-01');
  const completed=await projects.mutate({action:'set_status',id:invoice.id,expectedRevision:invoice.revision,status:'done',blockedReason:''});
  const sent=(await createFinanceApi({current:null}).financing()).wonIncome!;
  expect(sent).toHaveLength(1);expect(sent[0]).toMatchObject({sourceName:'Example partner',amountNok:'1000.00',invoiceSent:true});
  expect(sent[0].invoiceSentOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await projects.mutate({action:'set_status',id:invoice.id,expectedRevision:completed.tasks.find(t=>t.id===invoice.id)!.revision,status:'todo',blockedReason:''});
  expect((await createFinanceApi({current:null}).financing()).wonIncome).toMatchObject([{invoiceSent:true,invoiceSentOn:'2026-11-01'}]);
  expect(localSponsorFunding()).toMatchObject([{status:'received',receivedDate:'2026-11-02'}]);
 });
 it('awards grants as grant funding without generating an invoice project or task',async()=>{
  const repo=pipelineRepository(),organizationId=await repo.createOrganization('NU grant fund');
  await repo.save({organizationId,opportunityKind:'grant',title:'NU application',stage:'proposal',ownerMemberId:null,contactName:'',contactEmail:'',startsOn:null,endsOn:null,agreementLink:'',negotiationNotes:'',contributions:[{seasonId:'s27',kind:'cash',description:'Award',amountOre:'2000000',invoiceDate:null}],deliverables:[]});
  const grant=(await repo.load()).deals[0];await repo.confirmWon(grant.id,grant.revision);await repo.confirmWon(grant.id,grant.revision);
  expect(readLocalPartnerState().tasks).toHaveLength(0);expect(readLocalPartnerState().projects).toHaveLength(0);
  expect(localSponsorFunding()).toMatchObject([{fundingType:'grant',status:'secured',amountNok:'20000.00'}]);
  expect((await createFinanceApi({current:null}).financing()).wonIncome).toMatchObject([{opportunityKind:'grant',invoiceSent:false}]);
 });
 it('keeps standalone contacts and resolves open deals by id after directory edits',async()=>{
  const repo=pipelineRepository();
  const organizationId=await repo.createOrganization("Contact company");
  const input={organizationId,name:"Morgan",email:"Morgan@example.test"};
  const id=await repo.saveContact(input);
  expect((await repo.load()).contacts).toContainEqual({...input,id,revision:0,email:"morgan@example.test"});
  await expect(repo.saveContact({...input,email:"morgan@example.test"})).rejects.toMatchObject({status:409});
  await repo.save({organizationId,title:"Parts",stage:"lead",ownerMemberId:null,contactName:input.name,contactEmail:input.email,startsOn:null,endsOn:null,agreementLink:"",negotiationNotes:"",contributions:[],deliverables:[]});
  await repo.saveContact({...input,id,expectedRevision:0,email:"new@example.test"});
  await expect(repo.saveContact({...input,id,expectedRevision:0})).rejects.toMatchObject({status:409});
  const deletion={kind:"contact" as const,organizationId,id,expectedRevision:1};
  await expect(repo.deleteRecord(deletion)).rejects.toMatchObject({status:409});
  const open=(await repo.load()).deals[0];
  expect(open).toMatchObject({contactId:id,contactEmail:"new@example.test"});
  await repo.save({...editableDeal(open),contactId:null});
  const cleared=await repo.load();
  expect(cleared.deals[0]).toMatchObject({dealNumber:open.dealNumber,contactId:null,contactName:"",contactEmail:""});
  expect(cleared.contacts).toHaveLength(1);
  await expect(repo.deleteRecord({...deletion,expectedRevision:0})).rejects.toMatchObject({status:409});
  await repo.deleteRecord(deletion);
  await repo.deleteRecord(deletion);
  expect((await repo.load()).contacts).toHaveLength(0);
  await expect(repo.deleteRecord({kind:"company",organizationId,id:organizationId,expectedRevision:0})).rejects.toMatchObject({status:409});
  env.signedIn=false;
  await expect(repo.saveContact(input)).rejects.toThrow("signed-in member");
 });
 it('sends an explicit confirmed deletion to the authenticated API and surfaces conflicts',async()=>{
  const request=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ok:true})))
    .mockResolvedValueOnce(new Response(JSON.stringify({error:"Changed"}),{status:409}));
  const repo=createPipelineRepository(async()=>"test-token",request);
  const input={kind:"company" as const,id:"example",organizationId:"example",expectedRevision:3};
  await repo.deleteRecord(input);
  expect(request).toHaveBeenCalledWith("/api/partner-deals",expect.objectContaining({
    method:"POST",headers:expect.objectContaining({Authorization:"Bearer test-token"}),
    body:JSON.stringify({...input,action:"deleteDirectoryRecord",confirmed:true}),
  }));
  await expect(repo.deleteRecord(input)).rejects.toMatchObject({status:409,message:"Changed"});
 });
 it('denies local fixture reads and writes when signed out or outside development mode',async()=>{
  const repo=pipelineRepository();env.signedIn=false;
  await expect(repo.load()).rejects.toThrow('signed-in member');
  await expect(repo.createOrganization('No access')).rejects.toThrow('signed-in member');
  env.signedIn=true;env.local=false;
  expect(()=>readLocalPartnerState()).toThrow('loopback development server');
  await expect(repo.load()).rejects.toThrow('loopback development server');
  const request=vi.fn().mockResolvedValue(new Response(JSON.stringify({canManage:false,deals:[],organizations:[],seasons:[]})));
  const remote=createPipelineRepository(async()=> 'real-token',request);await remote.load();
  expect(request).toHaveBeenCalledWith('/api/partner-deals?view=pipeline',expect.objectContaining({headers:expect.objectContaining({Authorization:'Bearer real-token'})}));
 });
});
