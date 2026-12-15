alter table public.tifany_ai_tifs add column subscription_status text not null default 'review' check (subscription_status in ('review','pending','cancelled','keep') and (kind='RENEWAL' or subscription_status='review'));
grant update (subscription_status) on public.tifany_ai_tifs to authenticated;
create policy tifany_subscription_review_update on public.tifany_ai_tifs
  for update to authenticated
  using ((select auth.uid()) = user_id and kind='RENEWAL')
  with check ((select auth.uid()) = user_id and kind='RENEWAL');
