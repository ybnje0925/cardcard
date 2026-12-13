begin;
create table if not exists public.cardcard_state (
 user_id uuid primary key references auth.users on delete cascade,
 data jsonb not null, revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
create table if not exists public.cardcard_logs (
 id uuid not null, user_id uuid not null references auth.users on delete cascade,
 card_id text not null, action text not null check(action in ('add','set','previous','undo')),
 month text not null, delta_krw bigint not null, before_value bigint, after_value bigint,
 memo text, source text not null check(source in ('app','agent')),
 created_at timestamptz not null default now(), primary key(user_id,id)
);
alter table public.cardcard_state enable row level security;
alter table public.cardcard_logs enable row level security;
revoke all on public.cardcard_state,public.cardcard_logs from public,anon,authenticated;
grant select,insert on public.cardcard_state,public.cardcard_logs to authenticated;
grant update(data,revision,updated_at) on public.cardcard_state to authenticated;
drop policy if exists cardcard_owner on public.cardcard_state;
create policy cardcard_owner on public.cardcard_state to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
drop policy if exists cardcard_owner on public.cardcard_logs;
create policy cardcard_owner on public.cardcard_logs to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create or replace function public.cardcard_save(expected bigint, payload jsonb, event_id uuid default null)
returns bigint language plpgsql security invoker set search_path='' as $$
declare
 owner_id uuid := auth.uid();
 saved bigint;
 entry jsonb := payload->'logs'->0;
begin
 if expected=0 then
  insert into public.cardcard_state(user_id,data) values(owner_id,payload)
  on conflict do nothing returning revision into saved;
 else
  update public.cardcard_state set data=payload,revision=revision+1,updated_at=now()
  where user_id=owner_id and revision=expected returning revision into saved;
 end if;
 if saved is null then raise exception 'revision_conflict'; end if;
 if event_id is not null then
  if (entry->>'id')::uuid is distinct from event_id then raise exception 'invalid_event'; end if;
  insert into public.cardcard_logs(id,user_id,card_id,action,month,delta_krw,before_value,after_value,memo,source)
  values(event_id,owner_id,entry->>'card_id',entry->>'action',entry->>'month',
    (entry->>'delta_krw')::bigint,(entry->>'before_value')::bigint,(entry->>'after_value')::bigint,
    entry->>'memo',entry->>'source');
 end if;
 return saved;
end $$;
revoke all on function public.cardcard_save(bigint,jsonb,uuid) from public,anon;
grant execute on function public.cardcard_save(bigint,jsonb,uuid) to authenticated;
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='cardcard_state') then
  alter publication supabase_realtime add table public.cardcard_state;
 end if;
end $$;
commit;
