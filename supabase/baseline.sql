-- Baseline do banco da loja após as duas primeiras migrações.
-- Aplicar apenas em um projeto Supabase vazio. Dados e contas não fazem parte deste arquivo.
begin;
set local search_path = public, extensions;

create table public.banners (
  id uuid default gen_random_uuid() not null,
  img text,
  tag text,
  title text,
  sub text,
  active boolean default true,
  sort integer default 0,
  created_at timestamp with time zone default now(),
  link text,
  link_label text,
  dark boolean default false not null
);
create table public.categories (
  id text not null,
  name text not null,
  sub text default ''::text,
  img text,
  sort integer default 0
);
create table public.orders (
  id uuid default gen_random_uuid() not null,
  code text not null,
  status text default 'pendente'::text not null,
  customer jsonb default '{}'::jsonb,
  items jsonb default '[]'::jsonb not null,
  total numeric(10,2),
  message text,
  created_at timestamp with time zone default now(),
  confirmed_at timestamp with time zone
);
create table public.product_wholesale_prices (
  product_id text not null,
  price numeric(12,2) not null
);
create table public.products (
  id text not null,
  category_id text,
  name text not null,
  description text default ''::text,
  price numeric(10,2),
  promo_price numeric(10,2),
  stock integer,
  badge text,
  availability text default 'Consulte disponibilidade'::text,
  img text,
  images jsonb default '[]'::jsonb,
  opts jsonb default '[]'::jsonb,
  featured integer,
  best boolean default false,
  active boolean default true,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  sold_out boolean default false not null,
  cor text,
  banho text
);
create table public.settings (
  key text not null,
  value text
);
alter table public.banners add constraint banners_pkey PRIMARY KEY (id);
alter table public.categories add constraint categories_pkey PRIMARY KEY (id);
alter table public.orders add constraint orders_code_key UNIQUE (code);
alter table public.orders add constraint orders_pkey PRIMARY KEY (id);
alter table public.product_wholesale_prices add constraint product_wholesale_prices_pkey PRIMARY KEY (product_id);
alter table public.product_wholesale_prices add constraint product_wholesale_prices_price_check CHECK (((price >= (0)::numeric) AND (price <> 'NaN'::numeric)));
alter table public.products add constraint products_pkey PRIMARY KEY (id);
alter table public.settings add constraint settings_pkey PRIMARY KEY (key);
alter table public.product_wholesale_prices add constraint product_wholesale_prices_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public.products add constraint products_category_id_fkey FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE;

create function public.is_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select false $$;

CREATE OR REPLACE FUNCTION public.confirm_order(p_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  o orders%rowtype;
  it jsonb;
  pid text;
  q int;
  cur int;
  missing text[];
begin
  if not public.is_admin() then
    return json_build_object('ok', false, 'error', 'Sem permissao');
  end if;
  select * into o from orders where id = p_id for update;
  if not found then
    return json_build_object('ok', false, 'error', 'Pedido nao encontrado');
  end if;
  if o.status = 'confirmada' then
    return json_build_object('ok', true, 'already', true);
  end if;
  if o.status <> 'pendente' then
    return json_build_object('ok', false, 'error', 'Este pedido nao esta mais pendente');
  end if;
  missing := '{}';
  for it in select * from jsonb_array_elements(o.items) loop
    pid := it ->> 'product_id';
    q := coalesce(nullif(it ->> 'qty', '')::int, 1);
    if pid is not null then
      select stock into cur from products where id = pid for update;
      if found and cur is not null and cur < q then
        missing := missing || coalesce(it ->> 'name', pid);
      end if;
    end if;
  end loop;
  if array_length(missing, 1) is not null then
    return json_build_object('ok', false, 'error', 'Estoque insuficiente para: ' || array_to_string(missing, ', '));
  end if;
  for it in select * from jsonb_array_elements(o.items) loop
    pid := it ->> 'product_id';
    q := coalesce(nullif(it ->> 'qty', '')::int, 1);
    if pid is not null then
      update products set stock = stock - q, updated_at = now() where id = pid and stock is not null;
    end if;
  end loop;
  update orders set status = 'confirmada', confirmed_at = now() where id = p_id;
  return json_build_object('ok', true, 'already', false);
end;
$function$;

CREATE OR REPLACE FUNCTION public.preview_active()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select value from public.settings where key = 'preview_mode'), '1') <> '0'
$function$;

CREATE OR REPLACE FUNCTION public.save_product_prices(p_product jsonb, p_wholesale numeric)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ declare v public.products; begin if not coalesce(public.is_admin(), false) then raise exception 'Acesso restrito ao painel' using errcode = '42501'; end if; v := jsonb_populate_record(null::public.products, p_product); if v.featured is not null then update public.products set featured = null where featured = v.featured and id <> v.id; end if; insert into public.products (id, category_id, name, description, price, promo_price, stock, badge, availability, img, images, opts, cor, banho, featured, best, active, sold_out, updated_at) values (v.id, v.category_id, v.name, v.description, v.price, v.promo_price, v.stock, v.badge, v.availability, v.img, v.images, v.opts, v.cor, v.banho, v.featured, v.best, v.active, v.sold_out, v.updated_at) on conflict (id) do update set category_id = excluded.category_id, name = excluded.name, description = excluded.description, price = excluded.price, promo_price = excluded.promo_price, stock = excluded.stock, badge = excluded.badge, availability = excluded.availability, img = excluded.img, images = excluded.images, opts = excluded.opts, cor = excluded.cor, banho = excluded.banho, featured = excluded.featured, best = excluded.best, active = excluded.active, sold_out = excluded.sold_out, updated_at = excluded.updated_at; if p_wholesale is null then delete from public.product_wholesale_prices where product_id = v.id; else insert into public.product_wholesale_prices(product_id, price) values (v.id, p_wholesale) on conflict (product_id) do update set price = excluded.price; end if; end; $function$;
alter table public.product_wholesale_prices enable row level security;
alter table public.categories enable row level security;
alter table public.settings enable row level security;
alter table public.orders enable row level security;
alter table public.products enable row level security;
alter table public.banners enable row level security;

grant REFERENCES, SELECT, TRIGGER, TRUNCATE on table public.banners to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.banners to authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on table public.banners to service_role;
grant REFERENCES, SELECT, TRIGGER, TRUNCATE on table public.categories to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.categories to authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on table public.categories to service_role;
grant INSERT, REFERENCES, TRIGGER, TRUNCATE on table public.orders to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.orders to authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on table public.orders to service_role;
grant DELETE, INSERT, SELECT, UPDATE on table public.product_wholesale_prices to authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on table public.product_wholesale_prices to service_role;
grant REFERENCES, SELECT, TRIGGER, TRUNCATE on table public.products to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.products to authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on table public.products to service_role;
grant REFERENCES, SELECT, TRIGGER, TRUNCATE on table public.settings to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.settings to authenticated;
grant REFERENCES, TRIGGER, TRUNCATE on table public.settings to service_role;
revoke all on public.product_wholesale_prices from public, anon;
revoke all on function public.confirm_order(uuid), public.save_product_prices(jsonb,numeric) from public, anon;
grant execute on function public.confirm_order(uuid), public.save_product_prices(jsonb,numeric) to authenticated;

insert into storage.buckets (id, name, public) values ('produtos', 'produtos', true);
create policy "ban admin all" on public.banners as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "ban anon read" on public.banners as PERMISSIVE for SELECT to anon using ((active = true));
create policy "cat admin all" on public.categories as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "cat anon read" on public.categories as PERMISSIVE for SELECT to anon using (true);
create policy "ord admin delete" on public.orders as PERMISSIVE for DELETE to authenticated using (is_admin());
create policy "ord admin read" on public.orders as PERMISSIVE for SELECT to authenticated using (is_admin());
create policy "ord admin update" on public.orders as PERMISSIVE for UPDATE to authenticated using (is_admin()) with check (is_admin());
create policy "ord insert" on public.orders as PERMISSIVE for INSERT to anon, authenticated with check (((status = 'pendente'::text) AND (is_admin() OR (( SELECT settings.value
   FROM settings
  WHERE (settings.key = 'preview_mode'::text)) = '0'::text))));
create policy product_wholesale_admin on public.product_wholesale_prices as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "prod admin all" on public.products as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "prod anon read" on public.products as PERMISSIVE for SELECT to anon using ((active = true));
create policy "set admin all" on public.settings as PERMISSIVE for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "set anon read" on public.settings as PERMISSIVE for SELECT to anon using (((key <> 'whatsapp'::text) OR (NOT preview_active())));
create policy "produtos admin delete" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'produtos'::text) AND is_admin()));
create policy "produtos admin insert" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'produtos'::text) AND is_admin()));
create policy "produtos admin update" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'produtos'::text) AND is_admin())) with check (((bucket_id = 'produtos'::text) AND is_admin()));
create policy "produtos public read" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'produtos'::text));
commit;
