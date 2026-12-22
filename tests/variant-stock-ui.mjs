import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url))), screenshots=process.env.SCREENSHOTS;
if(screenshots)await mkdir(screenshots,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'};
const routes={'/':'index.html','/produtos/':'produtos/index.html','/categorias/aneis/':'_layouts/category.html'};
const server=createServer(async(req,res)=>{
 try{const url=new URL(req.url,'http://localhost'),filename=path.resolve(root,routes[url.pathname]||'.'+url.pathname);if(!filename.startsWith(root+path.sep))return res.writeHead(403).end();
  res.writeHead(200,{'Content-Type':types[path.extname(filename)]||'application/octet-stream'}).end(await readFile(filename));
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
const a='10000000-0000-0000-0000-00000000000a',b='10000000-0000-0000-0000-00000000000b',m='10000000-0000-0000-0000-00000000000c';
const colors=[{id:a,label:'Letra A / Dourado',qty:2,photos:['aneis-par','aneis-bandeja']},{id:b,label:'Letra B / Prata',qty:0,photos:['aneis-bandeja']},{id:m,label:'Letra M / Dourado',qty:1,photos:[]}];
const catalog=[{id:'ring',category_id:'aneis',name:'Anel de inicial',description:'Dados de demonstração',price:24.9,stock:3,active:true,img:'aneis-bandeja',featured:1,opts:[{k:'lt',t:'letters',l:'Letra',req:1}],variant_stock:colors,updated_at:'2026-12-22T15:30:00Z'},{id:'old',category_id:'aneis',name:'Anel clássico',price:14,stock:5,img:'coracao',active:true,opts:[{k:'lt',t:'letters',l:'Letra',req:1}],updated_at:'2026-12-22T15:30:00Z'}];
const fakeSetup=String.raw`
(function(){const states=window.demo;
 window.ILSB={url:'https://demovariants.supabase.co',key:'demo'};
 function q(t){const chain={single:false,select(){return this},eq(){return this},order(){return this},limit(){return this},maybeSingle(){this.single=true;return this},then(resolve,reject){return Promise.resolve({data:this.single?(states.tables[t]?.[0]||null):states.tables[t]||[],error:null}).then(resolve,reject)}};return chain;}
 window.supabase={createClient(){return {auth:{getSession:async()=>({data:{session:{user:{email:'demo@example.invalid'}}}}),onAuthStateChange(){}},from:q,
 rpc(name,args){states.calls.push({name,args});if(name==='save_product_with_variants'){const p=states.tables.products.find(p=>p.id===args.p_product.id);Object.assign(p,args.p_product,{variant_stock:args.p_variants,stock:args.p_variants.reduce((s,v)=>s+v.qty,0)});return Promise.resolve({data:null,error:null})}
 if(name==='place_order'){const items=args.p_items.map(line=>{const p=states.tables.products.find(p=>p.id===line.product_id);return {...line,name:p.name,price:p.price,variant:p.variant_stock?.find(v=>v.id===line.variant_id)?.label??line.variant}});return {abortSignal:async()=>({data:{code:'#DEMO',items,total:items.reduce((s,it)=>s+it.price*it.qty,0)},error:null})}}
 return Promise.resolve({data:null,error:null})},storage:{from(){return {upload:async(photo)=>{states.upload.push(photo);return {error:null}},getPublicUrl:(photo)=>({data:{publicUrl:'https://demovariants.supabase.co/storage/v1/object/public/produtos/'+photo}})}}}
 }}};
})();`;
try{
for(const width of [320,390,900,1440]){
 const context=await browser.newContext({viewport:{width,height:width<600?844:1000},isMobile:width<600,hasTouch:width<600,reducedMotion:width===1440?'no-preference':'reduce'});
 const init={tables:{categories:[{id:'aneis',name:'Anéis'}],products:catalog,banners:[],orders:[],product_costs:[{unit_cost:'7.25'}],settings:[{key:'variant_stock_editor',value:'1'},{key:'preview_mode',value:'0'},{key:'whatsapp',value:'5500000000000'}]},calls:[],upload:[]};
 await context.addInitScript(value=>{window.demo=value},init);
 const resized=await readFile(path.join(root,'assets/aneis-par.jpg'));
 await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.pathname==='/supabase-config.js')return route.fulfill({body:fakeSetup,contentType:'application/javascript'});if(u.origin===base)return route.continue();if(u.origin==='https://demovariants.supabase.co')return route.fulfill({body:resized,contentType:'image/jpeg'});return route.abort()});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const shot=async name=>{if(screenshots&&(width===390||width===1440)){await page.locator('#toast.on').waitFor({state:'hidden'});await page.screenshot({path:`${screenshots}/${name}-${width}.png`,animations:'disabled'})}};
 await page.goto(base+'/produtos/');const card=page.locator('[data-open="ring"]').first();await card.click();
 const picker=page.getByRole('combobox',{name:'Escolha a variação'});
 assert.equal(await picker.getAttribute('aria-describedby'),'pdVariantNote');
 assert.equal(await picker.evaluate(el=>el.tagName),'SELECT');
 assert.match(await page.locator('#pdImg').getAttribute('src'),/aneis-bandeja/);
 if(width===1440){
  await page.keyboard.press('Tab');await picker.evaluate(el=>{if(document.activeElement!==el)throw Error('Tab não focou o seletor nativo')});
  assert.equal(await picker.evaluate(el=>el.matches(':focus-visible')),true);
  await page.keyboard.press('ArrowDown');assert.equal(await picker.inputValue(),a);
  await page.getByRole('status').filter({hasText:'Opção disponível.'}).waitFor();
  assert.ok(await page.locator('#pdImg').evaluate(el=>el.getAnimations().some(animation=>animation.effect?.getKeyframes().some(frame=>frame.opacity==='0.73'))));
  await page.keyboard.press('ArrowDown');assert.equal(await picker.inputValue(),b);
  assert.equal(await page.locator('#pdAdd').isDisabled(),true);
  await page.keyboard.press('Escape');assert.equal(await page.locator('#pdetail').evaluate(el=>el.classList.contains('on')),false);
  assert.equal(await card.evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Enter');await picker.waitFor();
 }
 await page.locator('#pdAdd').click();assert.ok(await page.locator('#pdVariant').evaluate(el=>document.activeElement===el));
 await page.locator('#pdVariant').selectOption(a);assert.match(await page.locator('#pdImg').getAttribute('src'),/aneis-par/);
 if(width!==1440)assert.equal(await page.locator('#pdImg').evaluate(el=>el.getAnimations().length),0);
 assert.equal(await page.locator('.pd-picker').getAttribute('data-state'),'available');
 await page.locator('#pdGallery button').nth(1).click();assert.match(await page.locator('#pdImg').getAttribute('src'),/aneis-bandeja/);
 await page.locator('#pdGallery button').nth(0).click();
 await page.locator('#pdImg').click({position:{x:50,y:50}});
 assert.equal(await page.locator('#pdImg').evaluate(el=>el.classList.contains('zoomed')),true);
 await page.locator('#pdGallery button').nth(0).click();
 assert.equal(await page.locator('#pdImg').evaluate(el=>el.classList.contains('zoomed')),false);
 await page.locator('#pdVariant').evaluate(el=>el.scrollIntoView({block:'end'}));await shot('vitrine-a');
 await page.locator('#pdVariant').selectOption(b);assert.match(await page.locator('#pdImg').getAttribute('src'),/aneis-bandeja/);
 assert.equal(await page.locator('#pdAdd').isDisabled(),true);assert.equal(await page.locator('.pd-picker').getAttribute('data-state'),'sold-out');await shot('vitrine-b');
 await page.locator('#pdVariant').selectOption(m);assert.match(await page.locator('#pdImg').getAttribute('src'),/aneis-bandeja/);
 await page.locator('#pdAdd').click();
 await page.locator('[data-open="ring"]').first().click();await page.locator('#pdVariant').selectOption(a);await page.locator('#pdAdd').click();
 await page.locator('#bagbtn').click();await page.locator('#bl').getByText('Letra M / Dourado').waitFor();
 const aLine=page.locator('.ci').filter({hasText:'Letra A / Dourado'});
 await aLine.getByRole('button',{name:'Mais'}).click();await aLine.getByRole('button',{name:'Mais'}).click();
 assert.match(await aLine.locator('.q span').textContent(),/^2$/);
 const mLine=page.locator('.ci').filter({hasText:'Letra M / Dourado'});await mLine.getByRole('button',{name:'Mais'}).click();assert.equal(await mLine.locator('.q span').textContent(),'1');await shot('sacola');
 await page.locator('#cname').fill('Cliente fictício');await page.locator('#cret').selectOption('Retirada na loja');await page.locator('#send').click();
 const link=page.getByRole('link',{name:'Continuar no WhatsApp'});await link.waitFor();
 const order=await page.evaluate(()=>window.demo.calls.find(x=>x.name==='place_order'));
 assert.deepEqual(order.args.p_items.map(p=>[p.variant_id,p.qty]).sort(),[[a,2],[m,1]]);
 assert.match(new URL(await link.getAttribute('href')).searchParams.get('text'),/Letra A \/ Dourado/);
 await page.locator('#bagx').click();await page.locator('[data-open="old"]').first().click();
 assert.equal(await page.locator('#pdVariant').count(),0);assert.equal(await page.locator('[data-opt=lt] option').count(),27);
 await page.goto(base+'/admin.html');await page.locator('[data-tab=produtos]').click();await page.locator('[data-edit-p=ring]').first().click();
 assert.equal(await page.locator('#pst').getAttribute('readonly'),'');assert.equal(await page.locator('#pst').inputValue(),'3');
 await page.locator('#vqty0').fill('4');await page.locator('#vqty1').fill('1');assert.equal(await page.locator('#pst').inputValue(),'6');
 await page.locator('#pvar-title').evaluate(el=>el.scrollIntoView({block:'start'}));await shot('painel');
 if(width===390){
  await page.locator('[data-vi="1"] [data-vfile]').setInputFiles({name:'demo.jpg',mimeType:'image/jpeg',buffer:resized});
  await page.waitForFunction(()=>window.demo.upload.length===1&&document.querySelectorAll('[data-vi="1"] .vstock-photo').length===2);
 }
 await page.locator('#psave').click();await page.waitForFunction(()=>window.demo.calls.some(x=>x.name==='save_product_with_variants'));
 const saved=await page.evaluate(()=>window.demo.calls.find(x=>x.name==='save_product_with_variants').args);
 assert.deepEqual(saved.p_variants.map(v=>v.qty),[4,1,1]);assert.match(saved.p_expected_updated_at,/2026-/);assert.equal(saved.p_change_cost,false);
 if(width===390)assert.match(saved.p_variants[1].photos[1],/storage\/v1\/object\/public\/produtos\/fotos\//);
 await page.locator('[data-edit-p=old]').first().click();await page.locator('#pUseVariants').check();
 assert.equal(await page.locator('#vqty0').inputValue(),'');assert.equal(await page.locator('#pst').inputValue(),'');
 await page.locator('#vlabel0').fill('Letra A');await page.locator('#psave').click();
 assert.equal(await page.evaluate(()=>window.demo.calls.filter(x=>x.name==='save_product_with_variants').length),1,'blank quantity blocked, not converted to zero');
 assert.deepEqual(errors,[]);await context.close();
}
console.log('Chromium 320/390/900/1440: seleção, fotos, miniaturas, fallback, variação esgotada, limite por variação, identificador e WhatsApp, cadastro, upload, saldo e produto legado. Sem acesso a dados reais.');
}finally{await browser.close();server.closeAllConnections();server.close()}
