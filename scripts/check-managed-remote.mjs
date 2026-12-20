// Receives ephemeral service credentials on stdin only; never writes or logs them.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
console.log('Ready for private verification credentials on stdin (input hidden).');
const config=await new Promise((resolve,reject)=>{let text='';if(process.stdin.isTTY)process.stdin.setRawMode(true);process.stdin.resume();process.stdin.on('data',function receive(chunk){text+=chunk.toString();if(!/[\r\n]/.test(text))return;process.stdin.off('data',receive);if(process.stdin.isTTY)process.stdin.setRawMode(false);process.stdin.pause();try{resolve(JSON.parse(text.trim()));}catch(error){reject(error);}});});
const headers={'Content-Type':'application/json','OAI-Sites-Authorization':`Bearer ${config.platformToken}`,...(config.bootstrapToken?{Authorization:`Bearer ${config.bootstrapToken}`}:{})};
const call=async(action,data={},admin=true)=>{
    const selected=admin?headers:Object.fromEntries(Object.entries(headers).filter(([key])=>key!=='Authorization'));
    const quote=value=>'"'+String(value).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\n/g,'\\n')+'"';
    const options=['url = '+quote(config.url+'/api'),'request = "POST"','silent','show-error','max-time = 30','write-out = "\\n%{http_code}"',...Object.entries(selected).map(([key,value])=>'header = '+quote(key+': '+value)),'data = '+quote(JSON.stringify({action,...data}))].join('\n');
    const output=await new Promise((resolve,reject)=>{const child=execFile('curl.exe',['-q','--config','-'],{maxBuffer:2000000},(error,stdout)=>error?reject(Error('Hosted verification connection failed.')):resolve(stdout));child.stdin.end(options);});
    const end=output.lastIndexOf('\n'),status=Number(output.slice(end+1)),body=output.slice(0,end);let value;try{value=JSON.parse(body);}catch{throw Error(`Hosted API returned ${status}; a JSON API response was expected.`);}
    return {status,...value};
};
assert.equal((await call('admin-load',{},false)).status,401,'Anonymous guests must not read the workspace');
if(config.verifyDisabled){assert.equal((await call('admin-load')).status,401,'The initial import credential must be disabled');console.log('Hosted security: anonymous admin access and retired import credential rejected.');process.exit(0);}
let loaded=await call('admin-load');assert.equal(loaded.status,200,loaded.error);
console.log('Private hosted API authenticated successfully.');
if(!loaded.state.guests.length){
    const seed=JSON.parse(await fs.readFile(new URL('../.private/guest-import.json',import.meta.url),'utf8'));
    const imported=await call('admin-mutate',{revision:loaded.revision,change:{type:'import',data:seed}});assert.equal(imported.status,200,imported.error);loaded=await call('admin-load');
}
assert.equal(loaded.state.guests.length,109);assert.equal(loaded.state.parties.length,58);assert.equal(loaded.state.tables.length,11);
// Exercise a disposable test invitation; remove it before finishing.
const id='hosted-smoke-test',partyId='hosted-smoke-party';
const mutate=async change=>{const current=await call('admin-load');const result=await call('admin-mutate',{revision:current.revision,change});assert.equal(result.status,200,result.error);return result;};
await mutate({type:'save-party',party:{id:partyId,name:'Hosting verification',confirmed:true}});
await mutate({type:'save-guest',guest:{id,name:'Hosting Verification Guest',partyId,event:'evening'}});
const found=await call('guest-lookup',{name:'Hosting Verification Guest'},false);assert.equal(found.status,200,found.error);
const response=await call('guest-submit',{token:found.token,answers:[{id,attendance:'declined',starter:'',main:'',wine:[],needs:''}],email:'verification@example.invalid',song:''},false);assert.equal(response.status,200,response.error);
const after=await call('admin-load');assert.equal(after.state.guests.find(g=>g.id===id).attendance,'declined');assert.ok(after.activity.some(x=>x.kind==='rsvp'));
// Archive the test guest rather than modifying historical records. It never enters active counts.
await mutate({type:'save-guest',guest:{...after.state.guests.find(g=>g.id===id),archived:true}});
const final=await call('admin-load');assert.equal(final.state.guests.filter(g=>!g.archived).length,109);
console.log(`Hosted workspace verified: 109 active guests, 58 original parties, 11 ten-seat tables; guest RSVP persisted and activity recorded. Test guest archived.`);
