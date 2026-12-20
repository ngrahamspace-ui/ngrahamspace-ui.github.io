// Creates a private import file from the guest list already prepared in this chat.
// The source and output contain personal data and must remain untracked.
import fs from 'node:fs/promises';
import {emptyState,saveGuest,validateState} from './wedding-model.mjs';
const source=await fs.readFile(new URL('../outputs/guest-list-20261220/build.mjs',import.meta.url),'utf8');
const suppliedEmail=source.match(/const email=.*?\?'([^']+@[^']+)':/)?.[1]||'';
const names=key=>{const match=source.match(new RegExp('const '+key+'=`([\\s\\S]*?)`\\.split'));if(!match)throw Error('Original guest source not found.');return match[1].split('\n');};
const state=emptyState();
for(const [side,list,prefix] of [['First list',names('first'),'A'],["Nick's guests",names('nick'),'N']]){
    let remaining=0,party;
    for(let i=0;i<list.length;i++){
        const original=list[i],plus=original.match(/\(\+(\d+)\)/);
        if(!remaining){const id=prefix+String(state.parties.filter(p=>p.side===side).length+1).padStart(2,'0');party={id,name:original.replace(/\(\+\d+\)/,'').trim(),email:side==="Nick's guests"&&i===0?suppliedEmail:'',side,confirmed:false,inviteStatus:'not-sent',notes:plus?`Estimate: +${plus[1]} treated as the following ${plus[1]} named people. Review this group.`:'No party relationship supplied. Kept separate for review.'};state.parties.push(party);remaining=1+Number(plus?.[1]||0);}
        const name=original.replace(/\([^)]*\)/g,'').replace(/\bdstd\b/ig,'').replace(/\bEvening\b/ig,'').replace(/[+?]/g,'').trim();
        const notes=[original];if(/\+$/.test(original))notes.push('Unspecified additional guest(s). No unnamed guest has been added.');
        state.guests.push(saveGuest(state,{id:`G${String(state.guests.length+1).padStart(3,'0')}`,name,partyId:party.id,event:/evening/i.test(original)?'evening':'day',notes:notes.join('\n'),original}));remaining--;
    }
}
validateState(state);if(state.guests.length!==109)throw Error('Expected 109 named guests.');
await fs.mkdir(new URL('../.private/',import.meta.url),{recursive:true});
await fs.writeFile(new URL('../.private/guest-import.json',import.meta.url),JSON.stringify(state,null,2));
console.log(`Prepared a private import: ${state.guests.length} guests, ${state.parties.length} estimated parties. No public data file created.`);
