export const STARTERS = ['Winter squash soup', 'Smoked salmon and prawn mousse', 'Warm Asian duck salad'];
export const MAINS = ['Slow cooked blade of beef', 'Pan roasted salmon fillet', 'Smoked tofu Katsu curry'];
export const CHILD_STARTERS = ['Melon boat (V)', 'Dough balls with garlic butter (V)'];
export const CHILD_MAINS = ['Chicken goujons with chips and salad', 'Cheese & tomato pizza and chips (V)'];
export const menuForGuest = guest => guest.age === 'child'
    ? {starters:CHILD_STARTERS,mains:CHILD_MAINS,dessert:'Ice cream'}
    : {starters:STARTERS,mains:MAINS,dessert:'Trio of desserts'};
const previousMains = {'10-hour slow-braised shin of beef': MAINS[0], 'Sea bass fillet': MAINS[1], 'Chargrilled cauliflower steak': MAINS[2], 'Falafel and polenta burger': MAINS[2]};
export const canonicalMain = value => previousMains[value] || value;
export function normaliseMenu(state) {
    let changed=false;
    const guests=state.guests.map(g=>{
        let main=canonicalMain(g.main),starter=g.starter,wine=g.wine;
        if(g.age==='child'){
            if(starter&&!CHILD_STARTERS.includes(starter))starter='';
            if(main&&!CHILD_MAINS.includes(main))main='';
            if(wine.length)wine=[];
        }
        if(main===g.main&&starter===g.starter&&wine===g.wine)return g;
        changed=true;return {...g,starter,main,wine};
    });
    return changed?{...state,guests}:state;
}
export const WINES = ['Red', 'White', 'Rosé'];
export const CAPACITY = 12;
export const tableCapacity = table => table?.id === 'table-11' ? 2 : CAPACITY;
export function normaliseSeating(state) {
    const tables=state.tables.filter(t=>t.id!=='table-10').map(t=>t.id==='table-11'&&t.name==='Table 11'?{...t,name:'Sweetheart table'}:t);
    // Return occupants of the removed table and excess sweetheart seats to the pool.
    const guests=state.guests.map(g=>g.tableId==='table-10'||g.tableId==='table-11'&&g.seat>2?{...g,tableId:null,seat:null}:g);
    return {...state,tables,guests};
}
export const normalise = value => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-GB');
export const activeGuests = state => state.guests.filter(g => !g.archived);
export function matchGuestName(state, input) {
    const name=normalise(input),guests=activeGuests(state);
    const exact=guests.filter(g=>normalise(g.name)===name);
    if(exact.length||!name)return {matches:exact,partial:false};
    const parts=name.split(' '),first=parts[0],last=parts.at(-1);
    const matches=guests.filter(g=>{const words=normalise(g.name).split(' ');return words[0]===first||words.at(-1)===last;});
    return {matches,partial:true};
}
export const eligibleForSeat = g => !g.archived && g.event === 'day' && g.attendance !== 'declined';
const fail = message => { throw new Error(message); };
const clean = (value, length = 120) => String(value ?? '').trim().slice(0, length);
const choose = (value, choices) => choices.includes(value) ? value : fail('Choose a valid option.');
const email = value => { const v = clean(value, 254); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fail('Enter a valid email address.'); return v; };
export function emptyState() {
    return { guests: [], parties: [], tables: [...Array.from({length: 9}, (_,i) => ({id:`table-${i+1}`,name:`Table ${i+1}`})),{id:'table-11',name:'Sweetheart table'}] };
}
export function validateState(state) {
    if (!state || !Array.isArray(state.guests) || !Array.isArray(state.parties) || !Array.isArray(state.tables)) fail('Invalid guest data.');
    if (state.guests.length > 1000 || state.parties.length > 1000 || state.tables.length > 100) fail('The wedding workspace is too large.');
    for (const collection of [state.guests,state.parties,state.tables]) {
        if (new Set(collection.map(x=>x.id)).size !== collection.length || collection.some(x=>!x.id || typeof x.id!=='string' || x.id.length>100)) fail('Records must have unique IDs.');
    }
    const seats = new Set();
    for (const p of state.parties) { if (!clean(p.name)) fail('A party needs a name.'); email(p.email); }
    for (const t of state.tables) if (!clean(t.name)) fail('A table needs a name.');
    for (const g of state.guests) {
        if (!clean(g.name)) fail('A guest needs a name.');
        if (!state.parties.some(p=>p.id===g.partyId)) fail('Choose an existing RSVP party.');
        choose(g.event,['day','evening']); choose(g.attendance,['pending','accepted','declined']); choose(g.age,['adult','child']);
        if (!Array.isArray(g.wine) || g.wine.some(w=>!WINES.includes(w))) fail('Invalid wine preference.');
        const menu=menuForGuest(g);
        if (g.starter && !menu.starters.includes(g.starter)) fail('Invalid starter.');
        if (g.main && !menu.mains.includes(canonicalMain(g.main))) fail('Invalid main.');
        if(g.age==='child'&&g.wine.length)fail('Wine preferences are for adult guests only.');
        if (g.tableId) {
            if (!eligibleForSeat(g)) fail('Only day guests who have not declined can have a seat.');
            if (!state.tables.some(t=>t.id===g.tableId)) fail('Choose an existing table.');
            if (!Number.isInteger(g.seat) || g.seat < 1 || g.seat > tableCapacity(state.tables.find(t=>t.id===g.tableId))) fail(`Seats must be between 1 and ${tableCapacity(state.tables.find(t=>t.id===g.tableId))}.`);
            const key=`${g.tableId}/${g.seat}`; if(seats.has(key)) fail('That seat is already occupied. Choose another seat.'); seats.add(key);
        } else if (g.seat !== null) fail('Choose a table before choosing a seat.');
    }
    return state;
}
export function saveGuest(source, draft) {
    const previous=source.guests.find(g=>g.id===draft.id);
    const guest={
        id:previous?.id || draft.id,
        name:clean(draft.name), partyId:clean(draft.partyId,100),
        event:choose(draft.event || 'day',['day','evening']), age:choose(draft.age || 'adult',['adult','child']),
        attendance:choose(draft.attendance || 'pending',['pending','accepted','declined']),
        starter:clean(draft.starter,150), main:canonicalMain(clean(draft.main,150)), wine:[...new Set(draft.wine || [])],
        needs:clean(draft.needs,1500), notes:clean(draft.notes,2000), original:previous?.original || clean(draft.original,500),
        tableId:draft.tableId || null,seat:draft.tableId ? Number(draft.seat) : null,
        archived:!!draft.archived, respondedAt:(draft.attendance||'pending')==='pending'?null:previous?.respondedAt || draft.respondedAt || new Date().toISOString()
    };
    if(previous&&previous.age!==guest.age){
        const menu=menuForGuest(guest);
        if(!menu.starters.includes(guest.starter))guest.starter='';
        if(!menu.mains.includes(guest.main))guest.main='';
    }
    if(guest.age==='child')guest.wine=[];
    if(!eligibleForSeat(guest)){guest.tableId=null;guest.seat=null;}
    if(guest.attendance!=='accepted' || guest.event==='evening'){guest.starter='';guest.main='';guest.wine=[];}
    return guest;
}
export function mutate(state, action) {
    const next=structuredClone(normaliseSeating(normaliseMenu(state)));let summary='';
    if(action.type==='save-guest') {
        const input={...action.guest};
        if(input.partyId==='__new__'){
            input.partyId=crypto.randomUUID();next.parties.push({id:input.partyId,name:clean(input.name),email:'',side:'',confirmed:true,inviteStatus:'not-sent',notes:''});
        }
        const guest=saveGuest(next,input); const index=next.guests.findIndex(g=>g.id===guest.id);
        if(index<0)next.guests.push(guest);else next.guests[index]=guest;
        summary=`${index<0?'Added':'Updated'} ${guest.name}`;
    } else if(action.type==='set-guest-age') {
        const age=choose(action.age,['adult','child']),ids=action.guestIds;
        if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)fail('Select guests to update.');
        if(ids.some(id=>!next.guests.some(g=>g.id===id&&!g.archived)))fail('Choose active guests to update.');
        next.guests=next.guests.map(g=>ids.includes(g.id)?saveGuest(next,{...g,age}):g);
        summary=`Marked ${ids.length} guest(s) as ${age==='child'?'children':'adults'}`;
    } else if(action.type==='save-party') {
        const input=action.party;const previous=next.parties.find(p=>p.id===input.id);const p={id:input.id,name:clean(input.name),email:email(input.email),side:clean(input.side,60),confirmed:!!input.confirmed,inviteStatus:choose(input.inviteStatus||'not-sent',['not-sent','sent','in-person']),notes:clean(input.notes,2000),song:previous?.song||''};
        const index=next.parties.findIndex(party=>party.id===p.id);if(index<0)next.parties.push(p);else next.parties[index]=p;summary=`Saved ${p.name}`;
    } else if(action.type==='move-guests') {
        if(!next.parties.some(p=>p.id===action.partyId))fail('Choose an RSVP party.');
        if(!Array.isArray(action.guestIds)||!action.guestIds.length)fail('Select guests to move.');
        for(const id of action.guestIds){const g=next.guests.find(g=>g.id===id);if(!g)fail('Guest no longer exists.');g.partyId=action.partyId;}
        summary=`Moved ${action.guestIds.length} guest(s) into ${next.parties.find(p=>p.id===action.partyId).name}`;
    } else if(action.type==='make-solo') {
        const ids=action.guestIds;
        if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)fail('Select guests to move to Solo.');
        const guests=ids.map(id=>next.guests.find(g=>g.id===id));
        if(guests.some(g=>!g||g.archived))fail('Choose active guests to move to Solo.');
        for(const guest of guests){
            if(activeGuests(next).filter(g=>g.partyId===guest.partyId).length===1)continue;
            const previous=next.parties.find(p=>p.id===guest.partyId),id=crypto.randomUUID();
            next.parties.push({id,name:guest.name,email:previous.email,side:previous.side,confirmed:previous.confirmed,inviteStatus:previous.inviteStatus,notes:'',song:previous.song||''});
            guest.partyId=id;
        }
        summary=`Moved ${guests.length} guest(s) to individual RSVPs`;
    } else if(action.type==='delete-guest') {
        const guest=next.guests.find(g=>g.id===action.id);
        if(!guest)fail('Guest no longer exists.');
        next.guests=next.guests.filter(g=>g.id!==guest.id);
        if(!next.guests.some(g=>g.partyId===guest.partyId))next.parties=next.parties.filter(p=>p.id!==guest.partyId);
        summary=`Deleted ${guest.name}`;
    } else if(action.type==='delete-party') {
        if(next.guests.some(g=>g.partyId===action.id))fail('Move all guests out of this party first, including archived guests.');
        next.parties=next.parties.filter(p=>p.id!==action.id);summary='Removed an empty RSVP party';
    } else if(action.type==='save-table') {
        const t={id:action.table.id,name:clean(action.table.name)};const index=next.tables.findIndex(x=>x.id===t.id);if(index<0)next.tables.push(t);else next.tables[index]=t;summary=`Saved ${t.name}`;
    } else if(action.type==='delete-table') {
        if(next.guests.some(g=>g.tableId===action.id))fail('Remove guests from this table first.');next.tables=next.tables.filter(t=>t.id!==action.id);summary='Removed an empty table';
    } else if(action.type==='place-guest') {
        const guest=next.guests.find(g=>g.id===action.guestId),table=next.tables.find(t=>t.id===action.tableId);
        if(!guest||!eligibleForSeat(guest))fail('Only eligible day guests can be seated.');
        if(!table)fail('Choose an existing table.');
        if(!Number.isInteger(action.seat)||action.seat<1||action.seat>tableCapacity(table))fail(`Seats must be between 1 and ${tableCapacity(table)}.`);
        const other=next.guests.find(g=>g.tableId===table.id&&g.seat===action.seat&&g.id!==guest.id);
        if(other){other.tableId=guest.tableId;other.seat=guest.seat;}
        guest.tableId=table.id;guest.seat=action.seat;
        summary=other?`Swapped ${guest.name} and ${other.name}`:`Placed ${guest.name} at ${table.name}, seat ${action.seat}`;
    } else if(action.type==='seat-guests') {
        const ids=action.guestIds;if(!Array.isArray(ids)||!ids.length || new Set(ids).size!==ids.length)fail('Select guests to seat.');
        const selected=ids.map(id=>next.guests.find(g=>g.id===id));if(selected.some(g=>!g||!eligibleForSeat(g)))fail('Only eligible day guests can be seated.');
        const table=next.tables.find(t=>t.id===action.tableId);
        if(action.tableId&&!table)fail('Choose an existing table.');
        const occupied=next.guests.filter(g=>g.tableId===action.tableId&&!ids.includes(g.id)).map(g=>g.seat);
        const free=Array.from({length:tableCapacity(table)},(_,i)=>i+1).filter(n=>!occupied.includes(n));
        if(table && free.length<selected.length)fail(`That table has only ${free.length} free seat(s). ${table.name} holds ${tableCapacity(table)}.`);
        selected.forEach((g,i)=>{g.tableId=table?.id || null;g.seat=table?free[i]:null;});summary=table?`Assigned ${selected.length} guest(s) to ${table.name}`:`Unseated ${selected.length} guest(s)`;
    } else if(action.type==='import') {
        if(next.guests.length||next.parties.length)fail('Import is available only in an empty workspace.');
        if(!action.data?.guests?.length)fail('This import contains no guests.');
        next.guests=action.data.guests.map(g=>saveGuest({guests:[]},g));
        next.parties=action.data.parties.map(p=>({id:p.id,name:clean(p.name),email:email(p.email),side:clean(p.side,60),confirmed:!!p.confirmed,inviteStatus:p.inviteStatus||'not-sent',notes:clean(p.notes,2000),song:clean(p.song,200)}));
        summary=`Imported ${next.guests.length} guests in ${next.parties.length} estimated RSVP parties`;
    } else fail('Unknown change.');
    validateState(next);return {state:next,summary};
}
export function statistics(state) {
    const guests=activeGuests(state), accepted=guests.filter(g=>g.attendance==='accepted');
    const day=accepted.filter(g=>g.event==='day');
    const parties=state.parties.map(p=>({ ...p, members:guests.filter(g=>g.partyId===p.id) })).filter(p=>p.members.length);
    const completed=parties.filter(p=>p.members.every(g=>g.attendance!=='pending')).length;
    const responded=guests.filter(g=>g.attendance!=='pending').length;
    return { total:guests.length,responded,accepted:accepted.length,declined:responded-accepted.length,pending:guests.length-responded,
        percent:guests.length?Math.round(responded/guests.length*100):0,parties:parties.length,completed,
        partial:parties.filter(p=>p.members.some(g=>g.attendance!=='pending')&&p.members.some(g=>g.attendance==='pending')).length,
        day:day.length,evening:accepted.length-day.length,children:accepted.filter(g=>g.age==='child').length,
        childDay:day.filter(g=>g.age==='child').length,adultDay:day.filter(g=>g.age!=='child').length,
        missingMeals:day.filter(g=>!g.starter||!g.main).length,needs:accepted.filter(g=>g.needs).length,
        unseated:day.filter(g=>!g.tableId).length,provisional:guests.filter(g=>g.tableId&&g.attendance==='pending').length,
        missingEmails:parties.filter(p=>!p.email).length,unconfirmed:parties.filter(p=>!p.confirmed).length,
        starters:STARTERS.map(name=>({name,count:day.filter(g=>g.starter===name).length})),
        mains:MAINS.map(name=>({name,count:day.filter(g=>canonicalMain(g.main)===name).length})),
        childStarters:CHILD_STARTERS.map(name=>({name,count:day.filter(g=>g.age==='child'&&g.starter===name).length})),
        childMains:CHILD_MAINS.map(name=>({name,count:day.filter(g=>g.age==='child'&&g.main===name).length})),
        wines:WINES.map(name=>({name,count:day.filter(g=>g.wine.includes(name)).length})) };
}
export function matchesFilter(g, filter, state) {
    if(filter==='all')return !g.archived;
    if(filter==='archived')return g.archived;
    if(g.archived)return false;
    if(['pending','accepted','declined'].includes(filter))return g.attendance===filter;
    if(filter==='responded')return g.attendance!=='pending';
    if(filter==='children')return g.attendance==='accepted'&&g.age==='child';
    if(filter==='child-guests')return g.age==='child';
    if(filter==='needs')return g.attendance==='accepted'&&!!g.needs;
    if(filter==='unseated')return g.attendance==='accepted'&&g.event==='day'&&!g.tableId;
    if(filter==='missing-meals')return g.attendance==='accepted'&&g.event==='day'&&(!g.starter||!g.main);
    if(filter==='missing-email')return !state.parties.find(p=>p.id===g.partyId)?.email;
    if(filter==='unconfirmed')return !state.parties.find(p=>p.id===g.partyId)?.confirmed;
    if(filter==='day'||filter==='evening')return g.attendance==='accepted'&&g.event===filter;
    return g.starter===filter||canonicalMain(g.main)===filter||g.wine.includes(filter);
}
export function roster(state,partyId) {return activeGuests(state).filter(g=>g.partyId===partyId).map(g=>({id:g.id,name:g.name,event:g.event}));}
export function applyResponse(state,partyId,answers,contactEmail,song) {
    const members=roster(state,partyId);if(!Array.isArray(answers)||answers.length!==members.length||new Set(answers.map(a=>a.id)).size!==members.length)fail('Please reply for every guest in your invitation.');
    const next=structuredClone(normaliseSeating(normaliseMenu(state)));const p=next.parties.find(p=>p.id===partyId);if(!p)fail('Invitation no longer exists.');p.email=email(contactEmail);if(!p.email)fail('Enter your contact email.');p.song=clean(song,200);
    for(const member of members){const answer=answers.find(a=>a.id===member.id);if(!answer)fail('Your invitation has changed. Please find it again.');
        const g=next.guests.find(g=>g.id===member.id);g.attendance=choose(answer.attendance,['accepted','declined']);g.respondedAt=new Date().toISOString();
        const meal=g.attendance==='accepted'&&g.event==='day',menu=menuForGuest(g);g.starter=meal?choose(answer.starter,menu.starters):'';g.main=meal?choose(answer.main,menu.mains):'';
        g.wine=meal&&g.age!=='child'?[...new Set(answer.wine||[])]:[];g.needs=g.attendance==='accepted'?clean(answer.needs,1500):'';
        if(!eligibleForSeat(g)){g.tableId=null;g.seat=null;}
    }
    validateState(next);return next;
}
export const csv = rows => '\uFEFF'+rows.map(row=>row.map(v=>{let text=String(v??'');if(/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}).join(',')).join('\r\n');
// February is GMT: guest replies remain open throughout 28 February, UK time.
export const RSVP_DEADLINE_LABEL='28 February 2027';
export const RSVP_CLOSES_AT=Date.parse('2027-03-01T00:00:00Z');
export const rsvpIsClosed=(now=Date.now())=>now>=RSVP_CLOSES_AT;
export const RSVP_CLOSED_MESSAGE=`RSVPs and amendments closed at the end of ${RSVP_DEADLINE_LABEL} (UK time). Please contact Nick or Belinda directly about any changes.`;
