import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sdk = path.join(path.dirname(require.resolve('@supabase/supabase-js/package.json')), 'dist/umd/supabase.js');
const root = fileURLToPath(new URL('../', import.meta.url));
const screenshots = process.env.SCREENSHOTS;
if (screenshots) await mkdir(screenshots, { recursive: true });
const routes = { '/':'index.html', '/produtos/':'produtos/index.html', '/categorias/riviera/':'_layouts/category.html' };
const types = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp' };
const server = createServer(async (req,res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  const filename = path.resolve(root, routes[pathname] ?? `.${pathname}`);
  if (!filename.startsWith(root)) return res.writeHead(403).end();
  try {
    const source = await readFile(filename, path.extname(filename) === '.html' ? 'utf8' : undefined);
    return res.writeHead(200, {'Content-Type':types[path.extname(filename)]??'text/plain'}).end(source);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const item = {id:'fixture',category_id:'riviera',name:'Peça de demonstração',description:'Apenas para testes',price:32,promo_price:28,stock:5,opts:[]};
const unknown = {...item,id:'unpriced',name:'Peça sem preço',price:null,promo_price:null};
const config = 'window.ILSB={url:"https://frete-demo.invalid",key:"fake-browser-key"}';
const errors = [], estimates = [], orders = [];
let enabled = true;
let responseCase = 'success';
const context = await browser.newContext({ viewport:{width:process.env.DESKTOP ? 1440 : 390,height:process.env.DESKTOP ? 1080 : 844},deviceScaleFactor:1,isMobile:!process.env.DESKTOP,hasTouch:!process.env.DESKTOP,reducedMotion:'reduce' });
await context.addInitScript((name) => localStorage.setItem('il_cart',JSON.stringify({fixture:{id:name,q:1,v:''}})), item.id);
await context.route('**/*', async route => {
  const req = route.request();
  const { origin, pathname } = new URL(req.url());
  if (pathname === '/supabase-config.js') return route.fulfill({ body:config,contentType:'application/javascript' });
  if (origin === url) return route.continue();
  if (pathname.includes('/dist/umd/supabase.min.js')) return route.fulfill({ path:sdk,contentType:'application/javascript' });
  if (origin !== 'https://frete-demo.invalid') return route.abort();
  const headers = {'Access-Control-Allow-Origin':url,'Access-Control-Allow-Methods':'POST,GET,OPTIONS','Access-Control-Allow-Headers':'*'};
  if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers});
  const json = (body,status=200) => route.fulfill({json: body,status,headers});
  switch (pathname) {
    case '/rest/v1/categories': return json([{id:'riviera',name:'Riviera'}]);
    case '/rest/v1/products': return json([item,unknown]);
    case '/rest/v1/banners': return json([]);
    case '/rest/v1/settings': return json([{key:'preview_mode',value:'0'},{key:'whatsapp',value:'5500000000000'},{key:'freight_estimate_enabled',value:enabled?'1':'0'}]);
    case '/rest/v1/rpc/place_order': {
      const body=req.postDataJSON(); orders.push(body);
      const items=body.p_items.map(({product_id,qty,variant}) => {
        const product=[item,unknown].find(p=>p.id===product_id);
        return {name:product.name,qty,variant,price:product.promo_price??product.price};
      });
      const total=items.every(i=>i.price!==null)?items.reduce((sum,i)=>sum+i.price*i.qty,0):null;
      return json({code:'DEMO',items,total});
    }
    case '/functions/v1/freight-estimate': {
      const dest=req.postDataJSON(); estimates.push(dest);
      if (dest.number === '91') await new Promise(r => setTimeout(r,1650));
      if (responseCase === 'fail') return json({status:'unavailable'},503);
      if (responseCase === 'no_match') return json({status:'no_match'});
      const m = dest.number === '91' ? 13500 : 7400;
      try { return await json({status:'estimated',distance_m:m,estimate_cents:m/10}); } catch { return; }
    }
    default: assert.fail(pathname);
  }
});
try {
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  const open = async (route = '/') => { await page.goto(url+route); await page.waitForFunction(() => window.IL?.SET); await page.locator('#bagbtn').click(); };
  const delivery = async () => { await page.locator('#cret').selectOption('Entrega'); await page.locator('#cname').fill('Cliente de demonstração'); };
  const enter = async (number='174') => {
    await page.locator('#crua').fill('Rua de Demonstração');await page.locator('#cnumero').fill(number);
    await page.locator('#cbairro').fill('Bairro de Teste');await page.locator('#freightCity').fill('Olinda');
  };
  const text = async str => page.waitForFunction(s => document.querySelector('#freightResult')?.textContent.includes(s), str);
  const shot = async name => { if (screenshots) { await page.locator('#bag').evaluate((el, top)=>{el.scrollTop=top?0:el.scrollHeight},name.includes('top')); await page.screenshot({ path:path.join(screenshots,name),animations:'disabled' }); } };
  const submit = async () => {
    await page.locator('#send').click();
    const link=page.getByRole('link',{name:'Continuar no WhatsApp'}); await link.waitFor();
    return new URL(await link.getAttribute('href')).searchParams.get('text');
  };
  const subtotal = () => page.locator('.cart-summary strong').textContent();
  const checkBlocked = async (field, message) => {
    const before=orders.length;
    await page.locator('#send').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),field);
    assert.equal(await page.locator('#'+field).evaluate(el=>el.validationMessage),message);
    assert.equal(orders.length,before,'validation blocks registration');
  };
  await open();
  assert.match(await page.locator('#bl').innerText(),/R\$ 28,00 por peça/);
  assert.equal(await subtotal(),'R$ 28,00');
  await page.locator('#bl [aria-label="Mais"]').click(); assert.equal(await subtotal(),'R$ 56,00');
  await page.locator('#bl [aria-label="Menos"]').click(); assert.equal(await subtotal(),'R$ 28,00');
  assert.match(await page.locator('#checkoutSteps').textContent(),/Registrar não envia.*Continuar no WhatsApp.*Enviar/);
  await page.locator('#cname').fill('Cliente de demonstração');
  await checkBlocked('cret','Escolha retirada ou entrega.');
  await delivery(); await enter();
  await page.locator('#freightCity').fill('   ');
  await checkBlocked('freightCity','Informe a cidade para entrega.');
  await page.locator('#freightCity').fill('Olinda');
  await page.waitForTimeout(900); assert.equal(estimates.length,0,'no disclosure before opt-in');
  await page.locator('#freightOptIn').check(); await text('R$ 7,40');
  assert.deepEqual(estimates[0],{street:'Rua de Demonstração',number:'174',district:'Bairro de Teste',city:'Olinda'});
  assert.match(await page.locator('#freightTotal').textContent(),/R\$ 35,40/);
  await page.locator('#bl [aria-label="Mais"]').click(); assert.match(await page.locator('#freightTotal').textContent(),/R\$ 63,40/);
  await page.locator('#bl [aria-label="Menos"]').click();
  await shot('sacola-frete-estimado.png'); await shot('sacola-top.png');
  await page.locator('#send').click();
  const link = page.getByRole('link',{name:'Continuar no WhatsApp'}); await link.waitFor();
  const message = new URL(await link.getAttribute('href')).searchParams.get('text');
  assert.match(message,/Subtotal das peças: R\$ 28,00/);
  assert.match(message,/Valor do frete aproximado: R\$ 7,40 · 7,4 km \(valor final a confirmar\)/);
  assert.match(message,/Rua de Demonstração, 174.*Bairro de Teste, Olinda\/PE/);
  assert.equal(orders.length,1);
  assert.equal(orders[0].p_customer.bairro,'Bairro de Teste, Olinda/PE');
  assert.equal('estimate_cents' in orders[0].p_customer,false);
  assert.equal(await page.evaluate(() => 'estimate' in JSON.parse(localStorage.getItem('il_customer'))), false);

  // Invalid/late results never travel with a different address.
  await page.locator('#cnumero').fill('91'); await text('Calculando');
  await page.waitForTimeout(820); await page.locator('#cnumero').fill('174'); await text('R$ 7,40');
  await page.waitForTimeout(1000); await text('R$ 7,40');
  assert.equal((await page.locator('#freightResult').textContent()).includes('13,50'), false);
  await page.locator('#cret').selectOption('Retirada na loja'); assert.equal(await page.locator('.freight').isVisible(),false);
  await page.locator('#send').click(); await link.waitFor();
  assert.doesNotMatch(new URL(await link.getAttribute('href')).searchParams.get('text'),/Frete|Endereço/);

  await open('/produtos/'); await delivery(); await enter();
  responseCase = 'no_match'; await page.locator('#freightOptIn').check(); await text('Frete a confirmar'); await shot('sacola-frete-a-confirmar.png');
  await page.locator('#send').click(); await link.waitFor();
  assert.match(new URL(await link.getAttribute('href')).searchParams.get('text'),/Frete a confirmar pelo WhatsApp/);
  assert.match(new URL(await link.getAttribute('href')).searchParams.get('text'),/Rua de Demonstração/);
  responseCase = 'fail'; await page.locator('#cnumero').fill('175'); await text('Frete a confirmar');
  assert.equal(await page.locator('#send').isEnabled(),true);
  responseCase = 'success'; await page.locator('#freightRetry').click(); await text('R$ 7,40');

  await open('/categorias/riviera/'); await delivery(); await enter();
  responseCase = 'success'; await page.locator('#freightOptIn').check(); await text('R$ 7,40');
  await open(); await delivery(); await enter();
  const estimateCount = estimates.length;
  const manualMessage = await submit();
  assert.match(manualMessage,/Recebimento: Entrega/);
  assert.match(manualMessage,/Olinda\/PE/);
  assert.match(manualMessage,/Frete a confirmar pelo WhatsApp/);
  assert.equal(estimates.length,estimateCount);

  enabled = false; await open(); await delivery(); assert.equal(await page.locator('.freight').count(),0);
  await enter(); await page.locator('#freightCity').fill('');
  await checkBlocked('freightCity','Informe a cidade para entrega.');
  await page.locator('#freightCity').fill('Recife');
  assert.match(await submit(),/Bairro de Teste, Recife\/PE/);
  assert.equal(orders.at(-1).p_customer.bairro,'Bairro de Teste, Recife/PE');
  assert.equal(estimates.length,estimateCount);

  await context.addInitScript(() => localStorage.setItem('il_cart',JSON.stringify({fixture:{id:'fixture',q:2,v:'Ouro'},unpriced:{id:'unpriced',q:1,v:''}})));
  await open();
  assert.match(await page.locator('#bl').innerText(),/Peça sem preço\nPreço a confirmar/);
  assert.equal(await subtotal(),'A confirmar');
  await page.locator('#cret').selectOption('Retirada na loja');
  assert.equal(await page.locator('#freightCity').isVisible(),false);
  const pickup=await submit();
  assert.match(pickup,/Ouro · R\$ 28,00 cada/);
  assert.match(pickup,/Peça sem preço\n   · Preço a confirmar/);
  assert.match(pickup,/Subtotal das peças: a confirmar/);
  assert.doesNotMatch(pickup,/Frete|Endereço|Bairro/);
  assert.equal(orders.at(-1).p_customer.bairro,'');
  assert.deepEqual(errors,[]);
  console.log('Chromium: pricing, quantity, mixed prices, checkout steps, required mode/city, pickup and delivery, opt-in/out, quote/failure/stale response, disabled estimator, order and WhatsApp text passed (intercepted; no real submissions).');
} finally { await context.close();await browser.close();server.closeAllConnections();server.close(); }
