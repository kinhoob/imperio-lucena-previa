create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

alter function public.is_admin() security invoker;
alter function public.is_admin() set search_path = '';
alter function public.preview_active() set schema private;
alter function private.preview_active() set search_path = '';
revoke all on function private.preview_active() from public;
grant execute on function private.preview_active() to anon, authenticated;

alter table public.orders add column request_fingerprint text;
alter table public.products add constraint products_stock_nonnegative
  check (stock >= 0) not valid;

create function private.place_order(p_request_id uuid, p_customer jsonb, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  item jsonb;
  product public.products;
  registration public.orders;
  requested record;
  sanitized jsonb := '[]'::jsonb;
  customer jsonb;
  fingerprint text;
  total_price numeric := 0;
  unit_price numeric;
  all_priced boolean := true;
begin
  if private.preview_active() and not coalesce(public.is_admin(), false) then
    raise exception 'O envio de pedidos está indisponível.';
  end if;
  if p_request_id is null or jsonb_typeof(p_customer) is distinct from 'object'
      or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Confira os dados da sacola.';
  end if;
  if jsonb_array_length(p_items) not between 1 and 40 or length(p_customer::text) > 2400 then
    raise exception 'Confira a quantidade de itens e os dados de entrega.';
  end if;
  customer := jsonb_build_object(
    'name', btrim(coalesce(p_customer->>'name', '')),
    'recebimento', btrim(coalesce(p_customer->>'recebimento', '')),
    'rua', btrim(coalesce(p_customer->>'rua', '')),
    'numero', btrim(coalesce(p_customer->>'numero', '')),
    'bairro', btrim(coalesce(p_customer->>'bairro', '')),
    'obs', btrim(coalesce(p_customer->>'obs', ''))
  );
  if customer->>'recebimento' not in ('', 'Retirada na loja', 'Entrega')
      or (customer->>'recebimento' = 'Entrega' and
          '' in (customer->>'rua', customer->>'numero', customer->>'bairro')) then
    raise exception 'Confira os dados de entrega.';
  end if;
  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item) is distinct from 'object'
        or coalesce(length(item->>'product_id'), 0) not between 1 and 160
        or jsonb_typeof(item->'qty') is distinct from 'number'
        or coalesce(item->>'qty','') !~ '^[1-9][0-9]{0,2}$'
        or length(coalesce(item->>'variant', '')) > 300 then
      raise exception 'Confira as quantidades da sacola.';
    end if;
  end loop;
  fingerprint := md5(jsonb_build_array(customer,p_items)::text);
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  select * into registration from public.orders where id = p_request_id;
  if found then
    if registration.request_fingerprint is distinct from fingerprint then
      raise exception 'A sacola mudou. Atualize os dados e tente novamente.';
    end if;
  else
    for requested in
      select value->>'product_id' id, sum((value->>'qty')::int) qty
      from jsonb_array_elements(p_items) group by 1 order by 1
    loop
      select * into product from public.products where id = requested.id for share;
      if not found or product.active is not true or product.sold_out
          or (product.stock is not null and requested.qty > product.stock) then
        raise exception 'Uma peça da sacola ficou indisponível. Atualize a página e revise a sacola.';
      end if;
    end loop;
    for item in select value from jsonb_array_elements(p_items) loop
      select * into strict product from public.products where id = item->>'product_id';
      unit_price := coalesce(product.promo_price, product.price);
      if unit_price is not null and (unit_price < 0 or unit_price::text in ('NaN','Infinity','-Infinity')) then
        raise exception 'Uma peça está com preço inválido. Consulte a loja.';
      end if;
      all_priced := all_priced and unit_price is not null;
      total_price := total_price + coalesce(unit_price,0) * (item->>'qty')::int;
      sanitized := sanitized || jsonb_build_object(
        'product_id', product.id, 'name', product.name, 'qty', (item->>'qty')::int,
        'variant', coalesce(item->>'variant',''), 'price', unit_price
      );
    end loop;
    insert into public.orders(id,code,status,customer,items,total,request_fingerprint)
    values(p_request_id, '#' || upper(left(replace(p_request_id::text,'-',''),16)),
      'pendente', customer, sanitized, case when all_priced then total_price end, fingerprint)
    returning * into registration;
  end if;
  return jsonb_build_object('code',registration.code,'items',registration.items,'total',registration.total);
end;
$$;
revoke all on function private.place_order(uuid,jsonb,jsonb) from public;
grant execute on function private.place_order(uuid,jsonb,jsonb) to anon,authenticated;

create function public.place_order(p_request_id uuid, p_customer jsonb, p_items jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.place_order(p_request_id,p_customer,p_items) $$;
revoke all on function public.place_order(uuid,jsonb,jsonb) from public;
grant execute on function public.place_order(uuid,jsonb,jsonb) to anon,authenticated;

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
  update public.products as p set stock = p.stock - totals.qty::int, updated_at = now()
  from (select value->>'product_id' id, sum((value->>'qty')::int) qty
    from jsonb_array_elements(order_row.items) group by 1) totals
  where p.id = totals.id and p.stock is not null;
  update public.orders set status = 'confirmada', confirmed_at = now() where id = p_id;
  return json_build_object('ok',true,'already',false);
end;
$$;
revoke all on function public.confirm_order(uuid) from public,anon;
grant execute on function public.confirm_order(uuid) to authenticated;
