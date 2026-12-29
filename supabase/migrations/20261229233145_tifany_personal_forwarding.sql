-- Personal forwarding aliases and private pending text previews.
create table public.tifany_forwarding_addresses (
  user_id uuid primary key references auth.users(id) on delete cascade,
  alias_id uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.tifany_forwarding_addresses enable row level security;
revoke all on table public.tifany_forwarding_addresses from public, anon, authenticated;
grant select on table public.tifany_forwarding_addresses to authenticated;
grant select, update on table public.tifany_forwarding_addresses to service_role;
create policy tifany_forwarding_own_read on public.tifany_forwarding_addresses for select to authenticated using ((select auth.uid()) = user_id);

create table public.tifany_forwarded_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  receipt_key text not null unique check (length(receipt_key)=64),
  subject text not null check (length(subject)<=300),
  preview text not null check (length(preview)<=4000),
  received_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending','processed','discarded')),
  constraint tifany_forwarded_cleared check (state='pending' or (subject='' and preview=''))
);
create index tifany_forwarded_owner_received_idx on public.tifany_forwarded_emails (user_id, received_at desc);
alter table public.tifany_forwarded_emails enable row level security;
revoke all on table public.tifany_forwarded_emails from public, anon, authenticated;
grant select on table public.tifany_forwarded_emails to authenticated;
grant update (state,subject,preview) on public.tifany_forwarded_emails to authenticated;
grant select,insert on public.tifany_forwarded_emails to service_role;
create policy tifany_forwarded_own_read on public.tifany_forwarded_emails for select to authenticated using ((select auth.uid()) = user_id);
create policy tifany_forwarded_own_clear on public.tifany_forwarded_emails for update to authenticated
  using ((select auth.uid()) = user_id and state='pending')
  with check ((select auth.uid()) = user_id and state in ('processed','discarded') and subject='' and preview='');

-- Backfill registered accounts and issue addresses on future registration.
create schema if not exists tifany_private;
revoke all on schema tifany_private from public, anon, authenticated;
create function tifany_private.issue_forwarding_address() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tifany_forwarding_addresses(user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function tifany_private.issue_forwarding_address() from public, anon, authenticated;
create trigger tifany_issue_forwarding_address after insert on auth.users for each row execute function tifany_private.issue_forwarding_address();
insert into public.tifany_forwarding_addresses(user_id) select id from auth.users on conflict (user_id) do nothing;

-- Signed inbound provider events only: serialize delivery per alias and enforce queue limits.
create function public.tifany_receive_forwarded_email(p_alias uuid, p_receipt text, p_subject text, p_preview text) returns text
language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid;
begin
  select user_id into owner_id from public.tifany_forwarding_addresses where alias_id=p_alias for update;
  if owner_id is null then return 'unknown'; end if;
  if exists(select 1 from public.tifany_forwarded_emails where receipt_key=p_receipt) then return 'duplicate'; end if;
  if (select count(*) from public.tifany_forwarded_emails where user_id=owner_id and received_at >= now()-interval '24 hours') >= 20
     or (select count(*) from public.tifany_forwarded_emails where user_id=owner_id and state='pending') >= 50 then
     return 'limit';
  end if;
  insert into public.tifany_forwarded_emails(user_id,receipt_key,subject,preview) values(owner_id,p_receipt,p_subject,p_preview)
    on conflict (receipt_key) do nothing;
  if not found then return 'duplicate'; end if;
  return 'saved';
end;
$$;
revoke all on function public.tifany_receive_forwarded_email(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.tifany_receive_forwarded_email(uuid,text,text,text) to service_role;

alter table public.tifany_ai_tifs add column forward_source_key uuid;
create unique index tifany_ai_tifs_forward_source_idx on public.tifany_ai_tifs(user_id,forward_source_key) where forward_source_key is not null;
