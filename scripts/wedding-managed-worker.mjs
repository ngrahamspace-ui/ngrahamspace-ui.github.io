import {createApplication} from './application.mjs';
import {createD1Store} from './wedding-d1-store.mjs';
import {assets} from './assets.mjs';

const security={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'self'"};
export function identity(request,env){
    const id=request.headers.get('oai-authenticated-user-id'),email=request.headers.get('oai-authenticated-user-email')?.toLowerCase();
    const allowed=(env.WEDDING_ADMIN_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    return id&&email&&allowed.includes(email)?{id,email}:null;
}
export default {async fetch(request,env,ctx){
    const url=new URL(request.url),user=identity(request,env);
    if(url.pathname==='/api'){
        const authenticated=user;
        const store=createD1Store(env.DB,async id=>!!authenticated&&authenticated.id===id);
        return createApplication({store,authenticate:async()=>authenticated,origins:[url.origin,'https://nickandbelinda.com','https://www.nickandbelinda.com','https://ngrahamspace-ui.github.io','http://127.0.0.1:4173','http://localhost:4173'],siteUrl:'https://nickandbelinda.com/',emailConfig:{apiKey:env.RESEND_API_KEY,from:env.RESEND_FROM,admin:(env.WEDDING_NOTIFICATION_EMAILS||'').split(',').map(value=>value.trim()).filter(Boolean),sendAfter:env.WEDDING_EMAIL_ENABLED_AT},schedule:promise=>ctx.waitUntil(promise)})(request);
    }
    if(url.pathname==='/'||url.pathname==='/admin')return Response.redirect(url.origin+'/admin/',302);
    if(url.pathname==='/admin/'||url.pathname==='/admin/index.html'){
        if(!request.headers.get('oai-authenticated-user-id'))return Response.redirect(url.origin+'/signin-with-chatgpt?return_to=%2Fadmin%2F',302);
        if(!user)return new Response('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Private wedding workspace</title><body><h1>This workspace is private</h1><p>Sign in with an approved wedding admin account.</p><a target="_top" href="/signout-with-chatgpt?return_to=%2Fadmin%2F">Use another account</a></body></html>',{status:403,headers:{...security,'Content-Type':'text/html; charset=utf-8'}});
    }
    const asset=assets[url.pathname];
    if(!asset)return new Response('Not found',{status:404,headers:security});
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Use GET',{status:405,headers:security});
    return new Response(request.method==='HEAD'?null:asset.body,{headers:{...security,'Content-Type':asset.type}});
}};
