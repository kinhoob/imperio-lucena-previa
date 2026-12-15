-- Separate internal price from the anonymous products API. Retail stays products.price.
begin;

create table if not exists public.product_wholesale_prices (
  product_id text primary key references public.products(id) on delete cascade,
  price numeric(12,2) not null check (price >= 0 and price <> 'NaN'::numeric)
);
alter table public.product_wholesale_prices enable row level security;
revoke all on public.product_wholesale_prices from public, anon, authenticated;
grant select, insert, update, delete on public.product_wholesale_prices to authenticated;
drop policy if exists product_wholesale_admin on public.product_wholesale_prices;
create policy product_wholesale_admin on public.product_wholesale_prices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.save_product_prices(p_product jsonb, p_wholesale numeric)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v public.products;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Acesso restrito ao painel' using errcode = '42501';
  end if;
  v := jsonb_populate_record(null::public.products, p_product);
  if v.featured is not null then
    update public.products set featured = null
      where featured = v.featured and id <> v.id;
  end if;
  insert into public.products (id, category_id, name, description, price, promo_price, stock,
    badge, availability, img, images, opts, cor, banho, featured, best, active, sold_out, updated_at)
  values (v.id, v.category_id, v.name, v.description, v.price, v.promo_price, v.stock,
    v.badge, v.availability, v.img, v.images, v.opts, v.cor, v.banho, v.featured, v.best,
    v.active, v.sold_out, v.updated_at)
  on conflict (id) do update set category_id = excluded.category_id, name = excluded.name,
    description = excluded.description, price = excluded.price, promo_price = excluded.promo_price,
    stock = excluded.stock, badge = excluded.badge, availability = excluded.availability,
    img = excluded.img, images = excluded.images, opts = excluded.opts, cor = excluded.cor,
    banho = excluded.banho, featured = excluded.featured, best = excluded.best, active = excluded.active,
    sold_out = excluded.sold_out, updated_at = excluded.updated_at;
  if p_wholesale is null then
    delete from public.product_wholesale_prices where product_id = v.id;
  else
    insert into public.product_wholesale_prices(product_id, price) values (v.id, p_wholesale)
      on conflict (product_id) do update set price = excluded.price;
  end if;
end;
$$;
revoke all on function public.save_product_prices(jsonb, numeric) from public, anon, authenticated;
grant execute on function public.save_product_prices(jsonb, numeric) to authenticated;
notify pgrst, 'reload schema';
commit;
