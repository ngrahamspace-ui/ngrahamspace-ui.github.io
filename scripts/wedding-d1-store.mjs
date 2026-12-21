import {emptyState} from './wedding-model.mjs';

// A guarded batch commits the state, audit entry, token rotation and outbox together.
// D1 serializes the transaction; stale revisions cannot write any dependent rows.
export function createD1Store(db,isAdmin=async()=>false){
    const sql=(text,...values)=>db.prepare(text).bind(...values);
    return {
        isAdmin,
        async load(){const row=await sql('SELECT payload,revision FROM state WHERE id=1').first();return row?{state:JSON.parse(row.payload),revision:row.revision}:{state:emptyState(),revision:0};},
        async history(){const [activity,emails]=await db.batch([sql('SELECT id,created_at,summary,actor,kind FROM activity ORDER BY id DESC LIMIT 100'),sql('SELECT id,created_at,recipient,kind,status,error FROM outbox ORDER BY created_at DESC LIMIT 100')]);return {activity:activity.results,emails:emails.results};},
        async commit(change){
            const marker=crypto.randomUUID(),now=new Date().toISOString(),payload=JSON.stringify(change.state);
            const current=await this.load();if(current.revision!==change.expected)return null;
            const guard='EXISTS(SELECT 1 FROM state WHERE id=1 AND last_write_id=?)';
            const batch=[sql('INSERT OR IGNORE INTO state(id,payload,revision,last_write_id) VALUES(1,?,0,NULL)',JSON.stringify(emptyState()))];
            let update='UPDATE state SET payload=?,revision=revision+1,last_write_id=? WHERE id=1 AND revision=?';
            const args=[payload,marker,change.expected];
            if(change.deadlineAt!==undefined){update+=' AND unixepoch() < ?';args.push(Math.floor(change.deadlineAt/1000));}
            if(change.consumeToken){update+=' AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=? AND consumed=0 AND json_extract(payload,\'$.expires\')>?)';args.push(change.consumeToken,now);}
            batch.push(sql(update+' RETURNING revision',...args));
            batch.push(sql(`INSERT INTO activity(created_at,summary,actor,kind,before_state,after_state) SELECT ?,?,?,?,?,? WHERE ${guard}`,now,change.summary,change.actor,change.kind,JSON.stringify(current.state),payload,marker));
            if(change.consumeToken)batch.push(sql(`UPDATE sessions SET consumed=1 WHERE token_hash=? AND ${guard}`,change.consumeToken,marker));
            if(change.nextSession)batch.push(sql(`INSERT INTO sessions(token_hash,payload,consumed) SELECT ?,?,0 WHERE ${guard}`,change.nextSession.tokenHash,JSON.stringify(change.nextSession),marker));
            for(const mail of change.outbox||[])batch.push(sql(`INSERT INTO outbox(id,created_at,recipient,kind,message,status) SELECT ?,?,?,?,?,'queued' WHERE ${guard}`,mail.id,now,mail.recipient,mail.kind,JSON.stringify(mail.message),marker));
            const result=await db.batch(batch);return result[1].results?.[0]?.revision??null;
        },
        async addSession(session){await sql('INSERT INTO sessions(token_hash,payload,consumed) VALUES(?,?,0)',session.tokenHash,JSON.stringify(session)).run();},
        async session(key){const row=await sql('SELECT payload,consumed FROM sessions WHERE token_hash=?',key).first();return row?{...JSON.parse(row.payload),consumed:!!row.consumed}:null;},
        async rateLimit(key,limit){const now=Date.now();const row=await sql('INSERT INTO rates(key,start,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET start=CASE WHEN rates.start<? THEN excluded.start ELSE rates.start END,attempts=CASE WHEN rates.start<? THEN 1 ELSE rates.attempts+1 END RETURNING attempts',key,now,now-3600000,now-3600000).first();return row.attempts<=limit;},
        async claimEmails(since=''){const now=Date.now();const r=await sql("UPDATE outbox SET status='sending',claimed_at=? WHERE id IN (SELECT id FROM outbox WHERE created_at>=? AND (status IN ('queued','failed') OR (status='sending' AND claimed_at<?)) LIMIT 10) RETURNING *",now,since,now-300000).all();return r.results.map(x=>({...x,message:JSON.parse(x.message)}));},
        async emailResult(id,status,providerId,error){await sql('UPDATE outbox SET status=?,provider_id=?,error=?,claimed_at=NULL WHERE id=?',status,providerId,error,id).run();}
    };
}
