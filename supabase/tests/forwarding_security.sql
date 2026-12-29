-- Run on a test project or with a privileged SQL connection; always rolls test data back.
begin;
do $$
declare alias uuid; account uuid; receipt text := repeat('a',64); saved text; n integer;
begin
  select user_id,alias_id into account,alias from public.tifany_forwarding_addresses limit 1;
  if account is null then raise exception 'A test account is required'; end if;
  if has_table_privilege('anon','public.tifany_forwarded_emails','SELECT') or has_table_privilege('authenticated','public.tifany_forwarded_emails','INSERT') or has_function_privilege('authenticated','public.tifany_receive_forwarded_email(uuid,text,text,text)','EXECUTE') then raise exception 'Unexpected client access'; end if;
  saved:=public.tifany_receive_forwarded_email(alias,receipt,'Synthetic test','Harmless synthetic content');
  if saved <> 'saved' then raise exception 'Delivery failed: %',saved; end if;
  if public.tifany_receive_forwarded_email(alias,receipt,'Duplicate','Duplicate') <> 'duplicate' then raise exception 'Deduplication failed'; end if;
  if public.tifany_receive_forwarded_email(gen_random_uuid(),repeat('b',64),'Unknown','Unknown') <> 'unknown' then raise exception 'Unknown alias accepted'; end if;
  perform set_config('request.jwt.claim.sub',account::text,true);
  execute 'set local role authenticated';
  select count(*) into n from public.tifany_forwarded_emails where receipt_key=receipt;
  if n<>1 then raise exception 'Owner could not read'; end if;
  update public.tifany_forwarded_emails set subject='',preview='',state='discarded' where receipt_key=receipt;
  if not found then raise exception 'Owner could not discard'; end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  select count(*) into n from public.tifany_forwarded_emails where receipt_key=receipt;
  if n<>0 then raise exception 'Cross-account read allowed'; end if;
  execute 'reset role';
end $$;
rollback;