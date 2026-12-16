alter table public.products add column if not exists sales_count integer not null default 0;

create or replace function public.confirm_order(p_id uuid)
returns json language plpgsql security invoker set search_path = ''
as $$
declare
  order_row public.orders;
  product public.products;
  requested record;
begin
  if not coalesce(public.is_admin(), false) then
    return json_build_object('ok',false,'error','Sem permissão.');
  end if;
  select * into order_row from public.orders where id = p_id for update;
  if not found then return json_build_object('ok',false,'error','Pedido não encontrado.'); end if;
  if order_row.status = 'confirmada' then return json_build_object('ok',true,'already',true); end if;
  if order_row.status <> 'pendente' then
    return json_build_object('ok',false,'error','Este pedido não está mais pendente.');
  end if;
  if jsonb_typeof(order_row.items) <> 'array' then
    return json_build_object('ok',false,'error','Pedido com itens inválidos.');
  end if;
  if jsonb_array_length(order_row.items) not between 1 and 40 or exists (
    select 1 from jsonb_array_elements(order_row.items) as item(value)
    where coalesce(value->>'product_id','') = '' or coalesce(value->>'qty','') !~ '^[1-9][0-9]{0,2}$'
  ) then
    return json_build_object('ok',false,'error','Pedido com itens ou quantidades inválidos.');
  end if;
  for requested in
    select value->>'product_id' id, sum((value->>'qty')::int) qty
    from jsonb_array_elements(order_row.items) group by 1 order by 1
  loop
    select * into product from public.products where id = requested.id for update;
    if not found then return json_build_object('ok',false,'error','Uma peça do pedido foi removida.'); end if;
    if product.active is not true or product.sold_out or product.stock < requested.qty then
      return json_build_object('ok',false,'error','Peça indisponível ou estoque insuficiente para: '||product.name);
    end if;
  end loop;
  update public.products as p
     set stock = case when p.stock is null then null else p.stock - totals.qty::int end,
         sales_count = p.sales_count + totals.qty::int,
         updated_at = now()
    from (select value->>'product_id' id, sum((value->>'qty')::int) qty
      from jsonb_array_elements(order_row.items) group by 1) totals
   where p.id = totals.id;
  update public.orders set status = 'confirmada', confirmed_at = now() where id = p_id;
  return json_build_object('ok',true,'already',false);
end;
$$;
