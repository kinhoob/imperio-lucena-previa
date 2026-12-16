-- Apply after deploying the storefront that calls place_order.
drop policy if exists "ord insert" on public.orders;
revoke insert on public.orders from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
