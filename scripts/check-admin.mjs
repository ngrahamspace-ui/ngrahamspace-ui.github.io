import assert from 'node:assert/strict';
import {readFile,mkdtemp} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {JSDOM} from 'jsdom';
import {emptyState,mutate,statistics,STARTERS,MAINS,csv,applyResponse,matchGuestName,roster,normaliseMenu,normaliseSeating,tableCapacity,validateState,menuForGuest} from './wedding-model.mjs';
import {createApplication} from '../supabase/functions/_shared/application.mjs';
import {createClient as createPublicClient} from './wedding-client.mjs';

const originalFetch=globalThis.fetch;let guestRequest;
globalThis.fetch=async(url,options)=>{guestRequest={url,options};return new Response('{"guests":[]}');};
const managedClient=createPublicClient({managedApi:'https://workspace.example/api'});
assert.ok(managedClient.ready);await managedClient.request('guest-lookup',{name:'Example'});
assert.equal(guestRequest.url,'https://workspace.example/api');assert.equal(guestRequest.options.credentials,'omit');assert.equal(guestRequest.options.headers.Authorization,undefined);assert.equal(guestRequest.options.headers.apikey,undefined);
await assert.rejects(managedClient.request('admin-load'),/private wedding workspace/);
globalThis.fetch=originalFetch;

const plan=emptyState();
assert.equal(plan.tables.length,10);
assert.equal(plan.tables.filter(t=>tableCapacity(t)===12).length,9);
assert.equal(plan.tables.reduce((total,t)=>total+tableCapacity(t),0),110);
assert.equal(plan.tables.at(-1).name,'Sweetheart table');
let couple=mutate(plan,{type:'save-party',party:{id:'couple',name:'Couple'}}).state;
for(let i=0;i<3;i++)couple=mutate(couple,{type:'save-guest',guest:{id:'couple-'+i,name:'Person '+i,partyId:'couple'}}).state;
couple=mutate(couple,{type:'seat-guests',guestIds:['couple-0','couple-1'],tableId:'table-11'}).state;
assert.throws(()=>mutate(couple,{type:'seat-guests',guestIds:['couple-2'],tableId:'table-11'}),/only 0 free/);
assert.throws(()=>mutate(couple,{type:'place-guest',guestId:'couple-2',tableId:'table-11',seat:3}),/between 1 and 2/);
const invalid=structuredClone(couple);Object.assign(invalid.guests[2],{tableId:'table-11',seat:3});
assert.throws(()=>validateState(invalid),/between 1 and 2/);
const legacy=structuredClone(invalid);legacy.tables.push({id:'table-10',name:'Table 10'});legacy.tables.find(t=>t.id==='table-11').name='Table 11';legacy.guests[0].tableId='table-10';
const migrated=normaliseSeating(legacy);
assert.equal(migrated.tables.length,10);assert.equal(migrated.tables.at(-1).name,'Sweetheart table');
assert.equal(migrated.guests[0].tableId,null);assert.equal(migrated.guests[2].tableId,null);
assert.equal(migrated.guests[1].tableId,'table-11');assert.equal(migrated.guests[1].seat,2);
assert.deepEqual(normaliseSeating(migrated),migrated);validateState(migrated);
let state=emptyState();
state=mutate(state,{type:'save-party',party:{id:'p',name:'Example family',email:'',confirmed:true}}).state;
for(let i=0;i<14;i++)state=mutate(state,{type:'save-guest',guest:{id:`g${i}`,name:`Guest ${i}`,partyId:'p'}}).state;
state=mutate(state,{type:'seat-guests',guestIds:state.guests.slice(0,12).map(g=>g.id),tableId:'table-1'}).state;
assert.equal(state.guests.filter(g=>g.tableId==='table-1').length,12);
assert.throws(()=>mutate(state,{type:'seat-guests',guestIds:['g12'],tableId:'table-1'}),/only 0 free/);
assert.throws(()=>mutate(state,{type:'seat-guests',guestIds:['g0','g0'],tableId:'table-2'}),/Select guests/);
assert.equal(state.guests.filter(g=>g.tableId==='table-1').length,12,'A failed assignment must not change the original');
let places=mutate(state,{type:'place-guest',guestId:'g12',tableId:'table-1',seat:5}).state;
assert.equal(places.guests.find(g=>g.id==='g12').seat,5);assert.equal(places.guests.find(g=>g.id==='g4').tableId,null,'Dropping an unseated guest on a full table seat unseats the former occupant');
places=mutate(places,{type:'place-guest',guestId:'g4',tableId:'table-2',seat:9}).state;
places=mutate(places,{type:'place-guest',guestId:'g12',tableId:'table-2',seat:9}).state;
assert.equal(places.guests.find(g=>g.id==='g4').tableId,'table-1');assert.equal(places.guests.find(g=>g.id==='g4').seat,5,'A swap preserves the original place');
assert.equal(places.guests.find(g=>g.id==='g12').tableId,'table-2');assert.equal(places.guests.filter(g=>g.tableId==='table-1').length,12);
assert.throws(()=>mutate(places,{type:'place-guest',guestId:'g12',tableId:'table-1',seat:13}),/between 1 and 12/);
assert.throws(()=>mutate(places,{type:'place-guest',guestId:'missing',tableId:'table-1',seat:1}),/eligible/);
assert.throws(()=>mutate(places,{type:'place-guest',guestId:'g12',tableId:'missing',seat:1}),/existing table/);
state=mutate(state,{type:'save-guest',guest:{...state.guests[0],attendance:'declined'}}).state;
assert.equal(state.guests[0].tableId,null,'Declining clears a seat');
assert.throws(()=>mutate(state,{type:'place-guest',guestId:'g0',tableId:'table-2',seat:1}),/eligible/);
state=mutate(state,{type:'save-guest',guest:{...state.guests[1],event:'evening'}}).state;
assert.equal(state.guests[1].tableId,null,'Evening guests cannot keep day seats');
state=mutate(state,{type:'save-guest',guest:{...state.guests[2],archived:true}}).state;
assert.equal(statistics(state).total,13);
const restored=mutate(state,{type:'save-guest',guest:{...state.guests[2],archived:false}}).state;
assert.equal(statistics(restored).total,14);
assert.throws(()=>mutate(state,{type:'delete-party',id:'p'}),/Move all guests/);
assert.throws(()=>mutate(state,{type:'delete-table',id:'table-1'}),/Remove guests/);
const newcomers=mutate(emptyState(),{type:'save-guest',guest:{id:'n',name:'New Person',partyId:'__new__'}}).state;
assert.equal(newcomers.parties.length,1);assert(newcomers.parties[0].confirmed);
const soloState=mutate(state,{type:'make-solo',guestIds:['g0','g3']}).state;
for(const id of ['g0','g3']){const before=state.guests.find(g=>g.id===id),after=soloState.guests.find(g=>g.id===id);assert.equal(roster(soloState,after.partyId).length,1);assert.deepEqual({...after,partyId:before.partyId},before,'Moving to Solo preserves attendance, meals, seating and notes');}
assert.notEqual(soloState.guests[0].partyId,soloState.guests[3].partyId,'Moving several people to Solo gives each their own RSVP');
assert.equal(mutate(soloState,{type:'make-solo',guestIds:['g0']}).state.parties.length,soloState.parties.length,'Already-solo guests keep their invitation');
assert.throws(()=>mutate(state,{type:'make-solo',guestIds:['g0','g2']}),/active guests/);assert.throws(()=>mutate(state,{type:'make-solo',guestIds:['g0','g0']}),/Select guests/);assert.throws(()=>mutate(state,{type:'make-solo',guestIds:['missing']}),/active guests/);
const deletedSolo=mutate(newcomers,{type:'delete-guest',id:'n'}).state;
assert.equal(deletedSolo.guests.length,0);assert.equal(deletedSolo.parties.length,0,'Deleting a solo also removes their empty invitation');
const deletedGrouped=mutate(state,{type:'delete-guest',id:'g3'}).state;
assert.equal(deletedGrouped.guests.length,state.guests.length-1);assert.equal(deletedGrouped.parties.length,state.parties.length,'Other guests keep their invitation');
assert.throws(()=>mutate(state,{type:'delete-guest',id:'missing'}),/no longer exists/);
assert.throws(()=>applyResponse(soloState,soloState.guests[0].partyId,[{id:'g3',attendance:'declined'}],'solo@example.test',''),/invitation has changed/,'A solo invitation cannot submit another solo guest');
assert(csv([['=SUM(1,2)','+1','@x','-5','safe,quoted']]).includes("'=SUM"),'Spreadsheet formula injection must be escaped');

function memoryStore(initial){let current={state:structuredClone(initial),revision:0};const sessions=new Map(),activity=[],emails=[];
return {
    load:async()=>structuredClone(current),isAdmin:async id=>id==='owner',history:async()=>({activity,emails:emails.map(({message,...m})=>m)}),
    async commit(change){if(change.expected!==current.revision)return null;if(change.consumeToken){const s=sessions.get(change.consumeToken);if(!s||s.consumed)return null;s.consumed=true;}if(change.nextSession)await this.addSession(change.nextSession);activity.push({id:activity.length+1,summary:change.summary,actor:change.actor,kind:change.kind,created_at:new Date().toISOString()});for(const mail of change.outbox||[])emails.push({...mail,status:'queued',created_at:new Date().toISOString()});current={state:structuredClone(change.state),revision:current.revision+1};return current.revision;},
    async addSession(s){sessions.set(s.tokenHash,structuredClone(s));},session:async key=>structuredClone(sessions.get(key)),rateLimit:async()=>true,
    async claimEmails(){const found=emails.filter(m=>m.status!=='sent');found.forEach(m=>m.status='sending');return found;},
    async emailResult(id,status,providerId,error){Object.assign(emails.find(m=>m.id===id),{status,providerId,error});}
};}
let fixture=emptyState();fixture=mutate(fixture,{type:'save-party',party:{id:'p',name:'Example family',confirmed:true}}).state;
fixture=mutate(fixture,{type:'save-guest',guest:{id:'day',name:'Alex Example',partyId:'p'}}).state;
fixture=mutate(fixture,{type:'save-guest',guest:{id:'evening',name:'Jamie Example',partyId:'p',event:'evening'}}).state;
const store=memoryStore(fixture);
const previousMenu=structuredClone(fixture);
previousMenu.guests.forEach((guest,i)=>Object.assign(guest,{event:'day',attendance:'accepted',starter:STARTERS[0],main:i===0?'10-hour slow-braised shin of beef':'Sea bass fillet'}));
assert.deepEqual(normaliseMenu(previousMenu).guests.map(g=>g.main),MAINS.slice(0,2));
const previousVeggie=structuredClone(previousMenu);previousVeggie.guests[0].main='Chargrilled cauliflower steak';
assert.equal(normaliseMenu(previousVeggie).guests[0].main,'Smoked tofu Katsu curry','Saved cauliflower choices carry over to the replacement dish');
assert.equal(statistics(previousVeggie).mains[2].count,1,'Replacement dish remains counted in catering totals');
assert.equal(mutate(previousVeggie,{type:'save-party',party:previousVeggie.parties[0]}).state.guests[0].main,MAINS[2],'Saving admin changes preserves the replacement meal');
previousVeggie.guests[0].main='Falafel and polenta burger';
assert.equal(normaliseMenu(previousVeggie).guests[0].main,MAINS[2],'Saved burger choices carry over to the tofu curry');
assert.equal(statistics(previousVeggie).mains[2].count,1,'Saved burger choices remain counted in catering totals');
assert.equal(mutate(previousVeggie,{type:'save-party',party:previousVeggie.parties[0]}).state.guests[0].main,MAINS[2]);
assert.equal(previousMenu.guests[0].main,'10-hour slow-braised shin of beef','Reading current menu labels must not mutate the source snapshot');
assert.deepEqual(statistics(previousMenu).mains.map(item=>item.count),[1,1,0]);
const updatedMenu=mutate(previousMenu,{type:'save-party',party:previousMenu.parties[0]}).state;
assert.deepEqual(updatedMenu.guests.map(g=>g.main),MAINS.slice(0,2),'An unrelated edit must preserve compatible existing meal choices');
const previousStore=memoryStore(previousMenu),previousApi=createApplication({store:previousStore,authenticate:async()=>({id:'owner'}),origins:['https://wedding.example'],siteUrl:'https://wedding.example/'});
const previousResponse=await previousApi(new Request('https://service.example/api',{method:'POST',body:JSON.stringify({action:'admin-load'})}));
assert.deepEqual((await previousResponse.json()).state.guests.map(g=>g.main),MAINS.slice(0,2),'Admin loads must show current menu labels for saved responses');
let providerCalls=0;
const app=createApplication({store,authenticate:async request=>request.headers.get('authorization')==='Bearer owner'?{id:'owner',email:'owner@example.invalid'}:null,origins:['https://wedding.example'],siteUrl:'https://wedding.example/',emailConfig:{apiKey:'test-only',from:'Wedding <test@example.invalid>',admin:'owner@example.invalid'},fetcher:async()=>{providerCalls++;return new Response('{}',{status:503});}});
async function call(action,body={},admin=false,origin='https://wedding.example'){const result=await app(new Request('https://service.example/api',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(admin?{Authorization:'Bearer owner'}:{})},body:JSON.stringify({action,...body})}));return {status:result.status,...await result.json()};}
assert.equal((await call('admin-load')).status,401);
assert.equal((await call('admin-load',{},true,'https://evil.example')).status,403);
assert.equal((await call('admin-load',{},true)).state.guests.length,2);
let found=await call('guest-lookup',{name:'  aLeX   eXaMpLe '});assert.equal(found.status,200);assert.equal(found.guests.length,2);assert(!('email' in found));assert(!JSON.stringify(found).includes('notes'));
const otherSession=await call('guest-lookup',{name:'Alex Example'});
const answers=[{id:'day',attendance:'accepted',starter:STARTERS[0],main:MAINS[0],wine:['Red','White'],needs:'Diet note'},{id:'evening',attendance:'accepted',starter:'',main:'',wine:[],needs:'Access note'}];
assert.equal((await call('guest-submit',{token:found.token,answers:answers.slice(0,1),email:'reply@example.invalid'})).status,400);
assert.equal((await store.load()).revision,0,'Invalid RSVP is atomic');
const saved=await call('guest-submit',{token:found.token,answers,email:'reply@example.invalid',song:'A song'});assert.equal(saved.status,200);assert(saved.saved);assert(saved.manageUrl);assert.equal(providerCalls,2);
let loaded=await call('admin-load',{},true);let stats=statistics(loaded.state);assert.equal(stats.accepted,2);assert.equal(stats.day,1);assert.equal(stats.mains[0].count,1);assert.equal(stats.wines[0].count,1);assert.equal(stats.wines[1].count,1);assert.equal(loaded.emails[0].status,'failed','Email failure retains the RSVP and remains visible');
assert.equal((await call('guest-lookup',{name:'Alex Example'})).status,409,'A name cannot reveal saved response details');
assert.equal((await call('guest-submit',{token:otherSession.token,answers,email:'overwrite@example.invalid'})).status,409,'An unused older initial token cannot overwrite a response');
assert.equal((await call('guest-submit',{token:found.token,answers,email:'reply@example.invalid'})).status,401,'Repeated submission cannot double count');
const manageToken=new URL(saved.manageUrl).hash.split('=')[1];const manage=await call('guest-manage',{token:manageToken});assert.equal(manage.guests[0].needs,'Diet note');assert(!('notes' in manage.guests[0]));
const amended=await call('guest-submit',{token:manageToken,answers:answers.map(a=>({...a,attendance:'declined'})),email:'reply@example.invalid'});assert(amended.saved);assert.equal(statistics((await store.load()).state).accepted,0);assert.equal((await call('guest-manage',{token:manageToken})).status,401);
loaded=await call('admin-load',{},true);const stale=await call('admin-mutate',{revision:0,change:{type:'save-party',party:fixture.parties[0]}},true);assert.equal(stale.status,409);
const update=await call('admin-mutate',{revision:loaded.revision,change:{type:'save-guest',guest:{id:'added',name:'New Website Guest',partyId:'__new__'}}},true);assert.equal(update.status,200);assert.equal((await call('guest-lookup',{name:'New Website Guest'})).status,200,'New guests are immediately available to RSVP');
const rename=await call('admin-mutate',{revision:update.revision,change:{type:'save-guest',guest:{...update.state.guests.find(g=>g.id==='added'),name:'Renamed Guest'}}},true);assert.equal(rename.status,200);const previousName=await call('guest-lookup',{name:'New Website Guest'});assert(previousName.confirmationRequired);assert.equal(previousName.matchedName,'Renamed Guest');assert.equal((await call('guest-lookup',{name:'Renamed Guest'})).status,200);
const duplicate=await call('admin-mutate',{revision:rename.revision,change:{type:'save-guest',guest:{id:'dupe',name:'Renamed Guest',partyId:'__new__'}}},true);assert.equal(duplicate.status,200);assert.equal((await call('guest-lookup',{name:'Renamed Guest'})).status,404,'Duplicate names across households must not choose an arbitrary party');
const limits=createApplication({store:{...store,rateLimit:async()=>false},authenticate:async()=>null,origins:['https://wedding.example'],siteUrl:'https://wedding.example/'});
assert.equal((await limits(new Request('https://service.example',{method:'POST',body:JSON.stringify({action:'guest-lookup',name:'x'})}))).status,429);

// A partial match reveals one name; only confirmation opens the invitation.
let matching=mutate(fixture,{type:'save-guest',guest:{id:'solo',name:'Morgan Sample',partyId:'__new__'}}).state;
const matchStore=memoryStore(matching),matchApp=createApplication({store:matchStore,authenticate:async()=>({id:'owner'}),origins:['https://wedding.example'],siteUrl:'https://wedding.example/'});
async function matchCall(action,data={}){const r=await matchApp(new Request('https://service.example/api',{method:'POST',body:JSON.stringify({action,...data})}));return {status:r.status,...await r.json()};}
for(const name of ['Alex','Alex Exampel','Sample','Morgan Sampl']){const found=await matchCall('guest-lookup',{name});assert.equal(found.status,200);assert(found.confirmationRequired);assert(!found.guests&&!found.token&&!found.email,'Confirmation must not expose the invitation or saved contact details');assert(found.confirmationToken);}
for(const name of ['Example','Alex Sample','Morgn Sampl']){const found=await matchCall('guest-lookup',{name});assert.equal(found.status,404);assert(!found.matchedName&&!found.guests,'Ambiguous and unknown names must not list candidates');}
let pending=await matchCall('guest-lookup',{name:'Alex'});assert.equal((await matchCall('guest-submit',{token:pending.confirmationToken,answers:[],email:'a@example.test'})).status,403);assert.equal((await matchCall('guest-manage',{token:pending.confirmationToken})).status,403);
const confirmed=await matchCall('guest-confirm',{token:pending.confirmationToken});assert.equal(confirmed.guests.length,2);assert(confirmed.token);
let liveMatch=await matchStore.load();await matchCall('admin-mutate',{revision:liveMatch.revision,change:{type:'make-solo',guestIds:['day']}});
assert.equal((await matchCall('guest-confirm',{token:pending.confirmationToken})).status,409,'A changed roster invalidates pending confirmation');
assert.equal((await matchCall('guest-submit',{token:confirmed.token,answers,email:'old@example.test'})).status,409,'Old group replies cannot overwrite the split invitation');
pending=await matchCall('guest-lookup',{name:'Alex'});const soloInvitation=await matchCall('guest-confirm',{token:pending.confirmationToken});assert.equal(soloInvitation.guests.length,1);
const soloSaved=await matchCall('guest-submit',{token:soloInvitation.token,answers:[{id:'day',attendance:'declined'}],email:'solo@example.test'});assert(soloSaved.saved);assert.equal((await matchStore.load()).state.guests.find(g=>g.id==='evening').attendance,'pending','A solo RSVP cannot change the former group');
assert.equal((await matchCall('guest-lookup',{name:'Alex'})).status,409,'Partial names cannot reveal saved responses');
// Duplicate first names even within the same group, and first/surname collisions, remain ambiguous.
matching=mutate(matching,{type:'save-guest',guest:{id:'duplicate-first',name:'Alex Other',partyId:'p'}}).state;assert.equal(matchGuestName(matching,'Alex').matches.length,2);
const pendingMorgan=await matchCall('guest-lookup',{name:'Sample'});liveMatch=await matchStore.load();await matchCall('admin-mutate',{revision:liveMatch.revision,change:{type:'save-guest',guest:{id:'collision',name:'Sample Person',partyId:'__new__'}}});assert.equal((await matchCall('guest-confirm',{token:pendingMorgan.confirmationToken})).status,404,'Uniqueness is checked again at confirmation');
liveMatch=await matchStore.load();const collision=liveMatch.state.guests.find(g=>g.id==='collision');await matchCall('admin-mutate',{revision:liveMatch.revision,change:{type:'save-guest',guest:{...collision,archived:true}}});pending=await matchCall('guest-lookup',{name:'Sample'});assert(pending.confirmationRequired,'Archived names do not block an active solo');assert.equal((await matchCall('guest-confirm',{token:pending.confirmationToken})).guests.length,1);
const addSession=matchStore.addSession.bind(matchStore);matchStore.addSession=s=>addSession({...s,expires:'2000-01-01T00:00:00Z'});const expiredName=await matchCall('guest-lookup',{name:'Morgan'});assert.equal((await matchCall('guest-confirm',{token:expiredName.confirmationToken})).status,401);

// Run the actual admin module in a DOM with the same service, including saves and filtering.
const dom=new JSDOM(await readFile(new URL('../admin/index.html',import.meta.url),'utf8'),{url:'http://127.0.0.1/admin/',runScripts:'outside-only'});
const w=dom.window;w.WEDDING_CONFIG={previewApi:'/__preview/api'};w.confirm=()=>true;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
const uiStore=memoryStore(fixture);const uiApi=createApplication({store:uiStore,authenticate:async()=>({id:'owner'}),origins:['http://127.0.0.1'],siteUrl:'http://127.0.0.1/'});
w.fetch=(url,init)=>uiApi(new Request('http://127.0.0.1'+url,init));w.structuredClone=structuredClone;
const clientSource=(await readFile(new URL('./wedding-client.mjs',import.meta.url),'utf8')).replace('export function createClient','function createClient');w.eval(clientSource+'\nwindow.createClient=createClient;');
Object.assign(w,{emptyState,statistics,activeGuests:(await import('./wedding-model.mjs')).activeGuests,eligibleForSeat:(await import('./wedding-model.mjs')).eligibleForSeat,matchesFilter:(await import('./wedding-model.mjs')).matchesFilter,STARTERS,MAINS,menuForGuest,WINES:(await import('./wedding-model.mjs')).WINES,CAPACITY:12,tableCapacity:(await import('./wedding-model.mjs')).tableCapacity,csv});
const adminSource=(await readFile(new URL('./admin.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
await w.eval('(async()=>{'+adminSource+'})()');
const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10));}throw Error('UI did not reach expected state.');};
w.document.getElementById('loginForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>!w.document.getElementById('workspace').hidden);
w.document.getElementById('addGuest').click();const form=w.document.getElementById('editorForm');form.querySelector('[name=name]').value='<img src=x onerror=alert(1)>';
assert.equal(form.querySelector('[name=partyId]').value,'__new__');form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>!w.document.getElementById('editor').open);
w.document.querySelector('[data-view=guests]').click();assert(!w.document.getElementById('view').querySelector('img'),'Guest names must be escaped');assert(w.document.getElementById('view').textContent.includes('<img src=x'));
w.document.querySelector('[data-view=parties]').click();assert.equal(w.document.querySelectorAll('.solo-guest').length,1);assert.equal(w.document.querySelectorAll('.party-card').length,1,'Solo invitations use the side list while shared invitations retain their cards');assert(!w.document.querySelector('.solo-guest img'),'Solo names must be escaped');
const partyGuestFilter=w.document.getElementById('partyGuestFilter');partyGuestFilter.value='grouped';partyGuestFilter.dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(w.document.querySelectorAll('.party-pool [data-select]').length,2,'The guest finder can filter grouped guests');
w.document.querySelector('[data-view=seating]').click();assert.equal(w.document.querySelectorAll('.table-card').length,10);assert.equal(w.document.querySelectorAll('.seat').length,110);
const check=w.document.querySelector('[data-select=day]');check.checked=true;check.dispatchEvent(new w.Event('change',{bubbles:true}));w.document.querySelector('[data-action=seat-selected]').click();await waitFor(()=>w.document.querySelector('.seat-name')?.textContent.startsWith('Alex Example'));
assert.equal((await uiStore.load()).state.guests.find(g=>g.id==='day').seat,1);
w.document.querySelector('[data-view=parties]').click();
w.document.getElementById('partyGuestFilter').value='solo';w.document.getElementById('partyGuestFilter').dispatchEvent(new w.Event('change',{bubbles:true}));
w.document.querySelector('.solo-guest [data-edit-party]').click();
assert.equal(w.document.getElementById('deleteRecord').textContent,'Delete guest');
assert.equal(w.document.getElementById('deleteRecord').hidden,false);
w.document.getElementById('deleteRecord').click();await waitFor(()=>!w.document.getElementById('editor').open);
assert.equal((await uiStore.load()).state.guests.length,2,'Solo invitation editor deletes its guest directly');
assert.equal(w.document.querySelectorAll('.solo-guest').length,0);
w.document.querySelector('[data-view=guests]').click();w.document.querySelector('[data-edit-guest=day]').click();
assert.equal(w.document.getElementById('deleteRecord').hidden,false);
w.document.getElementById('deleteRecord').click();await waitFor(()=>!w.document.getElementById('editor').open);
assert.deepEqual((await uiStore.load()).state.guests.map(g=>g.id),['evening'],'Guest deletion preserves companions');
w.close();

// Exercise the actual live household form, including an evening guest without meals.
const guestStore=memoryStore(mutate(fixture,{type:'save-guest',guest:{id:'solo-ui',name:'Morgan Sample',partyId:'__new__'}}).state);
const guestApp=createApplication({store:guestStore,authenticate:async()=>null,origins:['https://wedding.example'],siteUrl:'https://wedding.example/'});
const guestDom=new JSDOM(await readFile(new URL('../_preview/index.html',import.meta.url),'utf8'),{url:'https://wedding.example/',runScripts:'outside-only'});
const gw=guestDom.window;await new Promise(resolve=>gw.addEventListener('load',resolve));
gw.WEDDING_CONFIG={managedApi:'https://service.example/api'};
gw.testApi={request:async(action,body)=>{const res=await guestApp(new Request('https://service.example/api',{method:'POST',headers:{Origin:'https://wedding.example'},body:JSON.stringify({action,...body})}));const data=await res.json();if(!res.ok)throw Error(data.error);return data;}};
const guestSource=(await readFile(new URL('./household-rsvp.js',import.meta.url),'utf8')).replace('import("./wedding-client.mjs").then(module => module.createClient(config))','Promise.resolve(window.testApi)');
gw.eval(guestSource);gw.document.dispatchEvent(new gw.Event('DOMContentLoaded'));
const gd=gw.document;gd.getElementById('invitationName').value='Alex Example';gd.getElementById('findInvitation').click();await waitFor(()=>!gd.getElementById('partyStage').hidden);
gd.getElementById('acceptParty').click();const liveCards=[...gd.querySelectorAll('.household-guest')];
liveCards[0].querySelector('[data-guest-field=starter]').value=STARTERS[1];liveCards[0].querySelector('[data-guest-field=main]').value=MAINS[1];
assert(liveCards[1].querySelector('[data-guest-field=main]').disabled,'Evening-only guests must not be asked for a main');
gd.getElementById('householdEmail').value='guest@example.invalid';gd.getElementById('reviewResponse').click();assert(!gd.getElementById('reviewStage').hidden);assert(gd.getElementById('householdReview').textContent.includes('Evening invitation'));
gd.getElementById('finishTrial').click();await waitFor(()=>!gd.getElementById('completeStage').hidden);assert(gd.querySelector('#completeStage a').href.includes('#rsvp-edit='));assert.equal(statistics((await guestStore.load()).state).accepted,2);
gd.getElementById('restartTrial').click();gd.getElementById('invitationName').value='Morgan';gd.getElementById('findInvitation').click();await waitFor(()=>!gd.getElementById('nameConfirmation').hidden);assert.equal(gd.getElementById('matchedGuestName').textContent,'Morgan Sample');assert(gd.getElementById('partyStage').hidden);assert.equal(gd.querySelectorAll('.household-guest').length,0);
gd.getElementById('rejectGuestName').click();assert(gd.getElementById('nameConfirmation').hidden);assert.equal(gd.activeElement.id,'invitationName');gd.getElementById('invitationName').value='Sample';gd.getElementById('findInvitation').click();await waitFor(()=>!gd.getElementById('nameConfirmation').hidden);gd.getElementById('confirmGuestName').click();await waitFor(()=>!gd.getElementById('partyStage').hidden);
assert.equal(gd.querySelectorAll('.household-guest').length,1);assert(gd.querySelector('.party-bulk-actions').hidden);assert.equal(gd.getElementById('partyTitle').textContent,'Your RSVP');assert(gd.getElementById('reviewStage').querySelector('.form-help').textContent.includes('your details'));
const soloCard=gd.querySelector('.household-guest'),soloAccept=soloCard.querySelector('input[type=radio]');soloAccept.checked=true;soloAccept.dispatchEvent(new gw.Event('change',{bubbles:true}));soloCard.querySelector('[data-guest-field=starter]').value=STARTERS[0];soloCard.querySelector('[data-guest-field=main]').value=MAINS[0];gd.getElementById('householdEmail').value='solo@example.test';gd.getElementById('reviewResponse').click();gd.getElementById('finishTrial').click();await waitFor(()=>!gd.getElementById('completeStage').hidden);assert.equal((await guestStore.load()).state.guests.find(g=>g.id==='solo-ui').attendance,'accepted');assert.equal(statistics((await guestStore.load()).state).accepted,3);
guestDom.window.close();

// SQLite-backed adapter survives a process restart; the HTTP server cannot serve private files.
const directory=await mkdtemp(path.join(os.tmpdir(),'wedding-admin-test-'));const port=4177;
let child;
async function start(){child=spawn(process.execPath,['scripts/admin-preview.mjs'],{env:{...process.env,WEDDING_PREVIEW_PORT:String(port),WEDDING_PREVIEW_DATA:directory},stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',chunk=>output+=chunk);await waitFor(()=>output.includes('Admin:'));}
async function stop(){if(!child)return;const proc=child;child=null;await new Promise(resolve=>{proc.once('exit',resolve);proc.kill();});}
async function httpCall(action,data={}){const res=await fetch(`http://127.0.0.1:${port}/__preview/api`,{method:'POST',headers:{'Content-Type':'application/json','X-Wedding-Admin':'1'},body:JSON.stringify({action,...data})});return res.json();}
try{await start();let data=await httpCall('admin-load');data=await httpCall('admin-mutate',{revision:data.revision,change:{type:'save-guest',guest:{id:'persist',name:'Persists Across Restarts',partyId:'__new__'}}});assert.equal(data.state.guests.length,1);await stop();await start();assert.equal((await httpCall('admin-load')).state.guests[0].name,'Persists Across Restarts');for(const filename of ['/.private/guest-import.json','/outputs/guest-list-20261220/build.mjs','/supabase/migrations/202612200001_wedding_admin.sql','/.git/config'])assert.equal((await fetch(`http://127.0.0.1:${port}${filename}`)).status,404);}
finally{await stop();}
console.log('PASS: twelve-seat guest tables and two-seat sweetheart capacity and atomic moves; archive/decline handling; live add/rename/group lookup; duplicate-name protection; RSVP validation, amendment and replay handling; admin authorization and origin checks; stale-edit conflicts; email failure retention; CSV and HTML escaping; admin UI guest editing and seating; private-file blocking and SQLite restart persistence.');

// The authoritative deadline applies to old links and forms opened before midnight.
const {RSVP_CLOSES_AT,rsvpIsClosed}=await import('./wedding-model.mjs');
assert.equal(rsvpIsClosed(RSVP_CLOSES_AT-1),false);assert.equal(rsvpIsClosed(RSVP_CLOSES_AT),true);
let clock=RSVP_CLOSES_AT-1;
const deadlineStore=memoryStore(fixture);
const deadlineApp=createApplication({store:deadlineStore,authenticate:async()=>({id:'owner'}),origins:['https://wedding.example'],siteUrl:'https://wedding.example/',now:()=>clock});
async function deadlineCall(action,data={}){const r=await deadlineApp(new Request('https://service.example/api',{method:'POST',body:JSON.stringify({action,...data})}));return {status:r.status,...await r.json()};}
const beforeClose=await deadlineCall('guest-lookup',{name:'Alex Example'});assert.equal(beforeClose.status,200);
const deadlineAnswers=[{id:'day',attendance:'accepted',starter:STARTERS[0],main:MAINS[0],wine:[],needs:''},{id:'evening',attendance:'declined',starter:'',main:'',wine:[],needs:''}];
const deadlineReceipt=await deadlineCall('guest-submit',{token:beforeClose.token,answers:deadlineAnswers,email:'guest@example.test'});assert.equal(deadlineReceipt.status,200);
const deadlineToken=deadlineReceipt.manageUrl.split('#rsvp-edit=')[1];
assert.equal((await deadlineCall('guest-manage',{token:deadlineToken})).status,200);
const deadlineHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(deadlineToken)))).map(n=>n.toString(16).padStart(2,'0')).join('');
assert.equal(Date.parse((await deadlineStore.session(deadlineHash)).expires),RSVP_CLOSES_AT);
const deadlineSnapshot=await deadlineStore.load(),deadlineHistory=structuredClone(await deadlineStore.history());
clock=RSVP_CLOSES_AT;
for(const action of ['guest-lookup','guest-confirm','guest-manage','guest-submit']){const r=await deadlineCall(action,{name:'Alex Example',token:deadlineToken,answers:deadlineAnswers,email:'guest@example.test'});assert.equal(r.status,410);assert(r.closed);}
assert.deepEqual(await deadlineStore.load(),deadlineSnapshot);assert.deepEqual(await deadlineStore.history(),deadlineHistory);assert.equal((await deadlineStore.session(deadlineHash)).consumed,undefined);
assert.equal((await deadlineCall('admin-load')).status,200);
assert.equal((await deadlineCall('admin-mutate',{revision:deadlineSnapshot.revision,change:{type:'save-party',party:{...deadlineSnapshot.state.parties[0],name:'Admin can still edit'}}})).status,200);
// Cross the deadline during asynchronous request processing, before the save.
clock=RSVP_CLOSES_AT-1;const racingStore=memoryStore(fixture),racingApp=createApplication({store:racingStore,authenticate:async()=>null,origins:[],siteUrl:'https://wedding.example/',now:()=>clock});
const racingCall=async(action,data)=>racingApp(new Request('https://service.example/api',{method:'POST',body:JSON.stringify({action,...data})}));
const racingInvitation=await (await racingCall('guest-lookup',{name:'Alex Example'})).json();
const originalSession=racingStore.session;racingStore.session=async key=>{const session=await originalSession(key);clock=RSVP_CLOSES_AT;return {...session,expires:'2099-01-01T00:00:00Z'};};
const racingReply=await racingCall('guest-submit',{token:racingInvitation.token,answers:deadlineAnswers,email:'guest@example.test'});assert.equal(racingReply.status,410);assert.equal((await racingStore.load()).revision,0);
console.log('Deadline: end-of-day boundary, pre-opened forms, amendment links, racing saves and admin access passed.');
