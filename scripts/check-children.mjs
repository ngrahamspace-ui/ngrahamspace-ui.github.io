import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import * as model from './wedding-model.mjs';
import { createApplication } from '../supabase/functions/_shared/application.mjs';
const { emptyState, mutate, applyResponse, statistics, normaliseMenu, STARTERS, MAINS, CHILD_STARTERS, CHILD_MAINS } = model;

let family = mutate(emptyState(), { type:'save-party', party:{ id:'family', name:'Example family', confirmed:true } }).state;
for (const [id, name, age, event] of [['adult','Alex Parent','adult','day'],['child','Charlie Child','child','day'],['child2','Casey Child','child','day'],['evening','Ellis Evening','child','evening']]) {
    family = mutate(family, { type:'save-guest', guest:{ id, name, partyId:'family', age, event } }).state;
}
const answers = [
    { id:'adult', attendance:'accepted', starter:STARTERS[0], main:MAINS[0], wine:['Red'] },
    { id:'child', attendance:'accepted', starter:CHILD_STARTERS[0], main:CHILD_MAINS[0], wine:[] },
    { id:'child2', attendance:'declined', starter:'', main:'', wine:[] },
    { id:'evening', attendance:'accepted', starter:'', main:'', wine:[] }
];
for (const starter of CHILD_STARTERS) for (const main of CHILD_MAINS) {
    const state = applyResponse(family, 'family', answers.map(a=>a.id==='child'?{...a,starter,main,wine:['Red']}:a), 'parent@example.invalid', '');
    const child = state.guests.find(g=>g.id==='child');
    assert.equal(child.starter,starter); assert.equal(child.main,main); assert.deepEqual(child.wine,[]);
    const totals = statistics(state);
    assert.equal(totals.childDay,1); assert.equal(totals.adultDay,1); assert.equal(totals.children,2);
    assert.equal(totals.childStarters.reduce((n,item)=>n+item.count,0),1);
    assert.equal(totals.childMains.reduce((n,item)=>n+item.count,0),1);
    assert.equal(totals.wines[0].count,1);
}
assert.throws(()=>applyResponse(family,'family',answers.map(a=>a.id==='child'?{...a,starter:STARTERS[0]}:a),'parent@example.invalid',''),/Invalid|valid option/);
assert.throws(()=>applyResponse(family,'family',answers.map(a=>a.id==='adult'?{...a,main:CHILD_MAINS[0]}:a),'parent@example.invalid',''),/Invalid|valid option/);
let responded = applyResponse(family,'family',answers,'parent@example.invalid','');
responded = mutate(responded,{type:'seat-guests',guestIds:['adult'],tableId:'table-1'}).state;
const marked = mutate(responded,{type:'set-guest-age',guestIds:['adult'],age:'child'}).state;
const adultAsChild = marked.guests.find(g=>g.id==='adult');
assert.equal(adultAsChild.age,'child'); assert.equal(adultAsChild.starter,''); assert.equal(adultAsChild.main,''); assert.deepEqual(adultAsChild.wine,[]);
assert.equal(adultAsChild.attendance,'accepted'); assert.equal(adultAsChild.tableId,'table-1'); assert.equal(statistics(marked).missingMeals,1);
assert.equal(responded.guests.find(g=>g.id==='adult').age,'adult','Classification must not mutate the input');
assert.throws(()=>mutate(family,{type:'set-guest-age',guestIds:['adult','missing'],age:'child'}),/active guests/);
assert.throws(()=>mutate(family,{type:'set-guest-age',guestIds:['adult','adult'],age:'child'}),/Select guests/);
const back = mutate(responded,{type:'save-guest',guest:{...responded.guests.find(g=>g.id==='child'),age:'adult'}}).state;
assert.equal(back.guests.find(g=>g.id==='child').main,'');
const old = structuredClone(responded);
Object.assign(old.guests.find(g=>g.id==='child'), { starter:STARTERS[0], main:MAINS[0], wine:['White'] });
assert.equal(normaliseMenu(old).guests.find(g=>g.id==='child').main,'');
assert.equal(old.guests.find(g=>g.id==='child').main,MAINS[0]);

// Exercise the API, real admin module and RSVP module against an isolated store.
let snapshot={state:structuredClone(family),revision:0};
const sessions=new Map(),outbox=[];
const store={
    load:async()=>structuredClone(snapshot),isAdmin:async()=>true,history:async()=>({activity:[],emails:[]}),rateLimit:async()=>true,
    addSession:async session=>sessions.set(session.tokenHash,structuredClone(session)),session:async key=>structuredClone(sessions.get(key)),
    async commit(change){if(change.expected!==snapshot.revision)return null;if(change.consumeToken){const session=sessions.get(change.consumeToken);if(!session||session.consumed)return null;session.consumed=true;}if(change.nextSession)await this.addSession(change.nextSession);outbox.push(...(change.outbox||[]));snapshot={state:structuredClone(change.state),revision:snapshot.revision+1};return snapshot.revision;}
};
const origin='https://wedding.example';
const app=createApplication({store,authenticate:async()=>({id:'owner'}),origins:[origin],siteUrl:origin+'/'});
const call=async(action,data={})=>{const response=await app(new Request(origin+'/api',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action,...data})}));return {status:response.status,...await response.json()};};
const lookup=await call('guest-lookup',{name:'Alex Parent'});
assert.equal(lookup.status,200); assert.equal(lookup.guests.find(g=>g.id==='child').age,'child');
assert.equal(lookup.guests.find(g=>g.id==='adult').age,'adult');
const forged=await call('guest-submit',{token:lookup.token,answers:answers.map(a=>a.id==='child'?{...a,age:'adult',main:MAINS[0]}:a),email:'parent@example.invalid'});
assert.equal(forged.status,400); assert.equal(snapshot.revision,0);

const waitFor=async predicate=>{for(let i=0;i<150;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,10));}throw Error('Expected UI state was not reached');};
const dom=new JSDOM(readFileSync('_preview/index.html','utf8'),{url:origin+'/',runScripts:'outside-only'});
const w=dom.window;await new Promise(resolve=>w.addEventListener('load',resolve));
w.WEDDING_CONFIG={managedApi:origin+'/api'};
w.testApi={request:async(action,data)=>{const result=await call(action,data);if(result.status!==200)throw Error(result.error);return result;}};
const script=readFileSync('scripts/household-rsvp.js','utf8').replace('import("./wedding-client.mjs").then(module => module.createClient(config))','Promise.resolve(window.testApi)');
w.eval(script);w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
const d=w.document;d.getElementById('invitationName').value='Alex Parent';d.getElementById('findInvitation').click();
await waitFor(()=>!d.getElementById('partyStage').hidden);d.getElementById('acceptParty').click();
const cards=[...d.querySelectorAll('.household-guest')];
for(const index of [1,2]){
    const card=cards[index];
    assert.deepEqual([...card.querySelector('[data-guest-field=starter]').options].slice(1).map(o=>o.value),CHILD_STARTERS);
    assert.deepEqual([...card.querySelector('[data-guest-field=main]').options].slice(1).map(o=>o.value),CHILD_MAINS);
    assert(card.querySelector('.dessert-note').textContent.includes('Ice cream'));
    assert(!card.querySelector('.dessert-note').textContent.includes('Eton mess'));
    assert(card.querySelector('.menu-field').hidden);
    assert([...card.querySelectorAll('[data-guest-field=wine]')].every(input=>input.disabled&&!input.checked));
}
assert(cards[3].querySelector('[data-guest-field=main]').disabled,'Evening children do not choose a day menu');
assert(!cards[0].querySelector('.menu-field').hidden);
for(const [index,starter,main] of [[0,STARTERS[0],MAINS[0]],[1,CHILD_STARTERS[0],CHILD_MAINS[0]],[2,CHILD_STARTERS[1],CHILD_MAINS[1]]]){
    cards[index].querySelector('[data-guest-field=starter]').value=starter;
    cards[index].querySelector('[data-guest-field=main]').value=main;
}
d.getElementById('householdEmail').value='parent@example.invalid';d.getElementById('reviewResponse').click();
assert(!d.getElementById('reviewStage').hidden);
const reviews=d.querySelectorAll('.guest-review');
assert(reviews[1].textContent.includes('Dessert: Ice cream'));assert(!reviews[1].textContent.includes('Wine:'));
d.getElementById('finishTrial').click();await waitFor(()=>!d.getElementById('completeStage').hidden);
assert.equal(snapshot.state.guests.find(g=>g.id==='child2').main,CHILD_MAINS[1]);
const manageUrl=d.querySelector('#completeStage a').href,token=new URL(manageUrl).hash.slice('#rsvp-edit='.length);
const managed=await call('guest-manage',{token});assert.equal(managed.guests.find(g=>g.id==='child').age,'child');
assert(outbox[0].message.text.includes(CHILD_MAINS[0]));
dom.window.close();

const admin=new JSDOM(readFileSync('admin/index.html','utf8'),{url:origin+'/admin/',runScripts:'outside-only'});
const aw=admin.window;aw.WEDDING_CONFIG={};aw.structuredClone=structuredClone;aw.confirm=()=>true;
aw.HTMLDialogElement.prototype.showModal=function(){this.open=true;};aw.HTMLDialogElement.prototype.close=function(){this.open=false;};
Object.assign(aw,model,{createClient:()=>({ready:true,local:true,login:async()=>{},restore:async()=>false,request:async(action,data)=>{const result=await call(action,data);if(result.status!==200)throw Error(result.error);return result;}})});
await aw.eval('(async()=>{'+readFileSync('scripts/admin.mjs','utf8').replace(/^import .*;\r?\n/gm,'')+'})()');
const ad=aw.document;ad.getElementById('loginForm').dispatchEvent(new aw.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>!ad.getElementById('workspace').hidden);
ad.querySelector('[data-view=guests]').click();ad.querySelector('[data-edit-guest=adult]').click();
const age=ad.querySelector('#editorForm [name=age]');age.value='child';age.dispatchEvent(new aw.Event('change',{bubbles:true}));
assert.deepEqual([...ad.querySelector('#editorForm [name=main]').options].slice(1).map(o=>o.value),CHILD_MAINS);
assert.equal(ad.querySelector('#editorForm [name=main]').value,'');assert(ad.querySelector('#editorForm [name=wine]').disabled);
ad.getElementById('editorForm').dispatchEvent(new aw.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>!ad.getElementById('editor').open);
assert.equal(snapshot.state.guests.find(g=>g.id==='adult').age,'child');
// Existing amendment links still work after classification and return the new menu type.
assert.equal((await call('guest-manage',{token})).guests.find(g=>g.id==='adult').age,'child');
for(const id of ['adult','child']){const box=ad.querySelector(`[data-select="${id}"]`);box.checked=true;box.dispatchEvent(new aw.Event('change',{bubbles:true}));}
ad.querySelector('[data-action=mark-adults]').click();await waitFor(()=>snapshot.state.guests.find(g=>g.id==='adult').age==='adult');
assert.equal(snapshot.state.guests.find(g=>g.id==='child').age,'adult');assert.equal(snapshot.state.guests.find(g=>g.id==='child').main,'');
assert.equal(snapshot.state.guests.find(g=>g.id==='child2').age,'child');
ad.querySelector('[data-view=food]').click();assert(ad.getElementById('view').textContent.includes('Children’s starters'));assert(ad.getElementById('view').textContent.includes('Ice cream'));
admin.window.close();
console.log('PASS: children/adult menus, all four child combinations, no child wine, decline/evening cases, classification and migration, atomic bulk updates, validation against forged age/menu choices, live RSVP submission/review, amendment compatibility, admin age editor/bulk action and catering totals. Isolated test data only.');
