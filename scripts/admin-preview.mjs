// Loopback-only workspace with SQLite persistence. Production uses managed Sites storage.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {createApplication,emptyState} from '../supabase/functions/_shared/application.mjs';
import {mutate} from './wedding-model.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.WEDDING_PREVIEW_PORT||4173);
const origin=`http://127.0.0.1:${port}`;
const directory=process.env.WEDDING_PREVIEW_DATA||path.join(root,'.private');
await fs.mkdir(directory,{recursive:true});
const db=new DatabaseSync(path.join(directory,'wedding-preview.sqlite'));
db.exec(`pragma journal_mode=WAL;
create table if not exists state(id integer primary key,payload text,revision integer);
create table if not exists activity(id integer primary key autoincrement,created_at text,summary text,actor text,kind text,before_state text,after_state text);
create table if not exists sessions(token_hash text primary key,payload text,consumed integer default 0);
create table if not exists rates(key text primary key,start integer,attempts integer);
create table if not exists outbox(id text primary key,created_at text,recipient text,kind text,message text,status text default 'queued',error text,provider_id text,claimed_at integer);`);
db.prepare('insert or ignore into state values (1,?,0)').run(JSON.stringify(emptyState()));
const store={
    async load(){const row=db.prepare('select * from state where id=1').get();return {state:JSON.parse(row.payload),revision:row.revision};},
    async isAdmin(id){return id==='local-owner';},
    async history(){return {activity:db.prepare('select id,created_at,summary,actor,kind from activity order by id desc limit 100').all(),emails:db.prepare('select id,created_at,recipient,kind,status,error from outbox order by created_at desc limit 100').all()};},
    async commit(change){db.exec('begin immediate');try{
        if(change.deadlineAt!==undefined&&Date.now()>=change.deadlineAt){db.exec('rollback');return null;}
        const current=db.prepare('select * from state where id=1').get();if(current.revision!==change.expected){db.exec('rollback');return null;}
        if(change.consumeToken){const session=await this.session(change.consumeToken);if(!session||session.consumed||new Date(session.expires).getTime()<Date.now()){db.exec('rollback');return null;}db.prepare('update sessions set consumed=1 where token_hash=?').run(change.consumeToken);}
        const revision=current.revision+1;db.prepare('update state set payload=?,revision=? where id=1').run(JSON.stringify(change.state),revision);
        db.prepare('insert into activity(created_at,summary,actor,kind,before_state,after_state) values(?,?,?,?,?,?)').run(new Date().toISOString(),change.summary,change.actor,change.kind,current.payload,JSON.stringify(change.state));
        if(change.nextSession)await this.addSession(change.nextSession);
        for(const mail of change.outbox||[])db.prepare('insert into outbox(id,created_at,recipient,kind,message) values(?,?,?,?,?)').run(mail.id,new Date().toISOString(),mail.recipient,mail.kind,JSON.stringify(mail.message));
        db.exec('commit');return revision;
    }catch(error){db.exec('rollback');throw error;}},
    async addSession(session){db.prepare('insert into sessions(token_hash,payload) values(?,?)').run(session.tokenHash,JSON.stringify(session));},
    async session(key){const row=db.prepare('select * from sessions where token_hash=?').get(key);return row?{...JSON.parse(row.payload),consumed:!!row.consumed}:null;},
    async rateLimit(key,limit){const now=Date.now();const previous=db.prepare('select * from rates where key=?').get(key);const attempts=!previous||now-previous.start>3600000?1:previous.attempts+1;db.prepare('insert or replace into rates values(?,?,?)').run(key,attempts===1?now:previous.start,attempts);return attempts<=limit;},
    async claimEmails(){const items=db.prepare("select * from outbox where status in ('queued','failed') or (status='sending' and claimed_at<?) limit 10").all(Date.now()-300000);for(const item of items)db.prepare("update outbox set status='sending',claimed_at=? where id=?").run(Date.now(),item.id);return items.map(item=>({...item,message:JSON.parse(item.message)}));},
    async emailResult(id,status,providerId,error){db.prepare('update outbox set status=?,provider_id=?,error=?,claimed_at=null where id=?').run(status,providerId,error,id);}
};
if(!process.env.WEDDING_PREVIEW_DATA){
    try{const initial=await store.load();if(!initial.state.guests.length){const seed=JSON.parse(await fs.readFile(path.join(root,'.private/guest-import.json'),'utf8'));const result=mutate(initial.state,{type:'import',data:seed});await store.commit({expected:initial.revision,state:result.state,summary:result.summary,actor:'Local import',kind:'admin'});}}
    catch(error){if(error.code!=='ENOENT')throw error;}
}
const app=createApplication({store,authenticate:async request=>request.headers.get('x-wedding-admin')==='1'?{id:'local-owner',email:'Local admin'}:null,origins:[origin,`http://localhost:${port}`],siteUrl:origin+'/rsvp-preview',emailConfig:null});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.jfif':'image/jpeg','.mp4':'video/mp4','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon'};
const server=http.createServer(async(req,res)=>{
    if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)){res.writeHead(403);res.end('Loopback preview only.');return;}
    try{
        const url=new URL(req.url,origin);
        if(url.pathname==='/__preview/api'){
            let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>750000){res.writeHead(413);res.end();return;}chunks.push(chunk);}
            const response=await app(new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})}));
            res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
        }
        if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
        if(url.pathname==='/scripts/rsvp-config.js'){res.writeHead(200,{'Content-Type':mime['.js'],'Cache-Control':'no-store'});res.end('window.WEDDING_CONFIG=Object.freeze({previewApi:"/__preview/api"});');return;}
        let name=decodeURIComponent(url.pathname);
        if(name==='/')name='/index.html';if(name==='/admin') {res.writeHead(302,{Location:'/admin/'});res.end();return;}
        if(name==='/admin/')name='/admin/index.html';if(name==='/rsvp-preview')name='/_preview/index.html';
        if(!/^\/(?:index\.html|admin\/index\.html|_preview\/index\.html|styles\/[\w.-]+\.css|scripts\/(?:rsvp-config\.js|wedding-model\.mjs|wedding-client\.mjs|admin\.mjs|household-rsvp\.js|main\.js|accommodation\.js|adventures\.js)|assets\/.+)$/u.test(name)){res.writeHead(404);res.end('Not found');return;}
        const filename=path.resolve(root,'.'+name);if(!filename.startsWith(root+path.sep)&&!filename.startsWith(root)){res.writeHead(404);res.end();return;}
        const data=await fs.readFile(filename);
        const extension=path.extname(filename).toLowerCase();
        const headers={'Content-Type':mime[extension]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
        if(extension==='.mp4'){
            headers['Accept-Ranges']='bytes';
            if(req.headers.range){
                const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
                const start=range?.[1]?Number(range[1]):Math.max(0,data.length-Number(range?.[2]));
                const end=range?.[1]&&range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
                if(!range||(!range[1]&&!range[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=data.length||start>end){res.writeHead(416,{'Content-Range':`bytes */${data.length}`});res.end();return;}
                res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${data.length}`,'Content-Length':end-start+1});
                res.end(req.method==='HEAD'?undefined:data.subarray(start,end+1));return;
            }
        }
        res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:data);
    }catch(error){res.writeHead(error.code==='ENOENT'?404:500,{'Content-Type':'text/plain'});res.end(error.code==='ENOENT'?'Not found':'Preview error');}
});
server.listen(port,'127.0.0.1',()=>console.log(`Admin: ${origin}/admin/\nGuest RSVP preview: ${origin}/rsvp-preview\nLocal SQLite workspace; production has its own shared database.`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0);}));
