-- Keep quota access restricted to the existing owner-run reservation function.
create index if not exists products_category_id_idx on public.products (category_id);
drop policy if exists quota_deny_direct_clients on private.freight_estimate_quota;
create policy quota_deny_direct_clients on private.freight_estimate_quota
  as restrictive for all to anon, authenticated
  using (false) with check (false);
