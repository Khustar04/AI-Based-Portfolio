begin;

create schema if not exists portfolio_private;
revoke all on schema portfolio_private from public, anon, authenticated;
create table portfolio_private.administrator (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
create table portfolio_private.audit (
  event_id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor uuid, operation text not null, resource text not null
);
alter table portfolio_private.administrator enable row level security;
alter table portfolio_private.audit enable row level security;
revoke all on all tables in schema portfolio_private from public, anon, authenticated;

-- The administrator is provisioned separately by a database owner, never by a client.
create function public.portfolio_access() returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (
    select 1 from portfolio_private.administrator a
    join auth.users u on u.id = a.user_id
    join auth.sessions s on s.user_id = u.id
    where a.user_id = auth.uid() and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until < now())
      and s.id::text = auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after > now())
      and s.created_at > now() - interval '8 hours'
  ) then case when auth.jwt()->>'aal' = 'aal2' then 'admin' else 'mfa' end
  else 'denied' end
$$;
revoke all on function public.portfolio_access() from public, anon;
grant execute on function public.portfolio_access() to authenticated;

create table if not exists public.portfolio_data (
  id text primary key, payload jsonb not null, updated_at timestamptz not null default now()
);
alter table public.portfolio_data enable row level security;
revoke all on public.portfolio_data from public, anon, authenticated;
grant select on public.portfolio_data to anon, authenticated;
grant insert (id,payload,updated_at), update (id,payload,updated_at) on public.portfolio_data to authenticated;

-- Restrictive policies also constrain older permissive policies without dropping them.
create policy portfolio_read on public.portfolio_data for select to anon, authenticated
  using (id = 'main_portfolio');
create policy portfolio_read_scope on public.portfolio_data as restrictive for select to anon, authenticated
  using (id = 'main_portfolio');
create policy portfolio_insert on public.portfolio_data for insert to authenticated with check (true);
create policy portfolio_update on public.portfolio_data for update to authenticated using (true) with check (true);
create policy portfolio_insert_scope on public.portfolio_data as restrictive for insert to authenticated
  with check (id = 'main_portfolio' and (select public.portfolio_access()) = 'admin'
    and jsonb_typeof(payload::jsonb) = 'object' and octet_length(payload::text) <= 5242880);
create policy portfolio_update_scope on public.portfolio_data as restrictive for update to authenticated
  using (id = 'main_portfolio' and (select public.portfolio_access()) = 'admin')
  with check (id = 'main_portfolio' and (select public.portfolio_access()) = 'admin'
    and jsonb_typeof(payload::jsonb) = 'object' and octet_length(payload::text) <= 5242880);
create policy portfolio_no_anon_insert on public.portfolio_data as restrictive for insert to anon with check (false);
create policy portfolio_no_anon_update on public.portfolio_data as restrictive for update to anon using (false);
create policy portfolio_no_delete on public.portfolio_data as restrictive for delete to anon, authenticated using (false);

create function portfolio_private.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into portfolio_private.audit(actor, operation, resource) values (auth.uid(), tg_op, new.id);
  return new;
end $$;
revoke all on function portfolio_private.log_change() from public, anon, authenticated;
create trigger portfolio_change after insert or update on public.portfolio_data
  for each row execute function portfolio_private.log_change();

commit;
