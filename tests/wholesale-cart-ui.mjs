import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))), shots=process.env.SCREENSHOTS;
if(shots)await mkdir(shots,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'};
const local=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),filename=path.resolve(root,u.pathname==='/'?'index.html':u.pathname==='/produtos/'?'produtos/index.html':'.'+u.pathname);
 if(!filename.startsWith(root+path.sep))return res.writeHead(403).end();
 const content=await readFile(filename);res.writeHead(200,{'Content-Type':types[path.extname(filename)]||'application/octet-stream'}).end(content);
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}});
await new Promise(resolve=>local.listen(0,'127.0.0.1',resolve));
const localBase='http://127.0.0.1:'+local.address().port;
const base=process.env.STORE_BASE||localBase;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
const products=[
 {id:'demo-anel',category_id:'aneis',name:'Anel de Gota',price:39.9,wholesale_price:29.9,stock:16,img:'aneis-bandeja'},
 {id:'demo-brinco',category_id:'aneis',name:'Brinco Coração',price:34.9,wholesale_price:24.9,stock:12,img:'coracao'},
 {id:'demo-cristal',category_id:'riviera',name:'Riviera Cristal',price:64.9,wholesale_price:49.9,stock:12,img:'riviera-ouro-close'},
 {id:'demo-dourada',category_id:'riviera',name:'Riviera Dourada',price:74.9,wholesale_price:54.9,stock:16,img:'riviera-prata'}
].map(({wholesale_price,...p})=>({...p,opts:[],images:[],active:true,description:'Demonstração da loja. Sem pedidos reais.',updated_at:'2026-12-23T13:00:00Z'}));
const prices=[29.9,24.9,49.9,54.9];
const fake=String.raw`(function(){
 const s=window.demo;window.ILSB={url:'https://wholesale-demo.invalid',key:'demo'};
 function from(table){return {single:false,select(){return this},eq(){return this},order(){return this},limit(){return this},maybeSingle(){this.single=true;return this},then(resolve,reject){return Promise.resolve({data:this.single?(s.tables[table]?.[0]||null):s.tables[table]||[],error:null}).then(resolve,reject)}}}
 function quote(lines){const sizes={aneis:0,riviera:0};
  lines.forEach(line=>{const p=s.tables.products.find(it=>it.id===line.product_id);sizes[p.category_id]+=line.qty});
  const items=lines.map(line=>{const p=s.tables.products.find(it=>it.id===line.product_id),wholesale=s.tables.product_wholesale_prices.find(it=>it.product_id===line.product_id)?.price;
   const atacado=sizes[p.category_id]>=6&&wholesale!=null&&wholesale<=p.price;return {...line,name:p.name,price:atacado?wholesale:p.price,...(atacado?{price_mode:'atacado'}:{})};});
  const discounted=items.filter(line=>line.price_mode==='atacado'),qty=discounted.reduce((t,l)=>t+l.qty,0),whole=discounted.reduce((t,l)=>t+Math.round(l.qty*l.price*100),0);
  return {enabled:true,common_qty:sizes.aneis,riviera_qty:sizes.riviera,wholesale_qty:qty,wholesale_total:qty?whole/100:null,wholesale_average:qty?Math.round(whole/qty)/100:null,items,snapshot:items.map(l=>[l.price,l.price_mode||'varejo']),total:items.reduce((t,l)=>t+Math.round(l.qty*l.price*100),0)/100};
 }
 window.supabase={createClient(){return {auth:{getSession:async()=>({data:{session:{user:{email:'demo@example.invalid'}}}}),onAuthStateChange(){}},from,
 rpc(name,args){s.calls.push({name,args});
  if(name==='quote_wholesale_cart')return {abortSignal:async()=>{if(s.quoteError){s.quoteError=false;return {error:{code:'503'}}}return {data:quote(args.p_items)}}};
  if(name==='place_order_with_quote')return {abortSignal:async()=>{const q=quote(args.p_items);if(s.priceShift){s.priceShift=false;s.tables.product_wholesale_prices[0].price=28.9;return {error:{code:'P0001',message:'O valor da sacola mudou. Confira os novos preços antes de registrar.'}}}return {data:{...q,code:'#DEMO'}}}};
  if(name==='save_product_prices'){const p=s.tables.products.find(p=>p.id===args.p_product.id);Object.assign(p,args.p_product);s.tables.product_wholesale_prices.find(x=>x.product_id===p.id).price=args.p_wholesale;return Promise.resolve({data:p,error:null})}
  return Promise.resolve({data:name==='is_admin',error:null})
 }
 }}};
})();`;
const counts=(a,b,c,d)=>Object.fromEntries([a,b,c,d].map((q,i)=>[products[i].id,{id:products[i].id,q,v:''}]).filter(([,v])=>v.q));
try{
for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:width===390?844:960},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
 const fixture={tables:{categories:[{id:'aneis',name:'Anéis'},{id:'riviera',name:'Riviera'}],products,product_wholesale_prices:products.map((p,i)=>({product_id:p.id,price:prices[i]})),product_costs:[],banners:[],orders:[],settings:[{key:'variant_stock_editor',value:'1'},{key:'preview_mode',value:'0'},{key:'whatsapp',value:'5500000000000'},{key:'wholesale_cart_rule',value:'seis-por-grupo-v1'},{key:'wholesale_notice_rule',value:'seis-por-grupo-v1'}]},calls:[]};
 await context.addInitScript(data=>{window.demo=data},fixture);
 await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.pathname==='/supabase-config.js')return route.fulfill({body:fake,contentType:'application/javascript'});if(u.origin===base)return route.continue();return route.abort()});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const shot=async name=>{if(shots)await page.screenshot({path:`${shots}/${name}-${width}.png`,animations:'disabled'})};
 const bag=async quantities=>{await page.evaluate(items=>localStorage.setItem('il_cart',JSON.stringify(items)),quantities);await page.reload();await page.locator('#bagbtn').click()};
 const line=name=>page.locator('.ci').filter({hasText:name});
 const tags=()=>page.locator('#bl .wholesale-tag').count();
 const total=()=>page.locator('.cart-summary strong').innerText();
 const priced=async expected=>{await page.locator('.cart-summary strong').filter({hasText:expected}).waitFor();assert.equal(await total(),expected);assert.equal(await page.locator('#send').isEnabled(),true)};
 await page.goto(base+'/produtos/');
 await page.locator('.store-announcement').getByText('Atacado a partir de 6 peças',{exact:false}).waitFor();
 const h=await page.locator('.store-announcement').boundingBox();assert.equal(h.y,0);assert.equal(h.width,width);assert.ok(h.height<=55);
 await shot('faixa');
 await bag(counts(3,2,1,0));await priced('R$ 254,40');assert.equal(await tags(),0);assert.equal(await page.locator('#wholesaleAverage').isHidden(),true);
 await line('Brinco Coração').getByRole('button',{name:'Mais'}).click();await priced('R$ 229,30');
 assert.equal(await tags(),2);assert.equal(await page.locator('#wholesaleAverage strong').innerText(),'R$ 27,40');assert.equal(await line('Riviera Cristal').locator('.wholesale-tag').count(),0);
 await shot('comuns');
 await bag(counts(1,0,3,3));await priced('R$ 354,30');assert.equal(await tags(),2);assert.equal(await page.locator('#wholesaleAverage strong').innerText(),'R$ 52,40');await shot('rivieras');
 await bag(counts(3,3,3,3));await priced('R$ 478,80');assert.equal(await tags(),4);assert.equal(await page.locator('#wholesaleAverage strong').innerText(),'R$ 39,90');
 assert.doesNotMatch(await page.locator('#bag').innerText(),/garantia/i);
 await page.evaluate(()=>window.demo.quoteError=true);
 await line('Riviera Cristal').getByRole('button',{name:'Mais'}).click();
 const retry=page.getByRole('button',{name:'Recalcular preços'});await retry.waitFor();assert.equal(await page.locator('#send').isDisabled(),true);await retry.click();await priced('R$ 528,70');
 await page.locator('#cname').fill('Cliente de demonstração');await page.locator('#cret').selectOption('Retirada na loja');
 await page.evaluate(()=>window.demo.priceShift=true);await page.locator('#send').click();
 await page.getByText('O valor da sacola mudou.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('link',{name:'Continuar no WhatsApp'}).count(),0);await priced('R$ 525,70');
 await page.locator('#send').click();
 const link=page.getByRole('link',{name:'Continuar no WhatsApp'});await link.waitFor();
 const message=new URL(await link.getAttribute('href')).searchParams.get('text');assert.match(message,/525,70/);assert.match(message,/Atacado/);assert.doesNotMatch(message,/garantia/i);
 const args=await page.evaluate(()=>window.demo.calls.filter(c=>c.name==='place_order_with_quote').map(c=>c.args));
 assert.equal(args[0].p_request_id,args[1].p_request_id);assert.deepEqual(args[1].p_expected_prices,[[28.9,'atacado'],[24.9,'atacado'],[49.9,'atacado'],[54.9,'atacado']]);
 await page.goto(base+'/admin.html');await page.locator('[data-tab=produtos]').click();await page.locator('[data-edit-p=demo-anel]').first().click();
 await page.locator('#pp').fill('42,50');await page.locator('#pwh').fill('31,25');
 await page.locator('#pp').evaluate(el=>el.scrollIntoView({block:'center'}));await shot('painel');
 await page.locator('#psave').click();await page.waitForFunction(()=>window.demo.calls.some(c=>c.name==='save_product_prices'));
 const save=await page.evaluate(()=>window.demo.calls.find(c=>c.name==='save_product_prices').args);
 assert.equal(save.p_product.price,42.5);assert.equal(save.p_wholesale,31.25);assert.deepEqual(errors,[]);await context.close();
 }
 console.log('Chromium 390/1440: faixa, 5+1 sem desconto, comuns misturadas e Rivieras separadas, falha/atualização de orçamento, WhatsApp e edição dos dois preços. Todas as chamadas de pedido e edição simuladas.');
}finally{await browser.close();local.closeAllConnections();local.close()}
