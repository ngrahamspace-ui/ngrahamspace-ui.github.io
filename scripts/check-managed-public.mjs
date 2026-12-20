import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const origin='https://nick-belinda-wedding-workspace.urbanplum128.chatgpt.site';
function request(route,{method='GET',headers={},body}={}){
    const args=['-sS','--max-time','20','-X',method,'--write-out','\n%{http_code}',...Object.entries(headers).flatMap(([key,value])=>['-H',`${key}: ${value}`])];
    if(body)args.push('--data-binary','@-');
    const text=execFileSync('curl.exe',[...args,origin+route],{input:body?JSON.stringify(body):undefined,encoding:'utf8'}),end=text.lastIndexOf('\n');
    return {status:Number(text.slice(end+1)),body:text.slice(0,end)};
}
assert.equal(request('/api',{method:'OPTIONS',headers:{Origin:'https://nickandbelinda.com','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}}).status,204);
const post=(body,headers={})=>request('/api',{method:'POST',headers:{'Content-Type':'application/json',...headers},body});
assert.equal(post({action:'admin-load'}).status,401);
assert.equal(post({action:'admin-load'},{'oai-authenticated-user-id':'forged-admin','oai-authenticated-user-email':'n.graham.space@gmail.com'}).status,401);
const found=post({action:'guest-lookup',name:'Hosting Verification Guest'},{Origin:'https://nickandbelinda.com'});
assert.equal(found.status,404,'The guest service must be public while archived guests remain unavailable');assert.ok(JSON.parse(found.body).error);
assert.equal(post({action:'guest-lookup',name:'Nobody'},{Origin:'https://unapproved.example.test'}).status,403);
assert.equal(request('/admin/').status,302);
const client=request('/scripts/wedding-client.mjs');assert.equal(client.status,200);assert.ok(client.body.includes('export function createClient'));
const loaded=await import('data:text/javascript;base64,'+Buffer.from(client.body).toString('base64'));assert.equal(typeof loaded.createClient,'function');
const model=request('/scripts/wedding-model.mjs');assert.equal(model.status,200);const domain=await import('data:text/javascript;base64,'+Buffer.from(model.body).toString('base64'));assert.equal(domain.CAPACITY,10);assert.equal(domain.RSVP_CLOSES_AT,Date.parse('2027-03-01T00:00:00Z'));assert.equal(domain.rsvpIsClosed(domain.RSVP_CLOSES_AT-1),false);assert.equal(domain.rsvpIsClosed(domain.RSVP_CLOSES_AT),true);
assert.deepEqual(domain.MAINS,['Slow cooked blade of beef','Pan roasted salmon fillet','Chargrilled cauliflower steak']);
const fixture=domain.mutate(domain.emptyState(),{type:'save-guest',guest:{id:'public-module-test',name:'Module verification',partyId:'__new__'}}).state;
assert.equal(domain.mutate(fixture,{type:'place-guest',guestId:'public-module-test',tableId:'table-1',seat:8}).state.guests[0].seat,8);
const admin=request('/scripts/admin.mjs');assert.equal(admin.status,200);assert.ok(admin.body.includes('data-drop-party'));assert.ok(admin.body.includes('data-drop-seat'));assert.ok(admin.body.includes("addEventListener('dragstart'"));
assert.ok(request('/styles/admin.css').body.includes('.table-surface'));
console.log('Public hosting verified: access controls, guest CORS, graphical table assets, drag/drop UI and exact-seat domain behavior.');
