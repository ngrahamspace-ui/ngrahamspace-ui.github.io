import {createClient} from './wedding-client.mjs';
import {emptyState,statistics,activeGuests,eligibleForSeat,matchesFilter,STARTERS,MAINS,menuForGuest,WINES,CAPACITY,tableCapacity,csv} from './wedding-model.mjs';
if(globalThis.WEDDING_CONFIG?.managedAdminUrl)location.replace(globalThis.WEDDING_CONFIG.managedAdminUrl);
const api=createClient();
const $=id=>document.getElementById(id);
const e=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const options=(items,selected)=>items.map(item=>{const [value,label]=Array.isArray(item)?item:[item,item];return `<option value="${e(value)}"${value===selected?' selected':''}>${e(label)}</option>`;}).join('');
const pill=(status,label=status)=>`<span class="pill ${e(status)}">${e(label)}</span>`;
const date=value=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(value));
let snapshot={state:emptyState(),revision:0,activity:[],emails:[],capabilities:{}},view='overview',filter='all',query='',selected=new Set(),edit=null,busy=false;
let signedIn=false,toastTimer,dragging=null,partyGuestQuery='',partyGuestFilter='solo';
const titles={overview:['Overview','Everything you need to know, at a glance.'],guests:['Guests','One guest, one record. Keep every invitation up to date.'],parties:['RSVP groups & solos','Manage shared invitations and individual RSVPs.'],food:['Food & drink','Current choices for confirmed day guests.'],seating:['Seating plan','9 tables of 12, plus a sweetheart table for two.'],followups:['Follow-ups','The details that still need your attention.'],activity:['Activity','New replies, changes and email notifications.'],exports:['Exports','Useful lists for you and your suppliers.']};
const icons=['M3 10 9 4l6 6v8H3Z M7 18v-6h4v6','M3 18v-2a4 4 0 0 1 8 0v2 M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M13 5a3 3 0 0 1 0 6 M14 14a4 4 0 0 1 3 4','M2 5h15v12H2Z M2 6l8 6 7-6','M4 2v7m3-7v7M2 9h7M5 9v9 M14 2v16m0-16c-4 2-4 8 0 8','M3 10h14v6H3Z M5 16v3m10-3v3M5 10V5h10v5','M5 3h10v15H3V5h2 M7 2v4h6V2 M6 10h6m-6 4h6','M2 11h4l3-7 4 14 3-7h3','M10 2v11m-4-4 4 4 4-4 M3 14v4h14v-4'];
titles.songs=['Song requests','Guest suggestions for the dance floor.'];
icons.push('M7 14V4l10-2v10 M7 7l10-2 M7 14c0 2-5 3-5 0s5-3 5 0 M17 12c0 2-5 3-5 0s5-3 5 0');
$('navigation').innerHTML=Object.keys(titles).map((key,i)=>`<button type="button" class="nav-button" data-view="${key}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="${icons[i]}"/></svg>${e(titles[key][0])}</button>`).join('');
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,6500);}
const partyFor=g=>snapshot.state.parties.find(p=>p.id===g.partyId);
const tableFor=g=>snapshot.state.tables.find(t=>t.id===g.tableId);
const changeView=(next,nextFilter='all')=>{endDrag();view=next;filter=nextFilter;query='';selected.clear();render();};
const metric=(label,value,detail,target='all',emphasis=false)=>`<button class="metric${emphasis?' emphasis':''}" data-filter="${e(target)}"><span>${e(label)}</span><strong>${e(value)}</strong><small>${e(detail)}</small></button>`;
const follow=(label,count,target)=>`<div class="list-row"><button data-filter="${e(target)}">${e(label)}</button><span class="count">${count}</span></div>`;
function render(){
    const s=statistics(snapshot.state);
    $('pageTitle').textContent=titles[view][0];$('pageSubtitle').textContent=titles[view][1];
    document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    const renderers={overview:renderOverview,guests:renderGuests,parties:renderPartyBoard,food:renderFood,seating:renderRoundSeating,followups:renderFollowups,activity:renderActivity,exports:renderExports,songs:renderSongs};
    $('view').innerHTML=renderers[view](s);
}
function renderOverview(s){
    const progress=s.total?`<span style="width:${s.accepted/s.total*100}%;background:#365d43"></span><span style="width:${s.declined/s.total*100}%;background:#c9a69f"></span>`:'';
    return `${!s.total?`<div class="notice"><strong>Start with your guest list.</strong><p>Add guests here or import the prepared private guest file. <button data-action="import">Import guests</button></p></div>`:''}
    ${s.unconfirmed?`<div class="notice"><strong>${s.unconfirmed} invitations need review.</strong> Check the invitations in Groups & solos before they become available on the guest website. <button data-action="review-parties" class="quiet">Review parties</button></div>`:''}
    <div class="metrics">${metric('Invited guests',s.total,`${s.parties} invitations`,'all',true)}${metric('Responses received',s.responded,`${s.percent}% of invited guests`,'responded')}${metric('Attending',s.accepted,`${s.day} day · ${s.evening} evening`,'accepted')}${metric('Awaiting reply',s.pending,`${s.declined} declined`,'pending')}</div>
    <div class="columns"><section class="panel"><div class="panel-heading"><h2>RSVP progress</h2><span class="pill">${s.percent}% responded</span></div><p class="muted">${s.completed} of ${s.parties} invitations have complete replies.${s.partial?` ${s.partial} partially complete.`:''}</p><div class="progress">${progress}</div><div class="legend"><span class="yes">${s.accepted} attending</span><span class="no">${s.declined} declined</span><span>${s.pending} awaiting reply</span></div></section><section class="panel"><h2>Needs your attention</h2>${follow('Awaiting a reply',s.pending,'pending')}${follow('Missing meal choices',s.missingMeals,'missing-meals')}${follow('Confirmed day guests without a seat',s.unseated,'unseated')}${follow('Invitations without an email',s.missingEmails,'missing-email')}</section></div>
    <div class="columns"><section class="panel"><div class="panel-heading"><h2>Main course choices</h2><button class="quiet" data-view="food">View food & drink</button></div>${bars([...s.mains,...s.childMains],s.day)}<small>Confirmed day guests only. ${s.missingMeals} guests still need a complete menu.</small></section><section class="panel"><div class="panel-heading"><h2>Latest activity</h2><button class="quiet" data-view="activity">View all</button></div>${activityList(snapshot.activity.slice(0,4))}</section></div><input id="importFile" type="file" accept="application/json,.json" hidden>`;
}
const filterOptions=[['all','All active guests'],['child-guests','Children (all replies)'],['pending','Awaiting reply'],['accepted','Attending'],['declined','Declined'],['day','Attending by day'],['evening','Attending in evening'],['missing-meals','Missing meal choices'],['needs','Dietary / accessibility notes'],['unseated','Confirmed guests without a seat'],['missing-email','Missing party email'],['unconfirmed','Party needs review'],['archived','Archived guests']];
function toolbar(extra='') {return `<div class="toolbar"><label class="sr-only" for="search">Search guests or parties</label><input id="search" type="search" placeholder="Search names, parties or notes…" value="${e(query)}"><label class="sr-only" for="guestFilter">Filter guests</label><select id="guestFilter">${options([...filterOptions,...(!filterOptions.some(x=>x[0]===filter)?[[filter,filter]]:[])],filter)}</select>${extra}</div>`;}
function renderGuests(){
    const state=snapshot.state,term=query.toLocaleLowerCase('en-GB');
    const soloIds=new Set(state.parties.filter(p=>activeGuests(state).filter(g=>g.partyId===p.id).length===1).map(p=>p.id));
    const list=state.guests.filter(g=>matchesFilter(g,filter,state)&&[g.name,partyFor(g)?.name,g.needs,g.notes].join(' ').toLocaleLowerCase('en-GB').includes(term));
    return `${toolbar(`<button data-export="guests">Export CSV</button>`)}${selected.size?`<div class="bulk"><strong>${selected.size} selected</strong><button data-action="mark-children">Mark as children</button><button data-action="mark-adults">Mark as adults</button><label for="moveParty">Move to party</label><select id="moveParty">${options(state.parties.map(p=>[p.id,p.name]),'')}</select><button data-action="move-selected">Move guests</button><button class="quiet" data-action="clear-selection">Clear</button></div>`:''}
    <div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="selectAll" aria-label="Select visible guests" ${list.length&&list.every(g=>selected.has(g.id))?'checked':''}></th><th>Guest</th><th>RSVP group</th><th>Invitation</th><th>Reply</th><th>Menu</th><th>Seat</th><th><span class="sr-only">Edit</span></th></tr></thead><tbody>${list.map(g=>`<tr><td><input type="checkbox" data-select="${e(g.id)}" aria-label="Select ${e(g.name)}" ${selected.has(g.id)?'checked':''}></td><td><span class="guest-name">${e(g.name)}</span>${g.needs?'<small>Dietary / access notes</small>':''}${g.age==='child'?'<small>Child</small>':''}</td><td>${soloIds.has(g.partyId)?'Solo':e(partyFor(g)?.name)}${!partyFor(g)?.confirmed?'<small>Party needs review</small>':''}</td><td>${g.event==='day'?'Day & evening':'Evening only'}</td><td>${pill(g.attendance,g.attendance==='pending'?'Awaiting reply':g.attendance==='accepted'?'Attending':'Declined')}</td><td>${g.attendance==='accepted'&&g.event==='day'?(g.starter&&g.main?'Selected':pill('warning','Missing choices')):'—'}</td><td>${g.tableId?`${e(tableFor(g)?.name)}<small>Seat ${g.seat}${g.attendance==='pending'?' · Provisional':''}</small>`:'—'}</td><td><button class="quiet" data-edit-guest="${e(g.id)}">Edit</button></td></tr>`).join('')||'<tr><td colspan="8" class="empty">No guests match this view.</td></tr>'}</tbody></table></div><p class="muted"><small>${list.length} guest(s) shown. Archived guests are excluded from RSVP availability and preparation totals.</small></p>`;
}
function plannerGuest(g,context='party'){
    return `<label class="planner-guest ${selected.has(g.id)?'is-selected':''}" draggable="true" data-drag-guest="${e(g.id)}" title="Drag ${e(g.name)}${context==='party'?' to a party':' to a table or seat'}"><span class="drag-grip" aria-hidden="true">⠿</span><input type="checkbox" data-select="${e(g.id)}" aria-label="Select ${e(g.name)}" ${selected.has(g.id)?'checked':''}><span class="planner-name">${e(g.name)}<small>${e(partyFor(g)?.name)}${g.attendance==='pending'?' · Awaiting reply':''}</small></span>${context==='party'?pill(g.attendance,g.attendance==='pending'?'Awaiting':g.attendance==='accepted'?'Attending':'Declined'):''}</label>`;
}
function renderPartyBoard(){
    const state=snapshot.state,guests=activeGuests(state),term=query.trim().toLocaleLowerCase('en-GB'),guestTerm=partyGuestQuery.trim().toLocaleLowerCase('en-GB');
    const membersByParty=new Map(state.parties.map(p=>[p.id,guests.filter(g=>g.partyId===p.id)]));
    const isSolo=g=>membersByParty.get(g.partyId)?.length===1;
    const needsReview=p=>filter!=='unconfirmed'||!p.confirmed;
    const parties=state.parties.filter(p=>membersByParty.get(p.id).length!==1&&needsReview(p)&&[p.name,p.email,...membersByParty.get(p.id).map(g=>g.name)].join(' ').toLocaleLowerCase('en-GB').includes(term));
    const solos=guests.filter(isSolo),people=guests.filter(g=>needsReview(partyFor(g))&&(partyGuestFilter==='all'||(partyGuestFilter==='solo'?isSolo(g):!isSolo(g)))&&[g.name,partyFor(g)?.name].join(' ').toLocaleLowerCase('en-GB').includes(guestTerm)).sort((a,b)=>Number(isSolo(b))-Number(isSolo(a))||a.name.localeCompare(b.name,'en-GB'));
    const invitationStatus=p=>e({'not-sent':'Not sent',sent:'Invitation sent','in-person':'Give in person'}[p.inviteStatus]);
    return `<p class="planning-guide" id="planningGuide">Drag a guest to Solo to give them their own RSVP, or onto a group card to share an invitation. Select several guests to move them together. You can also use the move buttons. Changes save automatically.</p>
    <div class="party-layout"><aside class="panel party-pool"><div class="panel-heading"><h2>Find a guest</h2><span class="pill">${solos.length} solo</span></div>
    <label class="sr-only" for="partyGuestSearch">Find guests to regroup</label><input id="partyGuestSearch" type="search" placeholder="Find a guest..." value="${e(partyGuestQuery)}">
    <label class="sr-only" for="partyGuestFilter">Show guests</label><select id="partyGuestFilter">${options([['solo',`Solo guests (${solos.length})`],['all',`All guests (${guests.length})`],['grouped',`Grouped guests (${guests.length-solos.length})`]],partyGuestFilter)}</select>
    <div class="planner-selection" role="status">${selected.size?`${selected.size} selected <button class="quiet" data-action="clear-selection">Clear</button>`:'Drag one name, or select several.'}</div>
    <div class="pool-list"><section class="solo-section" aria-labelledby="soloHeading"><h3 id="soloHeading" tabindex="-1">Solo guests</h3><div class="solo-dropzone planner-dropzone" data-drop-solo="true" aria-label="Move guests to individual RSVPs"><p>Drop guests here for their own RSVP.</p><button data-action="make-solo" ${selected.size?'':'disabled'}>Move selected to Solo</button></div>
    <div class="solo-list">${people.filter(isSolo).map(g=>{const p=partyFor(g);return `<div class="solo-guest planner-dropzone" data-drop-party="${e(p.id)}" aria-label="${e(g.name)} solo invitation">${plannerGuest(g)}<div class="solo-details"><small>${invitationStatus(p)}${!p.confirmed?' · Needs review':''}</small><button class="quiet" data-edit-party="${e(p.id)}" aria-label="Edit invitation for ${e(g.name)}">Edit invitation</button></div>${selected.size?`<button class="move-here" data-move-to-party="${e(p.id)}" ${[...selected].every(id=>id===g.id)?'disabled':''}>Move selected here</button>`:''}</div>`;}).join('')||'<p class="muted">No solo guests match this filter. You can still drop a guest above.</p>'}</div></section>${partyGuestFilter!=='solo'?`<section class="grouped-section"><h3>Guests in groups</h3>${people.filter(g=>!isSolo(g)).map(g=>plannerGuest(g)).join('')||'<p class="muted">No grouped guests match.</p>'}</section>`:''}</div></aside>
    <div class="party-board"><div class="toolbar"><label class="sr-only" for="search">Search destination parties</label><input id="search" type="search" placeholder="Find a destination party..." value="${e(query)}"><label class="check"><input type="checkbox" id="reviewOnly" ${filter==='unconfirmed'?'checked':''}>Needs review only</label></div>
    <div class="party-grid">${parties.map(p=>{const members=membersByParty.get(p.id),replies=members.filter(g=>g.attendance!=='pending').length;return `<section class="panel party-card planner-dropzone" data-drop-party="${e(p.id)}" aria-label="${e(p.name)} invitation group"><div class="panel-heading"><h2>${e(p.name)}</h2>${pill(p.confirmed?'accepted':'warning',p.confirmed?'Confirmed':'Review group')}</div><small>${e(p.side||'Unassigned list')} · ${replies}/${members.length} replied</small><div class="party-members">${members.map(g=>plannerGuest(g)).join('')||'<div class="drop-placeholder">Drop guests here</div>'}</div><button class="move-here" data-move-to-party="${e(p.id)}" ${selected.size?'':'disabled'}>Move selected here</button><small>${e(p.email||'No contact email')}</small><div class="footer"><span class="pill">${invitationStatus(p)}</span><button data-edit-party="${e(p.id)}">Edit party</button></div></section>`;}).join('')||'<div class="empty">No shared invitations match. Solo guests are in Find a guest. Drop a guest onto another solo guest to create a group, or add an empty party.</div>'}</div></div></div>`;
}
function renderRoundSeating(s){
    const state=snapshot.state,term=query.toLocaleLowerCase('en-GB'),pool=activeGuests(state).filter(g=>eligibleForSeat(g)&&!g.tableId&&[g.name,partyFor(g)?.name].join(' ').toLocaleLowerCase('en-GB').includes(term));
    return `<div class="toolbar"><button class="primary" data-action="add-table">Add table</button><button data-export="seating">Export seating list</button><button data-action="print">Print plan</button><span class="muted">${s.unseated} confirmed day guests unseated · ${s.provisional} provisional seats</span></div><p class="planning-guide" id="planningGuide">Drag guests to a table or a specific seat. Drop one guest onto an occupied seat to swap places. Select a party to move everyone together. For touch or keyboard use, select names then choose a table or an empty seat.</p><div class="seating-layout"><section class="panel seating-pool planner-dropzone" data-drop-unseat="true" aria-label="Unseated guests"><h2>Find a place</h2><p class="muted">Drop a seated guest back here to unseat them. Amber seats are provisional.</p><label class="sr-only" for="search">Search unseated guests</label><input id="search" type="search" placeholder="Find a guest or party…" value="${e(query)}"><div class="planner-selection" role="status">${selected.size?`${selected.size} selected <button class="quiet" data-action="clear-selection">Clear</button>`:'Drag a name, or select guests.'}</div><div class="pool-list">${pool.map(g=>plannerGuest(g,'seat')).join('')||'<p class="muted">No unseated guests match.</p>'}</div><label for="seatParty">Select unseated party</label><select id="seatParty"><option value="">Choose a party…</option>${options(state.parties.filter(p=>pool.some(g=>g.partyId===p.id)).map(p=>[p.id,p.name]),'')}</select><label for="seatTable">Table</label><select id="seatTable">${options(state.tables.map(t=>[t.id,`${t.name} (${tableCapacity(t)-state.guests.filter(g=>g.tableId===t.id).length} free)`]),'')}</select><button class="primary" data-action="seat-selected" ${!selected.size?'disabled':''}>Seat ${selected.size||'selected'} guest(s)</button><button data-action="unseat-selected" ${!selected.size?'disabled':''}>Unseat selected</button></section><div class="tables-grid round-tables">${state.tables.map(t=>{const seated=state.guests.filter(g=>g.tableId===t.id),capacity=tableCapacity(t);return `<section class="panel table-card planner-dropzone" data-drop-table="${e(t.id)}" aria-label="${e(t.name)}, ${seated.length} of ${capacity} seats filled"><div class="panel-heading"><h2>${e(t.name)}</h2><span class="table-count">${seated.length}<small> / ${capacity}</small></span></div><div class="round-table"><div class="table-surface"><span class="table-flower" aria-hidden="true">✻</span><strong>${e(t.name)}</strong><small>${capacity-seated.length} places free</small><span class="table-drop-hint">Drop guests here</span></div><div class="seats">${Array.from({length:capacity},(_,i)=>{const g=seated.find(g=>g.seat===i+1),angle=(i*360/capacity-90)*Math.PI/180,x=50+40*Math.cos(angle),y=50+40*Math.sin(angle);return `<div class="seat ${g?(g.attendance==='pending'?'provisional':''):'empty-seat'} ${g&&selected.has(g.id)?'is-selected':''}" style="--seat-x:${x.toFixed(3)}%;--seat-y:${y.toFixed(3)}%" data-drop-seat="${i+1}" data-drop-table="${e(t.id)}" ${g?`draggable="true" data-drag-guest="${e(g.id)}"`:''}><button class="seat-target" ${g?`data-select-seated="${e(g.id)}" aria-pressed="${selected.has(g.id)}"`:`data-place-table="${e(t.id)}" data-place-seat="${i+1}"`} aria-label="${g?`${e(g.name)}, seat ${i+1}, ${e(t.name)}${g.attendance==='pending'?', provisional':''}. Select to move.`:`Seat ${i+1}, ${e(t.name)}. ${selected.size?'Place selected guest here.':'Available.'}`}" title="${g?e(g.name):'Available seat'}"><span class="seat-num">${i+1}</span><span class="seat-name">${g?e(g.name):'Available'}</span>${g?.attendance==='pending'?'<small>Pending</small>':''}</button>${g?`<button class="unseat-button" data-unseat="${e(g.id)}" aria-label="Unseat ${e(g.name)}">×</button>`:''}</div>`;}).join('')}</div></div><div class="table-actions"><button class="quiet" data-edit-table="${e(t.id)}">Rename</button>${!seated.length?`<button class="quiet" data-delete-table="${e(t.id)}">Remove</button>`:''}</div></section>`;}).join('')}</div></div>`;
}
function bars(items,total){return items.map(item=>`<div class="chart-row"><button data-filter="${e(item.name)}">${e(item.name)}</button><span class="count">${item.count}</span><div class="bar"><span style="width:${total?item.count/total*100:0}%"></span></div></div>`).join('');}
function renderFood(s){return `<div class="metrics">${metric('Day guests dining',s.day,'Confirmed day attendance','day',true)}${metric('Menus incomplete',s.missingMeals,'Starter or main still missing','missing-meals')}${metric('Dietary / access notes',s.needs,'Across all attending guests','needs')}${metric('Children attending',s.children,'Included in attendance totals','children')}</div><div class="columns"><section class="panel"><h2>Adult starters</h2>${bars(s.starters,s.adultDay)}</section><section class="panel"><h2>Adult main courses</h2>${bars(s.mains,s.adultDay)}</section></div><div class="columns"><section class="panel"><h2>Children’s starters</h2>${bars(s.childStarters,s.childDay)}</section><section class="panel"><h2>Children’s main courses</h2>${bars(s.childMains,s.childDay)}<p>Dessert: Ice cream · ${s.childDay} portions</p></section></div><div class="columns"><section class="panel"><h2>Wine preferences</h2>${bars(s.wines,s.adultDay)}<small>Adult guests can select more than one wine. These are preference counts, not bottle quantities.</small></section><section class="panel"><h2>Dietary and accessibility notes</h2>${activeGuests(snapshot.state).filter(g=>g.attendance==='accepted'&&g.needs).map(g=>`<div class="list-row"><button data-edit-guest="${e(g.id)}"><strong>${e(g.name)}</strong><small style="display:block;white-space:pre-wrap">${e(g.needs)}</small></button></div>`).join('')||'<p class="muted">No needs recorded for attending guests.</p>'}</section></div><button data-export="catering">Download named catering list</button>`;}
function renderFollowups(s){return `<div class="metrics">${metric('Awaiting reply',s.pending,'People still to respond','pending',true)}${metric('Missing meals',s.missingMeals,'Confirmed day guests','missing-meals')}${metric('Missing contact emails',s.missingEmails,'Parties needing a contact','missing-email')}${metric('Groups to review',s.unconfirmed,'Estimated RSVP groups','unconfirmed')}</div><section class="panel"><h2>Preparation checklist</h2>${follow('Confirmed day guests still needing a seat',s.unseated,'unseated')}${follow('Attending guests with needs to review',s.needs,'needs')}<p class="muted" style="margin-top:20px">Overdue invitations remain awaiting reply until you change their attendance. The current RSVP deadline is 28 February 2027 (end of day, UK time). Guest RSVP and amendment links close afterwards; administrators can still update records. Follow-up messages are not sent automatically.</p></section>`;}
function activityList(items){return items.map(item=>`<article class="activity-row"><div><p>${e(item.summary)}</p><small>${e(item.actor)}</small></div><time datetime="${e(item.created_at)}">${date(item.created_at)}</time></article>`).join('')||'<p class="muted">Your saved changes and incoming RSVPs will appear here.</p>';}
function renderActivity(){return `${!snapshot.capabilities.email?'<div class="notice">Email notifications are not connected yet. Saved RSVPs remain available here; confirmation emails are queued until the sending service is configured.</div>':''}<div class="columns"><section class="panel"><h2>Latest 100 changes</h2>${activityList(snapshot.activity)}</section><section class="panel"><div class="panel-heading"><h2>Email notifications</h2><button data-action="retry-emails" ${snapshot.capabilities.email?'':'disabled'}>Retry pending</button></div>${snapshot.emails.map(mail=>`<div class="list-row"><div><strong style="font-size:.875rem">${e(mail.kind==='confirmation'?'Guest confirmation':'Admin notification')}</strong><small style="display:block">${e(mail.recipient)}</small>${mail.error?`<small class="danger" style="display:block">${e(mail.error)}</small>`:''}</div>${pill(mail.status==='sent'?'accepted':'warning',mail.status)}</div>`).join('')||'<p class="muted">No RSVP emails queued.</p>'}<p><small>“Sent” means accepted by the email provider. Delivery and inbox placement are not confirmed here.</small></p></section></div>`;}
function renderExports(){return `<div class="export-grid">${[['guests','Guest list','Names, parties, contacts, responses and private notes. Keep this export for your own planning.'],['catering','Catering list','Confirmed day guests with individual meals, needs, ages and seats. Contact details and private admin notes are excluded.'],['meal-totals','Meal totals','Starter, main and wine preference counts for confirmed day guests.'],['seating','Seating plan','Assigned guests, table and seat numbers, with provisional places labelled.'],['pending','Outstanding replies','Guests awaiting a response and their party contact details.'],['backup','Workspace backup','A JSON copy of guests, groups and tables. Can be imported into an empty workspace.']].map(([key,title,description])=>`<section class="panel"><h2>${title}</h2><p>${description}</p><button data-export="${key}">Download ${key==='backup'?'JSON':'CSV'}</button></section>`).join('')}</div><section class="panel" style="margin-top:22px"><h2>Import guest list</h2><p class="muted">Import the prepared private guest file or a workspace backup into an empty workspace.</p><button data-action="import">Choose import file</button><input id="importFile" type="file" accept="application/json,.json" hidden></section>`;}
function songRequests(){
    return snapshot.state.parties.map(p=>({party:p,members:activeGuests(snapshot.state).filter(g=>g.partyId===p.id)})).filter(({party,members})=>members.length&&party.song?.trim());
}
function renderSongs(){
    const requests=songRequests(),term=query.trim().toLocaleLowerCase('en-GB');
    const list=requests.filter(({party,members})=>[party.song,party.name,...members.map(g=>g.name)].join(' ').toLocaleLowerCase('en-GB').includes(term));
    return `<section class="panel"><div class="panel-heading"><h2>Song requests <span class="count">${requests.length}</span></h2><button data-export="songs" ${requests.length?'':'disabled'}>Download CSV</button></div><p class="muted">One suggestion is saved per invitation. Names show everyone sharing that invitation.</p><div class="toolbar"><label class="sr-only" for="search">Search songs, guests or invitations</label><input id="search" type="search" placeholder="Search songs, guests or invitations" value="${e(query)}"></div>${list.length?`<div class="table-wrap"><table><thead><tr><th>Song request</th><th>Guests</th><th>Invitation</th></tr></thead><tbody>${list.map(({party,members})=>`<tr><td style="white-space:pre-wrap">${e(party.song)}</td><td>${e(members.map(g=>g.name).join(', '))}</td><td><button data-edit-party="${e(party.id)}">${e(party.name)}</button></td></tr>`).join('')}</tbody></table></div>`:`<p class="muted">${requests.length?'No song requests match your search.':'No song requests recorded yet.'}</p>`}</section>`;
}
function savedSong(party){return `<div class="wide"><strong>Song request</strong><p style="margin:6px 0;white-space:pre-wrap">${e(party?.song?.trim()||'No song request recorded.')}</p><small class="muted">Saved with the invitation’s RSVP.</small></div>`;}
function field(label,name,value,type='text',wide=false){return `<label class="${wide?'wide':''}">${e(label)}<input name="${name}" type="${type}" value="${e(value)}" ${['name','email'].includes(name)?`maxlength="${name==='email'?254:120}"`:''} ${name==='name'?'required':''}></label>`;}
function select(label,name,items,value,wide=false){return `<label class="${wide?'wide':''}">${e(label)}<select name="${name}">${options(items,value)}</select></label>`;}
function textarea(label,name,value){return `<label class="wide">${e(label)}<textarea name="${name}" maxlength="${name==='needs'?1500:2000}">${e(value)}</textarea></label>`;}
function openEditor(kind,id){
    const state=snapshot.state;let record;
    if(kind==='guest'){
        record=state.guests.find(g=>g.id===id)||{id:crypto.randomUUID(),name:'',partyId:'__new__',event:'day',age:'adult',attendance:'pending',wine:[],tableId:null,seat:null,notes:'',needs:'',archived:false};
        $('editorTitle').textContent=id?`Edit ${record.name}`:'Add guest';
        $('editorFields').innerHTML=`<div class="form-grid">${field('Guest name','name',record.name,'text',true)}${select('Invitation group','partyId',[['__new__','Solo (own RSVP)'],...state.parties.map(p=>[p.id,p.name])],record.partyId,true)}${select('Invitation','event',[['day','Day & evening'],['evening','Evening only']],record.event)}${select('Age group','age',[['adult','Adult'],['child','Child']],record.age)}<p class="wide muted">Children receive their own menu and ice cream. Changing age group clears meal choices that do not apply.</p>${select('Attendance','attendance',[['pending','Awaiting reply'],['accepted','Attending'],['declined','Declined']],record.attendance,true)}${select('Starter','starter',[['','Not selected'],...STARTERS],record.starter,true)}${select('Main','main',[['','Not selected'],...MAINS],record.main,true)}<fieldset class="wide"><legend>Wine preferences</legend><div class="wine-checks">${WINES.map(w=>`<label class="check"><input type="checkbox" name="wine" value="${e(w)}" ${record.wine.includes(w)?'checked':''}>${w}</label>`).join('')}</div></fieldset>${textarea('Dietary or accessibility needs','needs',record.needs)}${textarea('Private planning notes','notes',record.notes)}${record.original?`<p class="wide muted"><small>Original entry: ${e(record.original)}</small></p>`:''}<p class="wide muted"><small>Seat guests in the Seating plan. Archiving removes a guest from RSVP lookup and all active totals.</small></p></div>`;
        $('archiveGuest').hidden=!id;$('archiveGuest').textContent=record.archived?'Restore guest':'Archive guest';
    }else if(kind==='party'){
        record=state.parties.find(p=>p.id===id)||{id:crypto.randomUUID(),name:'',email:'',side:'',confirmed:true,inviteStatus:'not-sent',notes:''};
        $('editorTitle').textContent=id?(activeGuests(state).filter(g=>g.partyId===id).length===1?'Edit solo invitation':'Edit RSVP group'):'Add RSVP group';
        $('editorFields').innerHTML=`<div class="form-grid">${field('Invitation name','name',record.name,'text',true)}${field('Contact email','email',record.email,'email',true)}${field('Guest list / side','side',record.side)}${select('Invitation status','inviteStatus',[['not-sent','Not sent'],['sent','Sent'],['in-person','Give in person']],record.inviteStatus)}<label class="check wide"><input type="checkbox" name="confirmed" ${record.confirmed?'checked':''}>Invitation checked and available for RSVP</label>${textarea('Party notes / original grouping estimate','notes',record.notes)}<p class="wide muted"><small>Guests can find this party by any active member’s exact name once the group is confirmed. Duplicate names across parties require you to clarify the name.</small></p></div>`;
        $('archiveGuest').hidden=true;
    }else{
        record=state.tables.find(t=>t.id===id)||{id:crypto.randomUUID(),name:`Table ${state.tables.length+1}`};
        $('editorTitle').textContent=id?'Rename table':'Add table';$('editorFields').innerHTML=`<div class="form-grid">${field('Table name','name',record.name,'text',true)}<p class="muted wide">${tableCapacity(record)} seats at this table. Guest tables hold 12; the sweetheart table holds two.</p></div>`;$('archiveGuest').hidden=true;
    }
    if(kind==='party'||kind==='guest')$('editorFields').querySelector('.form-grid').insertAdjacentHTML('beforeend',savedSong(kind==='party'?record:partyFor(record)));
    edit={kind,record};if(kind==='guest')refreshGuestMenu();$('deleteRecord').hidden=!id||!['guest','party'].includes(kind);$('deleteRecord').textContent=kind==='guest'||(kind==='party'&&activeGuests(state).filter(g=>g.partyId===id).length===1)?'Delete guest':'Remove empty party';$('editorStatus').textContent='';$('editor').showModal();$('editorFields').querySelector('input')?.focus();
}
function refreshGuestMenu(){
    const form=$('editorForm'),age=form.querySelector('[name="age"]').value;
    const menu=menuForGuest({age});
    for(const [kind,choices] of [['starter',menu.starters],['main',menu.mains]]){
        const control=form.querySelector('[name="'+kind+'"]'),value=control.value;
        control.innerHTML=options([['','Not selected'],...choices],choices.includes(value)?value:'');
    }
    form.querySelectorAll('[name="wine"]').forEach(input=>{
        input.disabled=age==='child';if(age==='child')input.checked=false;
        input.closest('fieldset').hidden=age==='child';
    });
}
async function load(silent=false){
    try{snapshot=await api.request('admin-load');$('lastUpdated').textContent=`Updated ${new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'}).format(new Date())}`;render();}
    catch(error){if(error.status===401){signedIn=false;$('workspace').hidden=true;$('login').hidden=false;$('loginStatus').textContent=error.message;}else if(!silent)toast(error.message);throw error;}
}
async function save(change){
    if(busy)throw Error('A save is already in progress.');busy=true;
    try{const result=await api.request('admin-mutate',{revision:snapshot.revision,change});snapshot={...snapshot,...result};selected.clear();if(change.type==='make-solo'){partyGuestFilter='solo';partyGuestQuery='';}render();await load(true).catch(()=>{});if(change.type==='make-solo')$('soloHeading')?.focus();toast('Saved. The RSVP guest list is up to date.');return result;}
    finally{busy=false;}
}
function endDrag(){dragging=null;document.body.classList.remove('planner-dragging');document.querySelectorAll('.drop-active,.drop-invalid,.being-dragged').forEach(node=>node.classList.remove('drop-active','drop-invalid','being-dragged'));}
function dropTarget(event){return event.target.closest('[data-drop-seat],[data-drop-party],[data-drop-solo],[data-drop-table],[data-drop-unseat]');}
function placement(ids,tableId,seat){
    if(seat){if(ids.length!==1)throw Error('Drop a group on the table centre. Choose one guest for a specific seat.');return {type:'place-guest',guestId:ids[0],tableId,seat:Number(seat)};}
    return {type:'seat-guests',guestIds:ids,tableId};
}
function dragChange(target,ids){
    if(view==='parties'&&target.dataset.dropSolo)return {type:'make-solo',guestIds:ids};
    if(view==='parties'&&target.dataset.dropParty)return {type:'move-guests',guestIds:ids,partyId:target.dataset.dropParty};
    if(view==='seating'&&target.dataset.dropUnseat)return placement(ids,null);
    if(view==='seating'&&target.dataset.dropTable)return placement(ids,target.dataset.dropTable,target.dataset.dropSeat);
    throw Error('Choose a destination in the current view.');
}
function allowedDrop(target){
    if(!dragging||busy||dragging.view!==view||!target)return false;
    try{const action=dragChange(target,dragging.ids),guests=dragging.ids.map(id=>snapshot.state.guests.find(g=>g.id===id));
        if(guests.some(g=>!g||g.archived))return false;
        if(action.type==='make-solo')return guests.some(g=>activeGuests(snapshot.state).filter(member=>member.partyId===g.partyId).length>1);
        if(action.type==='move-guests')return guests.some(g=>g.partyId!==action.partyId);
        if(guests.some(g=>!eligibleForSeat(g)))return false;
        if(action.type==='place-guest')return guests[0].tableId!==action.tableId||guests[0].seat!==action.seat;
        if(!action.tableId)return guests.some(g=>g.tableId);
        const occupied=snapshot.state.guests.filter(g=>g.tableId===action.tableId&&!dragging.ids.includes(g.id)).length;
        return occupied+guests.length<=tableCapacity(snapshot.state.tables.find(t=>t.id===action.tableId))&&guests.some(g=>g.tableId!==action.tableId);
    }catch{return false;}
}
document.addEventListener('dragstart',event=>{
    const source=event.target.closest('[data-drag-guest]');if(!source||busy||!['parties','seating'].includes(view)){event.preventDefault();return;}
    const id=source.dataset.dragGuest,ids=selected.has(id)?[...selected]:[id];
    dragging={ids,view,revision:snapshot.revision};
    event.dataTransfer?.setData('application/x-wedding-guests',JSON.stringify(ids));if(event.dataTransfer)event.dataTransfer.effectAllowed='move';
    document.body.classList.add('planner-dragging');document.querySelectorAll('[data-drag-guest]').forEach(node=>{if(ids.includes(node.dataset.dragGuest))node.classList.add('being-dragged');});
});
document.addEventListener('dragover',event=>{
    const target=dropTarget(event);if(!dragging||!target)return;
    event.preventDefault();document.querySelectorAll('.drop-active,.drop-invalid').forEach(node=>node.classList.remove('drop-active','drop-invalid'));
    const valid=allowedDrop(target);target.classList.add(valid?'drop-active':'drop-invalid');if(event.dataTransfer)event.dataTransfer.dropEffect=valid?'move':'none';
});
document.addEventListener('dragleave',event=>{const target=dropTarget(event);if(target&&!target.contains(event.relatedTarget))target.classList.remove('drop-active','drop-invalid');});
document.addEventListener('drop',async event=>{
    const target=dropTarget(event),pending=dragging;if(!pending||!target)return;event.preventDefault();
    try{if(pending.revision!==snapshot.revision)throw Error('The guest list changed while dragging. Please try again.');const change=dragChange(target,pending.ids);if(!allowedDrop(target))throw Error(view==='parties'?'Choose a different invitation group for these guests.':'That move is unavailable. Guest tables hold 12; the sweetheart table holds two; drop a group on a table with enough free places.');endDrag();await save(change);}catch(error){endDrag();toast(error.message);}
});
document.addEventListener('dragend',endDrag);
document.addEventListener('keydown',event=>{if(event.key==='Escape')endDrag();});
$('editorForm').addEventListener('submit',async event=>{
    event.preventDefault();const data=new FormData(event.target),record={...edit.record,...Object.fromEntries(data)};
    if(edit.kind==='guest')record.wine=data.getAll('wine');if(edit.kind==='party')record.confirmed=data.has('confirmed');
    $('saveRecord').disabled=true;
    try{await save({type:`save-${edit.kind}`,[edit.kind]:record});$('editor').close();}catch(error){$('editorStatus').textContent=error.message;}finally{$('saveRecord').disabled=false;}
});
$('archiveGuest').addEventListener('click',async()=>{if(!edit)return;const archived=!edit.record.archived;if(archived&&!confirm(`Archive ${edit.record.name}? Their record will be retained, and they will no longer be available for RSVP.`))return;try{await save({type:'save-guest',guest:{...edit.record,archived}});$('editor').close();}catch(error){$('editorStatus').textContent=error.message;}});
$('deleteRecord').addEventListener('click',async()=>{
    const members=edit.kind==='party'?activeGuests(snapshot.state).filter(g=>g.partyId===edit.record.id):[];
    const guest=edit.kind==='guest'?edit.record:members.length===1?members[0]:null;
    if(!confirm(guest?`Permanently delete ${guest.name} and their RSVP details?`:'Remove this empty party?'))return;
    try{await save({type:guest?'delete-guest':'delete-party',id:guest?.id||edit.record.id});$('editor').close();}catch(error){$('editorStatus').textContent=error.message;}
});
$('closeEditor').addEventListener('click',()=>{if(busy)return;if(confirm('Close without saving any changes?'))$('editor').close();});
$('editor').addEventListener('cancel',event=>{if(busy||!confirm('Close without saving any changes?'))event.preventDefault();});
$('addGuest').addEventListener('click',()=>openEditor('guest'));$('addParty').addEventListener('click',()=>openEditor('party'));
$('refresh').addEventListener('click',()=>load().catch(()=>{}));
async function signOut(){try{await api.logout();}catch{}signedIn=false;snapshot={state:emptyState(),revision:0,activity:[],emails:[],capabilities:{}};selected.clear();$('editor').close();$('view').replaceChildren();$('workspace').hidden=true;$('login').hidden=false;}
$('signOut').addEventListener('click',signOut);$('mobileSignOut').addEventListener('click',signOut);
document.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.view){changeView(button.dataset.view);return;}
    if(button.dataset.filter){changeView('guests',button.dataset.filter);return;}
    if(button.dataset.editGuest){openEditor('guest',button.dataset.editGuest);return;}
    if(button.dataset.editParty){openEditor('party',button.dataset.editParty);return;}
    if(button.dataset.editTable){openEditor('table',button.dataset.editTable);return;}
    if(button.dataset.export){download(button.dataset.export);return;}
    try{
        if(button.dataset.moveToParty)await save({type:'move-guests',guestIds:[...selected],partyId:button.dataset.moveToParty});
        else if(['mark-children','mark-adults'].includes(button.dataset.action))await save({type:'set-guest-age',guestIds:[...selected],age:button.dataset.action==='mark-children'?'child':'adult'});
        else if(button.dataset.action==='make-solo')await save({type:'make-solo',guestIds:[...selected]});
        else if(button.dataset.selectSeated){const id=button.dataset.selectSeated;selected.has(id)?selected.delete(id):selected.add(id);render();Array.from(document.querySelectorAll('[data-select-seated]')).find(node=>node.dataset.selectSeated===id)?.focus();}
        else if(button.dataset.placeTable){if(!selected.size){toast('Select a guest, or drag their name onto this seat.');return;}await save(placement([...selected],button.dataset.placeTable,button.dataset.placeSeat));}
        else if(button.dataset.action==='unseat-selected')await save(placement([...selected],null));
        else if(button.dataset.unseat)await save({type:'seat-guests',guestIds:[button.dataset.unseat],tableId:null});
        else if(button.dataset.deleteTable&&confirm('Remove this empty table?'))await save({type:'delete-table',id:button.dataset.deleteTable});
        else if(button.dataset.action==='clear-selection'){selected.clear();render();}
        else if(button.dataset.action==='move-selected')await save({type:'move-guests',guestIds:[...selected],partyId:$('moveParty').value});
        else if(button.dataset.action==='seat-selected')await save({type:'seat-guests',guestIds:[...selected],tableId:$('seatTable').value});
        else if(button.dataset.action==='add-table')openEditor('table');
        else if(button.dataset.action==='review-parties')changeView('parties','unconfirmed');
        else if(button.dataset.action==='print')window.print();
        else if(button.dataset.action==='import')$('importFile')?.click();
        else if(button.dataset.action==='retry-emails'){button.disabled=true;const result=await api.request('admin-retry-emails');await load();toast(result.configured?`${result.sent} email(s) accepted by the sending service.`:'Email sending is not configured.');}
    }catch(error){toast(error.message);}finally{if(button.dataset.action==='retry-emails')button.disabled=false;}
});
document.addEventListener('change',async event=>{
    const target=event.target;
    if(target.matches('#editorForm [name="age"]'))refreshGuestMenu();
    else if(target.dataset.select){const id=target.dataset.select,party=target.closest('[data-drop-party]')?.dataset.dropParty;target.checked?selected.add(id):selected.delete(id);render();Array.from(document.querySelectorAll('[data-select]')).find(node=>node.dataset.select===id&&node.closest('[data-drop-party]')?.dataset.dropParty===party)?.focus();}
    else if(target.id==='selectAll'){document.querySelectorAll('[data-select]').forEach(input=>{target.checked?selected.add(input.dataset.select):selected.delete(input.dataset.select);});render();}
    else if(target.id==='guestFilter'){filter=target.value;selected.clear();render();}
    else if(target.id==='reviewOnly'){filter=target.checked?'unconfirmed':'all';render();}
    else if(target.id==='partyGuestFilter'){partyGuestFilter=target.value;render();$('partyGuestFilter').focus();}
    else if(target.id==='seatParty'){activeGuests(snapshot.state).filter(g=>g.partyId===target.value&&eligibleForSeat(g)&&!g.tableId).forEach(g=>selected.add(g.id));render();}
    else if(target.id==='importFile'&&target.files[0]){
        try{const data=JSON.parse(await target.files[0].text());const source=data.state||data;if(!confirm(`Import ${source.guests?.length||0} guests into this empty workspace?`))return;await save({type:'import',data:source});}catch(error){toast(error.message);}
    }
});
document.addEventListener('input',event=>{if(['search','partyGuestSearch'].includes(event.target.id)){const id=event.target.id;if(id==='search')query=event.target.value;else partyGuestQuery=event.target.value;const start=event.target.selectionStart;render();$(id).focus();$(id).setSelectionRange(start,start);}});
function download(kind){
    const state=snapshot.state,guests=activeGuests(state),s=statistics(state);let rows,filename=kind+'.csv',content,type='text/csv;charset=utf-8';
    if(kind==='backup'){filename='wedding-workspace-backup.json';type='application/json';content=JSON.stringify({exportedAt:new Date().toISOString(),revision:snapshot.revision,state},null,2);}
    else if(kind==='songs')rows=[['Song request','Guests','Invitation'],...songRequests().map(({party,members})=>[party.song,members.map(g=>g.name).join(', '),party.name])];
    else if(kind==='meal-totals')rows=[['Category','Choice','Confirmed day guests'],...s.starters.map(x=>['Starter',x.name,x.count]),...s.mains.map(x=>['Main',x.name,x.count]),...s.childStarters.map(x=>['Children’s starter',x.name,x.count]),...s.childMains.map(x=>['Children’s main',x.name,x.count]),['Children’s dessert','Ice cream',s.childDay],...s.wines.map(x=>['Wine preference (multiple allowed)',x.name,x.count]),['Follow-up','Incomplete menus',s.missingMeals]];
    else if(kind==='catering')rows=[['Guest','Age group','Table','Seat','Starter','Main','Dessert','Wine preferences','Dietary / accessibility notes'],...guests.filter(g=>g.attendance==='accepted'&&g.event==='day').map(g=>[g.name,g.age,tableFor(g)?.name,g.seat,g.starter,g.main,menuForGuest(g).dessert,g.wine.join(', '),g.needs])];
    else if(kind==='seating')rows=[['Table','Seat','Guest','RSVP party','Attendance','Dietary / accessibility notes'],...guests.filter(g=>g.tableId).sort((a,b)=>state.tables.findIndex(t=>t.id===a.tableId)-state.tables.findIndex(t=>t.id===b.tableId)||a.seat-b.seat).map(g=>[tableFor(g)?.name,g.seat,g.name,partyFor(g)?.name,g.attendance==='pending'?'Provisional':g.attendance,g.needs])];
    else rows=[['Guest','RSVP party','Party email','List','Invitation','Attendance','Starter','Main','Needs','Private notes'],...guests.filter(g=>kind!=='pending'||g.attendance==='pending').map(g=>[g.name,partyFor(g)?.name,partyFor(g)?.email,partyFor(g)?.side,g.event,g.attendance,g.starter,g.main,g.needs,g.notes])];
    content ||= csv(rows);const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function enter(){await load();signedIn=true;$('login').hidden=true;$('workspace').hidden=false;$('connectionStatus').textContent=api.local?'Local workspace · saved on this computer':'Private wedding workspace';}
$('loginForm').addEventListener('submit',async event=>{event.preventDefault();$('loginButton').disabled=true;$('loginStatus').textContent='Signing in…';try{await api.login($('adminEmail').value,$('adminPassword').value);$('adminPassword').value='';await enter();$('loginStatus').textContent='';}catch(error){$('loginStatus').textContent=error.message;}finally{$('loginButton').disabled=false;}});
if(api.local){$('adminEmail').closest('label').hidden=true;$('adminEmail').required=false;$('adminPassword').closest('label').hidden=true;$('adminPassword').required=false;$('loginButton').textContent='Open local workspace';$('loginHelp').textContent='Saved on this computer. The live database and admin sign-in are not connected yet.';}
else if(!api.ready){$('loginStatus').textContent='Live setup is pending. Connect the private backend before signing in.';$('loginButton').disabled=true;}
else if(await api.restore())try{await enter();}catch{}
setInterval(()=>{if(signedIn&&document.visibilityState==='visible'&&!$('editor').open&&!selected.size&&!busy&&!dragging&&!document.activeElement?.matches('input,select,textarea'))load(true).catch(()=>{});},30000);
