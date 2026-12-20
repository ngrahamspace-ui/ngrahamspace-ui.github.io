-- Private data; browser clients have no direct table or function privileges.
create table public.wedding_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.wedding_state (
  id integer primary key check (id = 1),
  revision bigint not null default 0,
  payload jsonb not null
);
insert into public.wedding_state(id,payload)
select 1,jsonb_build_object('guests','[]'::jsonb,'parties','[]'::jsonb,'tables',jsonb_agg(jsonb_build_object('id','table-'||i,'name','Table '||i))) from generate_series(1,11) i;
create table public.wedding_activity (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  summary text not null, actor text not null, kind text not null,
  before_state jsonb not null, after_state jsonb not null
);
create table public.wedding_sessions (
  token_hash text primary key, party_id text not null, roster jsonb not null,
  kind text not null check(kind in ('initial','manage')),
  expires timestamptz not null, consumed boolean not null default false
);
create table public.wedding_rate_limits (
  key text primary key, window_start timestamptz not null default now(), attempts integer not null default 1
);
create table public.wedding_outbox (
  id uuid primary key, created_at timestamptz not null default now(),
  recipient text not null, kind text not null, message jsonb not null,
  status text not null default 'queued' check(status in ('queued','sending','sent','failed')),
  provider_id text, error text, claimed_at timestamptz
);
alter table public.wedding_admins enable row level security;
alter table public.wedding_state enable row level security;
alter table public.wedding_activity enable row level security;
alter table public.wedding_sessions enable row level security;
alter table public.wedding_rate_limits enable row level security;
alter table public.wedding_outbox enable row level security;
revoke all on public.wedding_admins, public.wedding_state, public.wedding_activity, public.wedding_sessions, public.wedding_rate_limits, public.wedding_outbox from anon, authenticated;
grant all on public.wedding_admins, public.wedding_state, public.wedding_activity, public.wedding_sessions, public.wedding_rate_limits, public.wedding_outbox to service_role;
grant usage,select on sequence public.wedding_activity_id_seq to service_role;

create function public.wedding_commit(p_change jsonb) returns bigint
language plpgsql security invoker set search_path = public, pg_temp as $$
declare current_row public.wedding_state; next_revision bigint; mail jsonb; session jsonb;
begin
  select * into current_row from public.wedding_state where id=1 for update;
  if current_row.revision <> (p_change->>'expected')::bigint then return null; end if;
  if p_change ? 'consumeToken' then
    perform 1 from public.wedding_sessions where token_hash=p_change->>'consumeToken' and consumed=false and expires>now() for update;
    if not found then return null; end if;
    update public.wedding_sessions set consumed=true where token_hash=p_change->>'consumeToken';
  end if;
  next_revision=current_row.revision+1;
  update public.wedding_state set payload=p_change->'state',revision=next_revision where id=1;
  insert into public.wedding_activity(summary,actor,kind,before_state,after_state)
    values(p_change->>'summary',p_change->>'actor',p_change->>'kind',current_row.payload,p_change->'state');
  if p_change ? 'nextSession' then
    session=p_change->'nextSession';
    insert into public.wedding_sessions(token_hash,party_id,roster,kind,expires)
      values(session->>'tokenHash',session->>'partyId',session->'roster',session->>'kind',(session->>'expires')::timestamptz);
  end if;
  for mail in select * from jsonb_array_elements(coalesce(p_change->'outbox','[]'::jsonb)) loop
    insert into public.wedding_outbox(id,recipient,kind,message) values((mail->>'id')::uuid,mail->>'recipient',mail->>'kind',mail->'message');
  end loop;
  return next_revision;
end $$;
create function public.wedding_rate_limit(p_key text,p_limit integer) returns boolean
language plpgsql security invoker set search_path = public, pg_temp as $$
declare count_now integer;
begin
  insert into public.wedding_rate_limits(key) values(p_key)
  on conflict(key) do update set
    attempts=case when wedding_rate_limits.window_start < now()-interval '1 hour' then 1 else wedding_rate_limits.attempts+1 end,
    window_start=case when wedding_rate_limits.window_start < now()-interval '1 hour' then now() else wedding_rate_limits.window_start end
  returning attempts into count_now;
  delete from public.wedding_rate_limits where window_start<now()-interval '2 hours';
  delete from public.wedding_sessions where expires<now()-interval '1 day';
  return count_now<=p_limit;
end $$;
create function public.wedding_claim_emails() returns setof public.wedding_outbox
language sql security invoker set search_path = public, pg_temp as $$
  update public.wedding_outbox set status='sending',claimed_at=now() where id in
    (select id from public.wedding_outbox where status in ('queued','failed') or (status='sending' and claimed_at<now()-interval '5 minutes') order by created_at limit 10 for update skip locked)
  returning *;
$$;
revoke all on function public.wedding_commit(jsonb),public.wedding_rate_limit(text,integer),public.wedding_claim_emails() from public,anon,authenticated;
grant execute on function public.wedding_commit(jsonb),public.wedding_rate_limit(text,integer),public.wedding_claim_emails() to service_role;
