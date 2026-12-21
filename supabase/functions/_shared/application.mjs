import {emptyState,mutate,normalise,matchGuestName,roster,applyResponse,normaliseMenu,RSVP_CLOSES_AT,RSVP_DEADLINE_LABEL,RSVP_CLOSED_MESSAGE,rsvpIsClosed} from '../../../scripts/wedding-model.mjs';
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(n=>n.toString(16).padStart(2,'0')).join('');
const token=()=>crypto.randomUUID()+crypto.randomUUID();
const safeError=error=>error instanceof Error?error.message:'Unable to save. Please try again.';
export function createApplication({store,authenticate,origins,siteUrl,emailConfig,fetcher=fetch,schedule,now=()=>Date.now()}) {
    const loadSnapshot=async()=>{const snapshot=await store.load();return {...snapshot,state:normaliseMenu(snapshot.state)};};
    const adminRecipients=(Array.isArray(emailConfig?.admin)?emailConfig.admin:[emailConfig?.admin]).filter(Boolean);
    const emailReady=!!(emailConfig?.apiKey&&emailConfig?.from&&adminRecipients.length);
    async function sendPending() {
        if(!emailReady)return {sent:0,configured:false};
        let sent=0;
        for(const item of await store.claimEmails(emailConfig?.sendAfter)){
            try{
                const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${emailConfig.apiKey}`,'Content-Type':'application/json','Idempotency-Key':item.id},body:JSON.stringify({from:emailConfig.from,...item.message})});
                if(!response.ok)throw Error(`Email provider returned ${response.status}`);
                const result=await response.json();await store.emailResult(item.id,'sent',result.id||null,null);sent++;
            }catch(error){await store.emailResult(item.id,'failed',null,safeError(error));}
        }return {sent,configured:true};
    }
    return async function handle(request){
        const origin=request.headers.get('origin');
        const cors={'Access-Control-Allow-Origin':origin&&origins.includes(origin)?origin:origins[0]||'',Vary:'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-wedding-admin','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
        const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
        if(origin&&!origins.includes(origin))return respond({error:'This origin is not allowed.'},403);
        if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
        if(request.method!=='POST')return respond({error:'Use POST.'},405);
        try{
            const text=await request.text();if(text.length>750000)return respond({error:'Request too large.'},413);
            let body;try{body=JSON.parse(text);}catch{return respond({error:'Invalid request.'},400);}
            const {action}=body;
            if(typeof action!=='string')throw Error('Choose an action.');
            if(action.startsWith('admin-')){
                const identity=await authenticate(request);if(!identity||!await store.isAdmin(identity.id))return respond({error:'Sign in with an approved admin account.'},401);
                if(action==='admin-load'){
                    const snapshot=await loadSnapshot();return respond({...snapshot,...await store.history(),capabilities:{email:emailReady}});
                }
                if(action==='admin-mutate'){
                    const snapshot=await loadSnapshot();if(snapshot.revision!==body.revision)return respond({error:'Someone changed the guest list. Refresh before saving your change.',conflict:true},409);
                    const result=mutate(snapshot.state,body.change);
                    const revision=await store.commit({expected:snapshot.revision,state:result.state,summary:result.summary,actor:identity.email||'Admin',kind:'admin'});
                    if(revision===null)return respond({error:'The guest list changed while saving. Refresh and try again.',conflict:true},409);
                    return respond({state:result.state,revision});
                }
                if(action==='admin-retry-emails')return respond(await sendPending());
                throw Error('Unknown admin action.');
            }
            const closed=()=>respond({error:RSVP_CLOSED_MESSAGE,closed:true},410);
            if(action.startsWith('guest-')&&rsvpIsClosed(now()))return closed();
            // Rate limits are persisted and shared across edge instances.
            const ip=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
            if(!await store.rateLimit(await hash(ip),['guest-lookup','guest-confirm'].includes(action)?30:60))return respond({error:'Too many attempts. Please try again in an hour.'},429);
            const snapshot=await loadSnapshot();
            if(action==='guest-lookup'||action==='guest-confirm'){
                let challenge;
                if(action==='guest-confirm'){
                    if(typeof body.token!=='string'||body.token.length>150)throw Error('Find your invitation again to confirm your name.');
                    challenge=await store.session(await hash(body.token));
                    if(challenge?.kind!=='lookup'||challenge.consumed||new Date(challenge.expires).getTime()<=now())return respond({error:'That name confirmation has expired. Please find your invitation again.'},401);
                }
                const name=normalise(challenge?.query||body.name);if(!name||name.length>120)throw Error('Enter your full name, first name or surname.');
                const {matches,partial}=matchGuestName(snapshot.state,name);
                if(partial&&matches.length!==1)return respond({error:'Please try your full name. A first name or surname must identify just one guest. If your full name is not working, contact Nick or Belinda.'},404);
                const ids=[...new Set(matches.map(g=>g.partyId))];
                const party=ids.length===1?snapshot.state.parties.find(p=>p.id===ids[0]):null;
                if(!party?.confirmed)return respond({error:'We could not find one confirmed invitation for that name. Please contact Nick or Belinda.'},404);
                const guests=roster(snapshot.state,party.id);
                if(challenge&&(matches[0]?.id!==challenge.guestId||party.id!==challenge.partyId||JSON.stringify(guests)!==JSON.stringify(challenge.roster)))return respond({error:'Your invitation has changed. Please find it again.'},409);
                if(snapshot.state.guests.some(g=>!g.archived&&g.partyId===party.id&&g.attendance!=='pending'))return respond({error:'This invitation already has a response. Use your private amendment link, or contact Nick or Belinda to update it.'},409);
                if(partial&&!challenge){
                    const raw=token();await store.addSession({tokenHash:await hash(raw),partyId:party.id,roster:guests,guestId:matches[0].id,query:name,kind:'lookup',expires:new Date(Math.min(now()+10*60*1000,RSVP_CLOSES_AT)).toISOString()});
                    return respond({confirmationRequired:true,matchedName:matches[0].name,confirmationToken:raw});
                }
                const raw=token();await store.addSession({tokenHash:await hash(raw),partyId:party.id,roster:guests,kind:'initial',expires:new Date(Math.min(now()+30*60*1000,RSVP_CLOSES_AT)).toISOString()});
                return respond({title:party.name,guests:guests.map(g=>({...g,age:snapshot.state.guests.find(member=>member.id===g.id).age||'adult'})),token:raw});
            }
            if(action==='guest-manage'||action==='guest-submit'){
                if(typeof body.token!=='string'||body.token.length>150)throw Error('Your RSVP link has expired. Please find your invitation again.');
                const tokenHash=await hash(body.token);const session=await store.session(tokenHash);
                if(!session||session.consumed||new Date(session.expires).getTime()<=now())return respond({error:'This RSVP link has expired or was replaced. Please use your latest amendment link, or contact us.'},401);
                if(!['initial','manage'].includes(session.kind))return respond({error:'Confirm your name before opening your RSVP.'},403);
                const party=snapshot.state.parties.find(p=>p.id===session.partyId);
                const members=roster(snapshot.state,session.partyId);
                if(!party?.confirmed||JSON.stringify(members)!==JSON.stringify(session.roster))return respond({error:'Your invitation has changed. Please contact Nick or Belinda for an updated invitation.'},409);
                if(action==='guest-manage'){
                    if(session.kind!=='manage')return respond({error:'Use your private amendment link.'},403);
                    return respond({title:party.name,guests:members.map(g=>({...g,...Object.fromEntries(['age','attendance','starter','main','wine','needs'].map(k=>[k,snapshot.state.guests.find(x=>x.id===g.id)[k]]))})),email:party.email,song:party.song||'',token:body.token});
                }
                if(session.kind==='initial'&&snapshot.state.guests.some(g=>!g.archived&&g.partyId===party.id&&g.attendance!=='pending'))return respond({error:'This invitation has already replied. Please use your latest private amendment link.'},409);
                const next=applyResponse(snapshot.state,party.id,body.answers,body.email,body.song);
                const raw=token();const manageUrl=new URL(siteUrl);manageUrl.hash='rsvp-edit='+raw;
                const nextSession={tokenHash:await hash(raw),partyId:party.id,roster:members,kind:'manage',expires:new Date(RSVP_CLOSES_AT).toISOString()};
                const attendees=body.answers.filter(a=>a.attendance==='accepted').length;
                const summary=`${party.name}: ${attendees} attending, ${members.length-attendees} declining`;
                const details=members.map(g=>{const a=body.answers.find(a=>a.id===g.id);return `${g.name}: ${a.attendance}${a.attendance==='accepted'&&g.event==='day'?`\nStarter: ${a.starter}\nMain: ${a.main}`:''}`;}).join('\n\n');
                const outbox=[{id:crypto.randomUUID(),recipient:body.email,kind:'confirmation',message:{to:[body.email],subject:'Your RSVP for Nick & Belinda',text:`Thank you for your RSVP.\n\n${details}\n\nKeep this private link to amend your reply through ${RSVP_DEADLINE_LABEL} (UK time). It will close after that date:\n${manageUrl.href}`}}];
                for(const recipient of adminRecipients)outbox.push({id:crypto.randomUUID(),recipient,kind:'admin',message:{to:[recipient],subject:`Wedding RSVP: ${party.name}`,text:`${summary}\n\nOpen the admin dashboard to review the response.`}});
                if(rsvpIsClosed(now()))return closed();
                const revision=await store.commit({expected:snapshot.revision,state:next,summary,actor:'Guest RSVP',kind:'rsvp',consumeToken:tokenHash,nextSession,outbox,deadlineAt:RSVP_CLOSES_AT});
                if(revision===null){if(rsvpIsClosed(now()))return closed();return respond({error:'A response or guest detail changed while you were replying. Please review your invitation again.',conflict:true},409);}
                // Save has committed before the email attempt; an email failure cannot erase the RSVP.
                const sending=sendPending().catch(()=>console.error('Wedding email dispatch failed; the RSVP remains saved.'));
                if(schedule)schedule(sending);else await sending;
                return respond({saved:true,manageUrl:manageUrl.href,emailConfigured:emailReady});
            }
            throw Error('Unknown action.');
        }catch(error){
            console.error('Wedding API:',safeError(error));
            return respond({error:error?.publicMessage||safeError(error)},400);
        }
    };
}
export {emptyState};
