begin;

-- products is readable by the storefront. Never store unit cost in that table.
create table public.product_costs (
  product_id text primary key references public.products(id) on delete cascade,
  unit_cost numeric(12,2) not null check (unit_cost between 0 and 9999999999.99)
);
alter table public.product_costs enable row level security;
revoke all on table public.product_costs from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.product_costs to authenticated;
create policy product_costs_admin on public.product_costs
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- A product update and its optional cost change succeed or roll back together.
create function public.save_product_with_cost(p_product jsonb, p_wholesale numeric, p_unit_cost numeric)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Acesso restrito ao painel' using errcode = '42501';
  end if;
  if p_unit_cost is not null and (not (p_unit_cost between 0 and 9999999999.99) or p_unit_cost <> round(p_unit_cost,2)) then
    raise exception 'Custo unitário inválido' using errcode = '22023';
  end if;
  perform public.save_product_prices(p_product, p_wholesale);
  if p_unit_cost is null then
    delete from public.product_costs where product_id = p_product->>'id';
  else
    insert into public.product_costs(product_id, unit_cost) values (p_product->>'id', p_unit_cost)
    on conflict (product_id) do update set unit_cost = excluded.unit_cost;
  end if;
end;
$$;

-- The whole report comes from one statement and is not split by the API row cap.
create function public.inventory_valuation_rows()
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Acesso restrito ao painel' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', p.name, 'stock', p.stock, 'unit_cost', c.unit_cost::text,
      'price', case when coalesce(p.promo_price,p.price) between 0 and 99999999.99
        then coalesce(p.promo_price,p.price)::text end,
      'listed', (p.active is true and not p.sold_out)
    ) order by p.name, p.id), '[]'::jsonb)
    from public.products p left join public.product_costs c on c.product_id = p.id
    where p.stock is distinct from 0
  );
end;
$$;
revoke all on function public.save_product_with_cost(jsonb,numeric,numeric), public.inventory_valuation_rows() from public, anon, authenticated, service_role;
grant execute on function public.save_product_with_cost(jsonb,numeric,numeric), public.inventory_valuation_rows() to authenticated;
notify pgrst, 'reload schema';
commit;
