import { createClient } from 'npm:@supabase/supabase-js@2';
import { createApplication } from '../_shared/application.mjs';
const url=Deno.env.get('SUPABASE_URL');
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const unwrap=({data,error})=>{if(error){console.error(error);throw Object.assign(new Error('The database is unavailable. Please try again.'),{publicMessage:'The database is unavailable. Please try again.'});}return data;};
const store={
    async load(){const row=unwrap(await db.from('wedding_state').select('payload,revision').eq('id',1).single());return {state:row.payload,revision:Number(row.revision)};},
    async isAdmin(id){return !!unwrap(await db.from('wedding_admins').select('user_id').eq('user_id',id).maybeSingle());},
    async history(){return {activity:unwrap(await db.from('wedding_activity').select('id,created_at,summary,actor,kind').order('id',{ascending:false}).limit(100)),emails:unwrap(await db.from('wedding_outbox').select('id,created_at,recipient,kind,status,error').order('created_at',{ascending:false}).limit(100))};},
    async commit(change){return unwrap(await db.rpc('wedding_commit',{p_change:change}));},
    async addSession(s){unwrap(await db.from('wedding_sessions').insert({token_hash:s.tokenHash,party_id:s.partyId,roster:s.roster,kind:s.kind,expires:s.expires}));},
    async session(tokenHash){const row=unwrap(await db.from('wedding_sessions').select('*').eq('token_hash',tokenHash).maybeSingle());return row&&{partyId:row.party_id,roster:row.roster,kind:row.kind,expires:row.expires,consumed:row.consumed};},
    async rateLimit(key,limit){return unwrap(await db.rpc('wedding_rate_limit',{p_key:key,p_limit:limit}));},
    async claimEmails(){return unwrap(await db.rpc('wedding_claim_emails'));},
    async emailResult(id,status,providerId,error){unwrap(await db.from('wedding_outbox').update({status,provider_id:providerId,error,claimed_at:null}).eq('id',id));}
};
const allowed=(Deno.env.get('WEDDING_ALLOWED_ORIGINS')||'https://nickandbelinda.com').split(',').map(x=>x.trim()).filter(Boolean);
Deno.serve(createApplication({store,origins:allowed,siteUrl:Deno.env.get('WEDDING_SITE_URL')||'https://nickandbelinda.com/',schedule:(promise)=>EdgeRuntime.waitUntil(promise),emailConfig:{apiKey:Deno.env.get('RESEND_API_KEY'),from:Deno.env.get('WEDDING_FROM_EMAIL'),admin:(Deno.env.get('WEDDING_ADMIN_EMAILS')||Deno.env.get('WEDDING_ADMIN_EMAIL')||'').split(',').map(x=>x.trim()).filter(Boolean)},authenticate:async(request)=>{
    const header=request.headers.get('authorization');if(!header?.startsWith('Bearer '))return null;
    const {data,error}=await db.auth.getUser(header.slice(7));return error?null:data.user;
}}));
