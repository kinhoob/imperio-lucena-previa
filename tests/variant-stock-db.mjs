import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const db=new PGlite();
async function sql(file){return db.exec(await readFile(new URL('../supabase/'+file,import.meta.url),'utf8'))}
async function value(q,params=[]){return (await db.query(q,params)).rows[0]?.value}
const A='00000000-0000-0000-0000-00000000000a',B='00000000-0000-0000-0000-00000000000b';
const variants=[{id:A,label:'Letra A',qty:2,photos:['aneis-par','aneis-bandeja']},{id:B,label:'Letra B',qty:1,photos:['riviera-prata']}];
const row={id:'ring',category_id:'aneis',name:'Anel inicial',price:20,stock:14,sold_out:false,active:true,opts:[],updated_at:'2026-12-22T15:30:00Z'};
const uid=n=>`${String(n).padStart(8,'0')}-0000-0000-0000-100000000000`;
const line=(product_id,qty,vid)=>({product_id,qty,variant:'Texto de escolha legada',...(vid?{variant_id:vid}:{})});
const order=(i,items)=>value('SELECT public.place_order($1,$2,$3) AS value',[uid(i),JSON.stringify({name:'Fixture',recebimento:'Retirada na loja'}),JSON.stringify(items)]);
const close=i=>value('SELECT public.confirm_order($1) AS value',[uid(i)]);
const version=(pid='ring')=>value('SELECT updated_at::text AS value FROM public.products WHERE id=$1',[pid]);
const save=(variants,next=row,seen=null,change=false,cost=null)=>value('SELECT public.save_product_with_variants($1,4.90,$2,$3,$4,$5) AS value',[JSON.stringify(next),variants===null?null:JSON.stringify(variants),seen,change,cost]);
const stock=id=>value("SELECT jsonb_build_object('sum',stock,'variants',variant_stock,'sales',sales_count) AS value FROM public.products WHERE id=$1",[id]);
try{
 await db.exec(`create role anon; create role authenticated; create role service_role; create schema storage; create schema extensions; create table storage.buckets(id text,name text,public boolean); create table storage.objects(bucket_id text);`);
 await sql('baseline.sql');await sql('migrations/20261216120000_validated_orders.sql');await sql('migrations/20261216120100_remove_direct_order_insert.sql');await sql('migrations/20261216045300_sales_count.sql');await sql('migrations/20261222041800_private_inventory_costs.sql');
 await db.exec(`create or replace function public.is_admin() returns boolean language sql stable as $$ select current_setting('fixture.admin',true)='yes' $$;
 insert into public.categories(id,name) values('aneis','Anéis');
 insert into public.products(id,category_id,name,stock,price) values('ring','aneis','Anel inicial',5,20),('classic','aneis','Anel clássico',4,30),('unknown','aneis','Sem saldo cadastrado',null,15);
 insert into public.settings(key,value) values('preview_mode','0');`);
 await db.exec('set role anon');await order(1,[line('ring',1)]);await order(2,[line('classic',2)]);await order(3,[line('unknown',1)]);await db.exec('reset role');
 await sql('migrations/20261222153000_variant_stock.sql');
 assert.deepEqual(await stock('ring'),{sum:5,variants:null,sales:0});
 await db.exec('set role authenticated; set fixture.admin=\'no\'');
 await assert.rejects(save(variants,row,null),/Acesso restrito/);
 assert.equal((await close(1)).ok,false);
 await db.exec('reset role; set role anon');
 await assert.rejects(db.query('select unit_cost from public.product_costs'),/permission denied/i);
 await assert.rejects(save(variants),/permission denied/i);
 await db.exec("reset role; set role authenticated; set fixture.admin='yes'");
 await assert.rejects(save(variants,row,await version()),/edição das variações está pausada/);
 await db.exec("INSERT INTO public.settings(key,value) VALUES ('variant_stock_editor','1')");
 await assert.rejects(save(variants,row,await version()),/pedidos pendentes/);
 assert.deepEqual(await stock('ring'),{sum:5,variants:null,sales:0});
 assert.deepEqual(await close(2),{ok:true,already:false});assert.deepEqual(await stock('classic'),{sum:2,variants:null,sales:2});
 assert.deepEqual(await close(3),{ok:true,already:false});assert.equal((await stock('unknown')).sum,null);
 // Store owner can cancel rather than pretend an old order was sold.
 await db.query("UPDATE public.orders SET status='cancelada' WHERE id=$1",[uid(1)]);
 const denied=[variants.map(v=>({...v,qty:-1})),variants.map(v=>({...v,label:'duplicado'})),variants.map(v=>({...v,photos:['https://example.invalid/image.jpg']}))];
 for(const invalid of denied)await assert.rejects(save(invalid,row,await version()),/variaç|foto/i);
 const firstVersion=await version();await save(variants,row,firstVersion,true,7.25);
 assert.deepEqual(await stock('ring'),{sum:3,variants,sales:0});
 await assert.rejects(save(variants,row,firstVersion),/O produto mudou/);
 assert.equal(Number(await value("SELECT unit_cost AS value FROM public.product_costs WHERE product_id='ring'")),7.25);
 // Cached admin save may update details but must not overwrite quantity totals.
 await db.query('SELECT public.save_product_prices($1,4.90)',[JSON.stringify({...row,stock:900})]);assert.equal((await stock('ring')).sum,3);
 await assert.rejects(db.query("UPDATE public.products SET stock=900 WHERE id='ring'"),/variant_stock_consistent/);
 const valuation=await value('SELECT public.inventory_valuation_rows() AS value');assert.equal(valuation.find(r=>r.name==='Anel inicial').stock,3);
 await db.exec('reset role; set role anon');
 await assert.rejects(order(4,[line('ring',1)]),/escolha a variação/i);
 await assert.rejects(order(5,[line('ring',1,A),line('ring',2,A)]),/Estoque insuficiente/);
 await assert.rejects(order(6,[line('ring',1,'00000000-0000-0000-0000-00000000000c')]),/escolha a variação/i);
 const placed=await order(7,[line('ring',1,A),line('ring',1,B)]);assert.equal(Number(placed.total),40);
 assert.deepEqual(placed.items.map(x=>[x.variant,x.variant_id]),[['Letra A',A],['Letra B',B]]);
 assert.deepEqual(await order(7,[line('ring',1,A),line('ring',1,B)]),placed);
 await order(8,[line('ring',1,B)]);assert.equal((await stock('ring')).sum,3);
 await db.exec("reset role; set role authenticated; set fixture.admin='yes'");
 await assert.rejects(save(variants.map(v=>({...v,label:v.label+' (renomeada)'})),row,await version()),/pendentes/);
 // Quantities and photos may be edited without changing the identity of any pending order.
 const photosUpdated=variants.map(v=>({...v,photos:v.photos.slice().reverse()}));await save(photosUpdated,row,await version());
 await db.exec("UPDATE public.settings SET value='0' WHERE key='variant_stock_editor'");
 await assert.rejects(save(photosUpdated,row,await version()),/edição das variações está pausada/);
 assert.deepEqual(await close(7),{ok:true,already:false});assert.deepEqual(await close(7),{ok:true,already:true});
 assert.equal((await close(8)).ok,false);
 const after=await stock('ring');assert.equal(after.sum,1);assert.equal(after.sales,2);assert.deepEqual(after.variants.map(v=>v.qty),[1,0]);
 assert.equal((await value('SELECT public.inventory_valuation_rows() AS value')).find(r=>r.name==='Anel inicial').unit_cost,'7.25');
 await db.exec('reset role; set role anon');await assert.rejects(order(9,[line('ring',1,B)]),/Estoque insuficiente/);
 console.log('PostgreSQL isolado: migração sem redistribuição, controles de acesso, painel antigo, fotos, estoque por opção, pedidos antigos, idempotência, conflito de estoque, relatório e custo preservado.');
}finally{await db.close()}
