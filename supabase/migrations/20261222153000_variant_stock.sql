begin;
set local lock_timeout = '5s';

-- Null keeps the product's original general stock. No existing row is edited.
alter table public.products add column variant_stock jsonb;

create function private.variant_stock_total(p_variants jsonb) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  v jsonb;
  vid text;
  label text;
  photo jsonb;
  photo_key text;
  ids text[] := '{}';
  labels text[] := '{}';
  total integer := 0;
begin
  if p_variants is null then return null; end if;
  if jsonb_typeof(p_variants) <> 'array' then raise exception 'Variações inválidas.'; end if;
  if jsonb_array_length(p_variants) not between 1 and 120 then raise exception 'Cadastre de 1 a 120 variações.'; end if;
  for v in select value from jsonb_array_elements(p_variants) loop
    if jsonb_typeof(v) <> 'object' or not (v ?& array['id','label','qty']) or v - array['id','label','qty','photos'] <> '{}'::jsonb
      or jsonb_typeof(v->'id') <> 'string' or jsonb_typeof(v->'label') <> 'string' or jsonb_typeof(v->'qty') <> 'number'
      or coalesce(v->>'qty','') !~ '^(0|[1-9][0-9]{0,4})$' then
      raise exception 'Confira a quantidade e o nome de cada variação.';
    end if;
    vid := v->>'id'; label := lower(btrim(v->>'label'));
    if vid !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or char_length(label) not between 1 and 85 or v->>'label' ~ '[[:cntrl:]]'
      or vid = any(ids) or label = any(labels) then
      raise exception 'Use nomes diferentes e válidos para as variações.';
    end if;
    if v ? 'photos' then
      if jsonb_typeof(v->'photos') <> 'array' then raise exception 'Fotos da variação inválidas.'; end if;
      if jsonb_array_length(v->'photos') > 6 then raise exception 'Até 6 fotos por variação.'; end if;
      for photo in select value from jsonb_array_elements(v->'photos') loop
        photo_key := photo #>> '{}';
        if jsonb_typeof(photo) <> 'string' or not (photo_key ~ '^[a-z0-9-]{1,85}$'
          or photo_key ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/produtos/fotos/[0-9]+-[a-z0-9]+[.]jpg$') then
          raise exception 'Use fotos enviadas pelo painel.';
        end if;
      end loop;
    end if;
    ids := array_append(ids,vid); labels := array_append(labels,label);
    total := total + (v->>'qty')::int;
  end loop;
  return total;
end;
$$;
revoke all on function private.variant_stock_total(jsonb) from public,anon;
grant execute on function private.variant_stock_total(jsonb) to authenticated;
alter table public.products add constraint variant_stock_consistent
  check (variant_stock is null or stock is not distinct from private.variant_stock_total(variant_stock));

-- Old admin pages may save details, but cannot overwrite the sum of the new stock.
CREATE OR REPLACE FUNCTION public.save_product_prices(p_product jsonb, p_wholesale numeric)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ declare v public.products; begin if not coalesce(public.is_admin(), false) then raise exception 'Acesso restrito ao painel' using errcode = '42501'; end if; v := jsonb_populate_record(null::public.products, p_product); if v.featured is not null then update public.products set featured = null where featured = v.featured and id <> v.id; end if; insert into public.products (id, category_id, name, description, price, promo_price, stock, badge, availability, img, images, opts, cor, banho, featured, best, active, sold_out, updated_at) values (v.id, v.category_id, v.name, v.description, v.price, v.promo_price, v.stock, v.badge, v.availability, v.img, v.images, v.opts, v.cor, v.banho, v.featured, v.best, v.active, v.sold_out, v.updated_at) on conflict (id) do update set category_id = excluded.category_id, name = excluded.name, description = excluded.description, price = excluded.price, promo_price = excluded.promo_price, stock = case when products.variant_stock is null then excluded.stock else products.stock end, badge = excluded.badge, availability = excluded.availability, img = excluded.img, images = excluded.images, opts = excluded.opts, cor = excluded.cor, banho = excluded.banho, featured = excluded.featured, best = excluded.best, active = excluded.active, sold_out = excluded.sold_out, updated_at = excluded.updated_at; if p_wholesale is null then delete from public.product_wholesale_prices where product_id = v.id; else insert into public.product_wholesale_prices(product_id, price) values (v.id, p_wholesale) on conflict (product_id) do update set price = excluded.price; end if; end; $function$;

create or replace function private.place_order(p_request_id uuid, p_customer jsonb, p_items jsonb)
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
  selected jsonb;
  option_label text;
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
        or length(coalesce(item->>'variant', '')) > 300
        or (item ? 'variant_id' and (jsonb_typeof(item->'variant_id') <> 'string' or (item->>'variant_id') !~ '^[0-9a-f-]{36}$')) then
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
    for requested in
      select value->>'product_id' id, value->>'variant_id' vid, sum((value->>'qty')::int) qty
      from jsonb_array_elements(p_items) group by 1,2 order by 1,2
    loop
      select * into strict product from public.products where id = requested.id;
      if product.variant_stock is not null then
        select value into selected from jsonb_array_elements(product.variant_stock) where value->>'id' = requested.vid;
        if not found then raise exception 'Atualize a vitrine e escolha a variação de % novamente.', product.name; end if;
        if (selected->>'qty')::int < requested.qty then
          raise exception 'Estoque insuficiente para % (%). Revise sua sacola.', product.name, selected->>'label';
        end if;
      elsif requested.vid is not null then
        raise exception 'As opções de % mudaram. Revise sua sacola.', product.name;
      end if;
    end loop;
    for item in select value from jsonb_array_elements(p_items) loop
      select * into strict product from public.products where id = item->>'product_id';
      if product.variant_stock is not null then
        select value->>'label' into strict option_label from jsonb_array_elements(product.variant_stock) where value->>'id' = item->>'variant_id';
      else
        option_label := coalesce(item->>'variant','');
      end if;
      unit_price := coalesce(product.promo_price, product.price);
      if unit_price is not null and (unit_price < 0 or unit_price::text in ('NaN','Infinity','-Infinity')) then
        raise exception 'Uma peça está com preço inválido. Consulte a loja.';
      end if;
      all_priced := all_priced and unit_price is not null;
      total_price := total_price + coalesce(unit_price,0) * (item->>'qty')::int;
      sanitized := sanitized || jsonb_build_object(
        'product_id', product.id, 'name', product.name, 'qty', (item->>'qty')::int,
        'variant', option_label, 'price', unit_price
      );
      if product.variant_stock is not null then
        sanitized := jsonb_set(sanitized, array[(jsonb_array_length(sanitized)-1)::text,'variant_id'], to_jsonb(item->>'variant_id'));
      end if;
    end loop;
    insert into public.orders(id,code,status,customer,items,total,request_fingerprint)
    values(p_request_id, '#' || upper(left(replace(p_request_id::text,'-',''),16)),
      'pendente', customer, sanitized, case when all_priced then total_price end, fingerprint)
    returning * into registration;
  end if;
  return jsonb_build_object('code',registration.code,'items',registration.items,'total',registration.total);
end;
$$;

create or replace function public.confirm_order(p_id uuid)
returns json language plpgsql security invoker set search_path = ''
as $$
declare
  order_row public.orders;
  product public.products;
  requested record;
  selected jsonb;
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
  for requested in
    select value->>'product_id' id, value->>'variant_id' vid, sum((value->>'qty')::int) qty
    from jsonb_array_elements(order_row.items) group by 1,2 order by 1,2
  loop
    select * into strict product from public.products where id = requested.id;
    if product.variant_stock is not null then
      select value into selected from jsonb_array_elements(product.variant_stock) where value->>'id' = requested.vid;
      if not found then return json_build_object('ok',false,'error','A variação de '||product.name||' precisa ser conferida antes de fechar.'); end if;
      if (selected->>'qty')::int < requested.qty then
        return json_build_object('ok',false,'error','Estoque insuficiente para: '||product.name||' ('||(selected->>'label')||')');
      end if;
    elsif requested.vid is not null then
      return json_build_object('ok',false,'error','A variação de '||product.name||' não está mais disponível.');
    end if;
  end loop;
  update public.products as p
     set stock = case when p.stock is null then null else p.stock - totals.qty::int end,
         variant_stock = case when p.variant_stock is null then null else (
           select jsonb_agg(jsonb_set(v.value, '{qty}', to_jsonb((v.value->>'qty')::int - coalesce(q.qty,0))) order by v.pos)
           from jsonb_array_elements(p.variant_stock) with ordinality v(value,pos)
           left join (
             select i.value->>'variant_id' vid, sum((i.value->>'qty')::int)::int qty
             from jsonb_array_elements(order_row.items) i(value)
             where i.value->>'product_id'=p.id group by 1
           ) q on q.vid=v.value->>'id'
         ) end,
         sales_count = p.sales_count + totals.qty::int,
         updated_at = now()
    from (select value->>'product_id' id, sum((value->>'qty')::int) qty
      from jsonb_array_elements(order_row.items) group by 1) totals
   where p.id = totals.id;
  update public.orders set status = 'confirmada', confirmed_at = now() where id = p_id;
  return json_build_object('ok',true,'already',false);
end;
$$;

create function public.save_product_with_variants(p_product jsonb, p_wholesale numeric, p_variants jsonb,
  p_expected_updated_at timestamptz, p_change_cost boolean default false, p_unit_cost numeric default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  old public.products;
  pid text := p_product->>'id';
  prior_options jsonb;
  next_options jsonb;
  new_total integer;
begin
  if not coalesce(public.is_admin(),false) then raise exception 'Acesso restrito ao painel' using errcode='42501'; end if;
  if not exists (select 1 from public.settings where key='variant_stock_editor' and value='1') then
    raise exception 'A edição das variações está pausada.';
  end if;
  new_total := private.variant_stock_total(p_variants);
  select * into old from public.products where id=pid for update;
  if found then
    if old.updated_at is distinct from p_expected_updated_at then
      raise exception 'O produto mudou. Reabra o cadastro antes de salvar para não sobrescrever o estoque.';
    end if;
    if old.variant_stock is not null then
      select jsonb_object_agg(value->>'id', value->>'label') into prior_options from jsonb_array_elements(old.variant_stock);
    end if;
    if p_variants is not null then
      select jsonb_object_agg(value->>'id', value->>'label') into next_options from jsonb_array_elements(p_variants);
    end if;
    -- Keep order-to-variant identity stable while orders for the item are pending.
    if prior_options is distinct from next_options and exists (
      select 1 from public.orders o where o.status='pendente' and o.items @> jsonb_build_array(jsonb_build_object('product_id',pid))
    ) then raise exception 'Há pedidos pendentes para este produto. Feche ou cancele esses pedidos antes de mudar as opções de estoque.'; end if;
  elsif p_expected_updated_at is not null then
    raise exception 'O produto não está mais cadastrado. Atualize o painel.';
  end if;
  if p_change_cost then perform public.save_product_with_cost(p_product,p_wholesale,p_unit_cost);
  else perform public.save_product_prices(p_product,p_wholesale); end if;
  update public.products set variant_stock=p_variants,
    stock=case when p_variants is null then (p_product->>'stock')::int else new_total end,
    updated_at=clock_timestamp() where id=pid;
end;
$$;
revoke all on function public.save_product_with_variants(jsonb,numeric,jsonb,timestamptz,boolean,numeric) from public,anon,authenticated,service_role;
grant execute on function public.save_product_with_variants(jsonb,numeric,jsonb,timestamptz,boolean,numeric) to authenticated;
notify pgrst, 'reload schema';
commit;
