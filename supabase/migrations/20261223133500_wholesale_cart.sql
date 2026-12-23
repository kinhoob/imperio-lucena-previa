begin;
set local lock_timeout = '5s';

-- This migration does not change prices or switch on the new rule.
create function private.wholesale_rule_on() returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.settings where key = 'wholesale_cart_rule' and value = 'seis-por-grupo-v1')
$$;

create function private.price_bag(p_items jsonb, p_lock boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare
  item jsonb;
  product public.products;
  requested record;
  selected jsonb;
  outcome jsonb;
  enabled boolean := private.wholesale_rule_on();
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Confira os dados da sacola.'; end if;
  if jsonb_array_length(p_items) not between 1 and 40 or length(p_items::text) > 40000 then
    raise exception 'Confira a quantidade de itens da sacola.';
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
    for requested in
      select value->>'product_id' id, sum((value->>'qty')::int) qty
      from jsonb_array_elements(p_items) group by 1 order by 1
    loop
      if p_lock then
        select * into product from public.products where id = requested.id for share;
      else
        select * into product from public.products where id = requested.id;
      end if;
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

  with bag as (
    select line, pos, p.id, p.name, coalesce(p.category_id='riviera', false) as riviera,
      (line->>'qty')::int as qty, coalesce(p.promo_price, p.price) as retail, w.price as wholesale,
      case when p.variant_stock is not null then
        (select v.value->>'label' from jsonb_array_elements(p.variant_stock) v where v.value->>'id'=line->>'variant_id')
        else coalesce(line->>'variant','') end as variant
    from jsonb_array_elements(p_items) with ordinality i(line,pos)
    join public.products p on p.id=line->>'product_id'
    left join public.product_wholesale_prices w on enabled and w.product_id=p.id
  ), grouped as (
    select *, sum(qty) over (partition by riviera) as group_qty from bag
  ), priced as (
    select *, (enabled and group_qty >= 6 and wholesale is not null and (retail is null or wholesale <= retail)) as use_wholesale
    from grouped
  ), resolved as (
    select *, case when use_wholesale then wholesale else retail end as amount,
      jsonb_build_object('product_id', id,'name',name,'qty',qty,'variant',variant) ||
        case when line ? 'variant_id' then jsonb_build_object('variant_id',line->>'variant_id') else '{}'::jsonb end as base
    from priced
  )
  select jsonb_build_object(
    'enabled',enabled,
    'common_qty',coalesce(sum(qty) filter (where not riviera),0),
    'riviera_qty',coalesce(sum(qty) filter (where riviera),0),
    'has_wholesale',bool_or(use_wholesale),
    'wholesale_qty',coalesce(sum(qty) filter (where use_wholesale),0),
    'wholesale_total',sum(amount*qty) filter (where use_wholesale),
    'wholesale_average',round(sum(amount*qty) filter (where use_wholesale) /
      nullif(sum(qty) filter (where use_wholesale),0),2),
    'valid',bool_and(amount is null or (amount >= 0 and amount::text not in ('NaN','Infinity','-Infinity'))),
    'total',case when count(amount)=count(*) then sum(amount*qty) else null end,
    'snapshot',jsonb_agg(jsonb_build_array(amount,case when use_wholesale then 'atacado' else 'varejo' end) order by pos),
    'items',jsonb_agg(base || jsonb_build_object('price',amount) ||
      case when use_wholesale then jsonb_build_object('price_mode','atacado') else '{}'::jsonb end order by pos)
  ) into outcome from resolved;
  if jsonb_array_length(coalesce(outcome->'items','[]'::jsonb)) is distinct from jsonb_array_length(p_items) or
     not coalesce((outcome->>'valid')::boolean,false) then
    raise exception 'Uma peça está indisponível ou com preço inválido. Revise a sacola.';
  end if;
  return outcome - 'valid';
end;
$$;

create function public.quote_wholesale_cart(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.wholesale_rule_on() or (private.preview_active() and not coalesce(public.is_admin(),false)) then
    raise exception 'Atualize a página para consultar o preço da sacola.';
  end if;
  return private.price_bag(p_items, false) - 'has_wholesale';
end;
$$;

create function private.register_priced_cart(p_request_id uuid, p_customer jsonb, p_items jsonb, p_expected_prices jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  registration public.orders;
  customer jsonb;
  fingerprint text;
  quote jsonb;
begin
  if private.preview_active() and not coalesce(public.is_admin(), false) then
    raise exception 'O envio de pedidos está indisponível.';
  end if;
  if p_request_id is null or jsonb_typeof(p_customer) is distinct from 'object'
      or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Confira os dados da sacola.';
  end if;
  if jsonb_array_length(p_items) not between 1 and 40 or length(p_customer::text) > 2400 or length(p_items::text) > 40000 then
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
  fingerprint := md5(jsonb_build_array(customer,p_items)::text);
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  select * into registration from public.orders where id = p_request_id;
  if found then
    if registration.request_fingerprint is distinct from fingerprint then
      raise exception 'A sacola mudou. Atualize os dados e tente novamente.';
    end if;
  else
    quote := private.price_bag(p_items, true);
    if p_expected_prices is null and (quote->>'has_wholesale')::boolean then
      raise exception 'Atualize a página para conferir os preços e condições da sacola antes de registrar.';
    elsif p_expected_prices is not null and (
      not (quote->>'enabled')::boolean or p_expected_prices is distinct from quote->'snapshot'
    ) then
      raise exception 'O valor da sacola mudou. Confira os novos preços antes de registrar.';
    end if;
    insert into public.orders(id,code,status,customer,items,total,request_fingerprint)
    values(p_request_id, '#' || upper(left(replace(p_request_id::text,'-',''),16)),
      'pendente', customer, quote->'items', (quote->>'total')::numeric, fingerprint)
    returning * into registration;
  end if;
  return jsonb_build_object('code',registration.code,'items',registration.items,'total',registration.total);
end;
$$;

create or replace function private.place_order(p_request_id uuid, p_customer jsonb, p_items jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select private.register_priced_cart(p_request_id,p_customer,p_items,null::jsonb)
$$;

create function public.place_order_with_quote(p_request_id uuid, p_customer jsonb, p_items jsonb, p_expected_prices jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_expected_prices) is distinct from 'array' or length(p_expected_prices::text) > 5000 then
    raise exception 'Revise os preços da sacola antes de registrar.';
  end if;
  return private.register_priced_cart(p_request_id,p_customer,p_items,p_expected_prices);
end;
$$;

revoke all on function private.wholesale_rule_on(), private.price_bag(jsonb,boolean),
  private.register_priced_cart(uuid,jsonb,jsonb,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.quote_wholesale_cart(jsonb),
  public.place_order_with_quote(uuid,jsonb,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.quote_wholesale_cart(jsonb),
  public.place_order_with_quote(uuid,jsonb,jsonb,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
