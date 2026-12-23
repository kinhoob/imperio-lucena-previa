/* Painel da loja — Império Lucena
   Gerencia produtos, estoque, banners, categorias, configurações e pedidos.
   Tudo salvo no banco (Supabase); a vitrine lê de lá em tempo real. */
(function(){
"use strict";
var sb=window.supabase.createClient(window.ILSB.url,window.ILSB.key);
var MI=window.MI||{};

/* ---------- helpers ---------- */
function $(i){return document.getElementById(i)}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function brl(v){return (Math.round(v*100)/100).toFixed(2).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'.')}
function parseMoney(s){s=String(s||'').trim();if(!s)return null;s=s.replace(/\./g,'').replace(',','.');var v=Number(s);return isFinite(v)?Math.round(v*100)/100:null}
function parseWholesale(s){
  s=String(s||'').trim();
  if(!/^(?:\d{1,10}|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s))return null;
  var v=parseMoney(s);return v<=9999999999.99?v:null;
}
function slug(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)}
function imgSrc(k){if(!k)return'';return k.indexOf('http')===0?k:(MI[k]||'')}
function thumbHtml(k,cls){var s=imgSrc(k);if(s)return '<img class="thumb '+(cls||'')+'" src="'+s+'" alt="">';return '<span class="thumb ph '+(cls||'')+'">sem foto</span>'}
function fmtDT(ts){var d=new Date(ts);return d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
var toastT;function toast(t,err){var el=$('toast');$('toastT').textContent=t;el.classList.add('on');el.classList.toggle('err',!!err);clearTimeout(toastT);toastT=setTimeout(function(){el.classList.remove('on')},2600)}
function errMsg(e){return (e&&(e.message||e.error_description||e))+' '}

/* ---------- estado ---------- */
var S={session:null,tab:'pedidos',ofilter:'pendente',q:'',lowOnly:false,salesDays:30,salesMode:'sales',cats:[],prods:[],bans:[],sets:{},orders:[],busy:false};

async function loadCatalog(){
  var r=await Promise.all([
    sb.from('categories').select('*').order('sort',{ascending:true}),
    sb.from('products').select('*').order('name',{ascending:true}),
    sb.from('banners').select('*').order('sort',{ascending:true}),
    sb.from('settings').select('*'),
    sb.from('product_wholesale_prices').select('product_id,price')
  ]);
  r.forEach(function(res){if(res.error)throw res.error});
  S.cats=r[0].data||[];S.prods=r[1].data||[];S.bans=r[2].data||[];
  var wholesale=Object.create(null);(r[4].data||[]).forEach(function(w){wholesale[w.product_id]=w.price});
  S.prods.forEach(function(p){p.wholesale_price=wholesale[p.id]});
  var st={};(r[3].data||[]).forEach(function(s){st[s.key]=s.value});S.sets=st;
}
async function loadOrders(){
  var r=await sb.from('orders').select('*').order('created_at',{ascending:false}).limit(100);
  if(r.error)throw r.error;
  S.orders=r.data||[];
}
function catName(id){for(var i=0;i<S.cats.length;i++)if(S.cats[i].id===id)return S.cats[i].name;return id}
function banhoTxt(b){return b==='dourado'?'Dourado':b==='prata'?'Prata':(b||'')}
function clsTxt(p){var t=[];if(p.cor)t.push(p.cor);if(p.banho)t.push(banhoTxt(p.banho));return t.length?' · '+esc(t.join(' · ')):''}

/* ---------- autenticação ---------- */
async function boot(){
  var r=await sb.auth.getSession();
  S.session=r.data.session;
  render();
  sb.auth.onAuthStateChange(function(ev,ss){S.session=ss;render()});
}
async function doLogin(e){
  e.preventDefault();
  var em=$('lem').value.trim(),pw=$('lpw').value;
  var btn=$('lbtn');btn.disabled=true;btn.textContent='Entrando…';
  var r=await sb.auth.signInWithPassword({email:em,password:pw});
  btn.disabled=false;btn.textContent='Entrar no painel';
  if(r.error){$('lerr').style.display='block';$('lerr').textContent='E-mail ou senha não conferem. Tente de novo.';return}
}
async function doLogout(){await sb.auth.signOut()}

function render(){
  if(salesRequest)salesRequest.abort();
  var app=$('app');
  if(!S.session){closeModal();app.innerHTML=loginHtml();wireLogin();return}
  app.innerHTML=shellHtml();
  wireShell();
  renderTab();
}

function loginHtml(){
  var logo=imgSrc('logo');
  return '<div class="login"><form class="lcard" id="lform">'+
  (logo?'<img class="logo" src="'+logo+'" alt="Império Lucena">':'')+
  '<h1>Painel da loja</h1><p class="sub">Império Lucena · área da lojista</p>'+
  '<div class="lerr" id="lerr" style="display:none"></div>'+
  '<div class="field"><label for="lem">E-mail</label><input id="lem" type="email" autocomplete="username" required></div>'+
  '<div class="field"><label for="lpw">Senha</label><input id="lpw" type="password" autocomplete="current-password" required></div>'+
  '<button class="btn gold full" id="lbtn" type="submit">Entrar no painel</button>'+
  '</form></div>';
}
function wireLogin(){$('lform').addEventListener('submit',doLogin)}

/* ---------- estrutura ---------- */
var TABS=[
 {id:'pedidos',n:'Pedidos',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 13 2 2 4-4"/></svg>'},
 {id:'vendas',n:'Vendas',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16h16M8 15l4-5 3 2 5-6"/></svg>'},
 {id:'produtos',n:'Produtos',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>'},
 {id:'banners',n:'Banners',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-4.5-4.5a1.5 1.5 0 0 0-2 0L5 21"/></svg>'},
 {id:'categorias',n:'Categorias',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>'},
 {id:'loja',n:'Loja',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55h.01a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z"/></svg>'}
];
function shellHtml(){
  var logo=imgSrc('logo');
  return '<header class="topbar">'+(logo?'<img class="logo" src="'+logo+'" alt="">':'')+
  '<div class="tt">Império Lucena<small>painel da loja</small></div><span class="sp"></span>'+
  '<a class="vt" href="/" target="_blank" rel="noopener">Ver vitrine ↗</a></header>'+
  '<main id="view"></main>'+
  '<nav class="tabnav" id="tnav">'+TABS.map(function(t){
    var bd='';
    if(t.id==='pedidos'){var n=S.orders.filter(function(o){return o.status==='pendente'}).length;if(n)bd='<span class="nbadge">'+n+'</span>'}
    return '<button data-tab="'+t.id+'" class="'+(S.tab===t.id?'on':'')+'"'+(S.tab===t.id?' aria-current="page"':'')+(t.id==='categorias'?' aria-label="Categorias"':'')+'>'+t.svg+(t.id==='categorias'?'<span class="tab-long">Categorias</span><span class="tab-short" aria-hidden="true">Categ.</span>':'<span>'+t.n+'</span>')+bd+'</button>';
  }).join('')+'</nav>';
}
function wireShell(){
  document.querySelectorAll('[data-tab]').forEach(function(b){
    b.onclick=function(){S.tab=b.getAttribute('data-tab');render()};
  });
}
async function refreshBadge(){
  try{await loadOrders();var n=S.orders.filter(function(o){return o.status==='pendente'}).length;
  document.querySelectorAll('#tnav .nbadge').forEach(function(e){e.remove()});
  if(n){var b=document.querySelector('[data-tab=pedidos]');if(b)b.insertAdjacentHTML('beforeend','<span class="nbadge">'+n+'</span>')}}catch(e){}
}

async function renderTab(){
  var v=$('view');if(!v)return;
  v.innerHTML='<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  try{
    if(S.tab==='pedidos'){await loadOrders();v.innerHTML=ordersHtml();wireOrders()}
    else if(S.tab==='vendas'){v.innerHTML=salesHeader();wireSales();return}
    else{if(!S.cats.length||!S.prods.length)await loadCatalog();
      if(S.tab==='produtos'){v.innerHTML=prodsHtml();wireProds()}
      else if(S.tab==='banners'){v.innerHTML=bansHtml();wireBans()}
      else if(S.tab==='categorias'){v.innerHTML=catsHtml();wireCats()}
      else if(S.tab==='loja'){v.innerHTML=shopHtml();wireShop()}
    }
  }catch(e){v.innerHTML='<div class="empty">Não consegui carregar agora.<br><button class="btn ghost sm" style="margin-top:12px" onclick="location.reload()">Tentar de novo</button></div>'}
  if(S.tab!=='pedidos')refreshBadge();
}

/* ================= VENDAS ================= */
var SALES_DAY=86400000;
var SALES_ZONE='America/Recife';
var salesDayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:SALES_ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
var salesShort=new Intl.DateTimeFormat('pt-BR',{timeZone:SALES_ZONE,day:'2-digit',month:'2-digit'});
var salesLong=new Intl.DateTimeFormat('pt-BR',{timeZone:SALES_ZONE,day:'2-digit',month:'2-digit',year:'numeric'});
var salesMoney=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
var salesNum=new Intl.NumberFormat('pt-BR');
var salesShare=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1});
function salesDay(ms){return salesDayFmt.formatToParts(ms).filter(function(p){return p.type!=='literal'}).map(function(p){return p.value}).join('-')}
function salesWindows(days, now){
  var end=now, start=Date.parse(salesDay(now)+'T00:00:00-03:00')-(days-1)*SALES_DAY;
  return {start:start,end:end,priorStart:start-days*SALES_DAY,priorEnd:end-days*SALES_DAY};
}
function salesRange(start,end,formatter){
  return salesDay(start)===salesDay(end)?formatter.format(start):formatter.format(start)+' a '+formatter.format(end);
}
function saleCents(value){
  if(typeof value!=='number'&&typeof value!=='string')return null;
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(String(value)))return null;
  return Math.round(Number(value)*100);
}
function salesStats(rows,start,end,days){
  var bins=[], step=days===7?1:7, dayCount=Math.round((Date.parse(salesDay(end)+'T00:00:00-03:00')-start)/SALES_DAY)+1;
  for(var i=0;i<dayCount;i+=step){
    var a=start+i*SALES_DAY,b=start+(Math.min(dayCount,i+step)-1)*SALES_DAY;
    bins.push({start:a,last:b,count:0,cents:0,partial:0,priced:0});
  }
  var stats={count:0,units:0,cents:0,priced:0,complete:0,completeCents:0,qtyGaps:0,rankGaps:0,bins:bins};
  var products=new Map();
  rows.forEach(function(o){
    var t=Date.parse(o.confirmed_at);
    if(o.status!=='confirmada'||!Number.isFinite(t)||t<start||t>=end)return;
    var bin=bins[Math.floor((t-start)/(SALES_DAY*step))];
    stats.count++;bin.count++;
    var items=Array.isArray(o.items)?o.items:[], complete=items.length>0, cents=0, priced=0;
    var qtyGap=!items.length, rankGap=false;
    items.forEach(function(item){
      var qty=item&&(typeof item.qty==='number'||typeof item.qty==='string')&&/^[1-9]\d{0,2}$/.test(String(item.qty))?Number(item.qty):0;
      if(!qty){qtyGap=true;complete=false;return}
      stats.units+=qty;
      var unit=saleCents(item.price);
      if(unit===null)complete=false;
      else{cents+=qty*unit;priced++}
      var name=typeof item.name==='string'?item.name.trim():'';
      var id=typeof item.product_id==='string'?item.product_id.trim():'';
      if(!id&&!name){rankGap=true;return}
      var key=id?'id:'+id:'nome:'+name.toLocaleLowerCase('pt-BR');
      if(!products.has(key))products.set(key,{name:name,qty:0,latest:name?t:0});
      var product=products.get(key);
      product.qty+=qty;
      if(name&&t>product.latest){product.name=name;product.latest=t}
    });
    if(qtyGap)stats.qtyGaps++;
    if(rankGap)stats.rankGaps++;
    stats.cents+=cents;stats.priced+=priced;
    bin.cents+=cents;bin.priced+=priced;
    if(complete){stats.complete++;stats.completeCents+=cents}else bin.partial++;
  });
  stats.rank=Array.from(products.values()).sort(function(a,b){return b.qty-a.qty||a.name.localeCompare(b.name,'pt-BR')});
  return stats;
}
async function loadSales(window, signal){
  // O RLS da tabela restringe a leitura aos administradores. Não consulta dados de clientes.
  var access=await sb.rpc('is_admin').abortSignal(signal);
  if(access.error)throw access.error;
  if(access.data!==true)return null;
  var result=[], cursor=null;
  for(;;){
    var q=sb.from('orders').select('id,status,confirmed_at,items').eq('status','confirmada')
      .gte('confirmed_at',new Date(window.priorStart).toISOString()).lt('confirmed_at',new Date(window.end).toISOString())
      .order('id',{ascending:true}).limit(400);
    if(cursor!==null)q=q.gt('id',cursor);
    var page=await q.abortSignal(signal);
    if(page.error)throw page.error;
    if(!page.data.length)return result;
    result=result.concat(page.data);
    cursor=page.data[page.data.length-1].id;
  }
}
function salesHeader(){
  var stock=S.salesMode==='inventory';
  return '<div class="sechead sales-head"><div><p class="sales-eyebrow">ANÁLISE DA LOJA</p><h2>Vendas</h2></div><button class="btn ghost sm" id="sales-refresh" type="button">Atualizar</button></div>'+
    '<div class="sales-switch" role="group" aria-label="Tipo de análise"><button type="button" data-sales-mode="sales" aria-pressed="'+(!stock)+'">Vendas realizadas</button><button type="button" data-sales-mode="inventory" aria-pressed="'+stock+'">Valor do estoque</button></div>'+
    (stock?'<div id="inventory-report" aria-busy="false"></div>':
    '<div class="chips sales-filters" role="group" aria-label="Período de vendas">'+[7,30,90].map(function(d){return '<button type="button" class="chip'+(S.salesDays===d?' on':'')+'" data-sales-days="'+d+'" aria-pressed="'+(S.salesDays===d)+'">'+d+' dias</button>'}).join('')+'</div><div id="sales-report" aria-busy="false"></div>');
}
var salesRequest=null;
function wireSales(){
  document.querySelectorAll('[data-sales-mode]').forEach(function(b){b.onclick=function(){
    if(b.dataset.salesMode===S.salesMode)return;
    S.salesMode=b.dataset.salesMode;
    $('view').innerHTML=salesHeader();wireSales();
    document.querySelector('[data-sales-mode="'+S.salesMode+'"]').focus();
  }});
  if(S.salesMode==='inventory'){$('sales-refresh').onclick=refreshInventory;refreshInventory();return}
  $('sales-refresh').onclick=refreshSales;
  document.querySelectorAll('[data-sales-days]').forEach(function(b){b.onclick=function(){
    var days=Number(b.dataset.salesDays);
    if(days===S.salesDays)return;
    S.salesDays=days;
    document.querySelectorAll('[data-sales-days]').forEach(function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',String(on))});
    refreshSales();
  }});
  refreshSales();
}
async function refreshSales(){
  if(salesRequest)salesRequest.abort();
  var request=new AbortController();salesRequest=request;
  var report=$('sales-report'), days=S.salesDays, window=salesWindows(days,Date.now());
  report.setAttribute('aria-busy','true');
  report.innerHTML='<div class="empty" role="status">Carregando vendas…</div>';
  try{
    var rows=await loadSales(window,request.signal);
    if(!report.isConnected||request.signal.aborted)return;
    report.innerHTML=rows===null?'<div class="empty" role="alert">O relatório só está disponível para administradores da loja.</div>':salesHtml(rows,window,days);
  }catch(e){
    if(!report.isConnected||request.signal.aborted)return;
    report.innerHTML='<div class="empty" role="alert">Não consegui carregar as vendas. Use Atualizar para tentar outra vez.</div>';
  }finally{
    if(salesRequest===request)salesRequest=null;
    if(!request.signal.aborted)report.setAttribute('aria-busy','false');
  }
}
function salesCurrency(cents){return salesMoney.format(cents/100)}
function salesChange(value,previous){
  if(!previous)return value?'Sem base para comparar':'Sem movimento nos dois períodos';
  if(value===previous)return 'Igual ao período anterior';
  var pct=(value-previous)/previous;
  return new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'}).format(pct)+' vs. período anterior';
}
function salesHtml(rows,w,d){
  var now=salesStats(rows,w.start,w.end,d), before=salesStats(rows,w.priorStart,w.priorEnd,d);
  var partial=now.count-now.complete, priorPartial=before.count-before.complete;
  var ticket=now.complete?salesCurrency(now.completeCents/now.complete):'Não disponível';
  var max=now.bins.reduce(function(m,b){return Math.max(m,b.count)},0);
  var peak=max&&now.bins.filter(function(b){return b.count===max});
  function kpi(label,value,note){return '<div class="sales-kpi"><dt>'+label+'</dt><dd>'+value+'</dd><small>'+note+'</small></div>'}
  function rankRows(list, offset){return list.map(function(p,i){return '<li><span class="sales-pos">'+(offset+i+1)+'</span><span><b>'+esc(p.name||'Peça sem nome')+'</b><small>'+salesShare.format(p.qty/now.units)+' das unidades registradas</small></span><strong>'+salesNum.format(p.qty)+' un.</strong></li>'}).join('')}
  return '<p class="sales-dates"><strong>'+salesRange(w.start,w.end,salesLong)+'</strong><span>Pedidos do site · inclui hoje · horário de Recife</span></p>'+
    '<dl class="sales-summary">'+
    kpi('Valor em peças',partial&&!now.priced?'Não disponível':salesCurrency(now.cents),partial?'Valor incompleto':'Preços do pedido, sem frete')+
    kpi('Vendas fechadas',salesNum.format(now.count),salesChange(now.count,before.count))+
    kpi('Ticket médio',ticket,now.complete?'Por venda com todos os preços registrados':'Sem venda com preço completo')+
    kpi('Peças vendidas',salesNum.format(now.units),now.qtyGaps?'Quantidade incompleta':now.units===1?'1 unidade registrada':'Unidades registradas')+'</dl>'+
    (partial||now.qtyGaps||now.rankGaps?'<p class="sales-note" role="note"><b>Alguns dados estão incompletos.</b> '+(partial?salesNum.format(partial)+(partial===1?' venda sem todos os preços registrados. ':' vendas sem todos os preços registrados. '):'')+(now.qtyGaps?'O total de peças considera apenas quantidades válidas. ':'')+(now.rankGaps?'Peças sem identificação não entram no ranking.':'')+'</p>':'')+
    '<section class="sales-compare" aria-label="Comparação com o período anterior"><div><b>Comparação com o período anterior</b><small>'+salesRange(w.priorStart,w.priorEnd,salesLong)+' · mesmo número de dias, até o mesmo horário</small></div><div><strong>'+salesNum.format(before.count)+'</strong><small>Vendas fechadas antes</small></div><div><strong>'+(priorPartial&&!before.priced?'Não disponível':salesCurrency(before.cents))+'</strong><small>'+(partial||priorPartial?(priorPartial?'Valor anterior incompleto':'Valor anterior em peças'):'Valor anterior em peças · '+salesChange(now.cents,before.cents))+'</small></div></section>'+
    (now.count?'<div class="sales-columns"><section class="sales-panel" aria-labelledby="sales-trend"><h3 id="sales-trend">Ritmo das vendas</h3><p>Vendas fechadas '+(d===7?'por dia':'em blocos de até 7 dias')+'.</p>'+
      '<ul class="sales-bars" aria-label="Quantidade de vendas por faixa de datas">'+now.bins.map(function(b,i){var date=salesRange(b.start,b.last,salesShort);return '<li title="'+date+': '+b.count+'" style="--bar:'+b.count/max*100+'%"><span>'+b.count+'</span><div><i aria-hidden="true"></i></div><small aria-label="'+date+'">'+(now.bins.length<=7||i===0||i===Math.floor(now.bins.length/2)||i===now.bins.length-1?salesShort.format(b.start):'')+'</small></li>'}).join('')+'</ul>'+
      '<p class="sales-peak">'+(peak.length===1?'Maior movimento: <b>'+salesRange(peak[0].start,peak[0].last,salesShort)+'</b>, com '+max+(max===1?' venda.':' vendas.'):'Maior volume: <b>'+max+(max===1?' venda':' vendas')+'</b> em '+peak.length+' '+(d===7?'dias.':'faixas.') )+'</p>'+
      '<details class="sales-details"><summary>Ver valores por '+(d===7?'dia':'faixa')+'</summary><table><thead><tr><th scope="col">Data</th><th scope="col">Vendas</th><th scope="col">Em peças</th></tr></thead><tbody>'+now.bins.map(function(b){return '<tr><th scope="row">'+salesRange(b.start,b.last,salesShort)+'</th><td>'+b.count+'</td><td>'+(b.partial&&!b.priced?'—':salesCurrency(b.cents))+(b.partial?'<small>Incompleto</small>':'')+'</td></tr>'}).join('')+'</tbody></table></details></section>'+
      '<section class="sales-panel" aria-labelledby="sales-rank"><h3 id="sales-rank">Peças mais vendidas</h3><p>Ranking pela quantidade, somando as variações de cada peça.</p>'+
      (now.rank.length?'<ol class="sales-ranking">'+rankRows(now.rank.slice(0,5),0)+'</ol>':'<p class="sales-peak">Nenhuma peça identificada neste período.</p>')+
      (now.rank.length>5?'<details class="sales-details"><summary>'+(now.rank.length===6?'Ver mais 1 peça':'Ver mais '+salesNum.format(now.rank.length-5)+' peças')+'</summary><ol class="sales-ranking">'+rankRows(now.rank.slice(5),5)+'</ol></details>':'')+'</section></div>':'<div class="empty sales-empty"><b>Nenhuma venda fechada neste período.</b><p>Experimente um período maior. Os pedidos em espera só entram depois que a venda é fechada no painel.</p></div>')+
    '<details class="sales-details sales-method"><summary>O que entra neste relatório?</summary><p>Somente pedidos do site fechados no painel, pela data de confirmação. O valor usa o preço registrado da peça no pedido (já com promoção, quando havia), sem frete. Não é saldo, lucro nem valor recebido: o painel não registra descontos negociados no WhatsApp nem vendas por fora do site. Pendentes, canceladas e vendas sem data de confirmação não entram.</p></details>';
}

/* ================= VALOR DO ESTOQUE ================= */
function inventoryCents(raw){
  if(typeof raw!=='string'||!/^\d{1,10}(\.\d{1,2})?$/.test(raw))return null;
  var parts=raw.split('.');return BigInt(parts[0])*100n+BigInt((parts[1]||'').padEnd(2,'0'));
}
function inventoryMoney(cents){
  var negative=cents<0n;if(negative)cents=-cents;
  return (negative?'−':'')+salesMoney.formatToParts(cents/100n).map(function(p){return p.type==='fraction'?String(cents%100n).padStart(2,'0'):p.value}).join('');
}
function inventoryStats(rows){
  var r={qty:0n,products:0,cost:0n,value:0n,difference:0n,withCost:0,withValue:0,matched:0,notListed:0,issues:[]};
  rows.forEach(function(row){
    var cost=inventoryCents(row.unit_cost),price=inventoryCents(row.price),missing=[];
    if(!Number.isSafeInteger(row.stock)||row.stock<0){missing.push('quantidade');if(cost===null)missing.push('custo');if(price===null)missing.push('preço');r.issues.push({name:row.name,missing:missing});return}
    if(!row.stock)return;
    var qty=BigInt(row.stock);
    r.qty+=qty;r.products++;
    if(!row.listed)r.notListed++;
    if(cost===null)missing.push('custo');else{r.cost+=qty*cost;r.withCost++}
    if(price===null)missing.push('preço');else{r.value+=qty*price;r.withValue++}
    if(cost!==null&&price!==null){r.difference+=qty*(price-cost);r.matched++}
    if(missing.length)r.issues.push({name:row.name,missing:missing});
  });
  return r;
}
function inventoryHtml(rows){
  var r=inventoryStats(rows), unknown=r.issues.length? r.issues.filter(function(i){return i.missing[0]==='quantidade'}).length:0;
  var missingCost=r.products-r.withCost, missingPrice=r.products-r.withValue;
  var pending=r.issues.length;
  function kpi(label,value,note){return '<div class="sales-kpi"><dt>'+label+'</dt><dd>'+value+'</dd><small>'+note+'</small></div>'}
  function amount(value, count, missing){return count||!missing?inventoryMoney(value):'Não calculado'}
  function coverage(count,missing,label){return missing?(count?'Parcial. ':'')+label:'Dados completos para este cálculo'}
  var out='<section aria-label="Valor do estoque"><div class="inventory-intro"><h3>Estoque atual</h3><p>Quanto você investiu nas peças que ainda tem e quanto pode vender pelo preço cadastrado. Esta análise não muda com os filtros de datas.</p></div>';
  if(!r.products&&!pending)return out+'<div class="empty sales-empty"><strong>Nenhuma peça em estoque</strong><p>Quando houver produtos com saldo positivo, os valores aparecem aqui.</p></div></section>';
  out+='<dl class="sales-summary inventory-summary">'+
    kpi('Custo do estoque', amount(r.cost,r.withCost,missingCost+unknown),coverage(r.withCost,missingCost+unknown,'Usa só peças com quantidade e custo.'))+
    kpi('Venda potencial', amount(r.value,r.withValue,missingPrice+unknown),coverage(r.withValue,missingPrice+unknown,'Usa só peças com quantidade e preço.'))+
    kpi('Diferença potencial', amount(r.difference,r.matched,r.products-r.matched+unknown),pending?(r.matched?'Parcial. ':'')+'Usa só peças com os três dados.':'Venda potencial menos custo')+
    kpi('Unidades em estoque', unknown&&!r.products?'Não calculado':salesNum.format(r.qty), (unknown?'Saldo parcial · ':'')+salesNum.format(r.products)+(r.products===1?' produto com saldo':' produtos com saldo'))+'</dl>';
  if(pending)out+='<div class="sales-note"><b>'+salesNum.format(pending)+(pending===1?' produto com dados faltando':' produtos com dados faltando')+'</b><br>Complete os cadastros em Produtos. Campos em branco não entram como zero.'+
    '<details class="sales-details"><summary>Ver o que falta</summary><ul class="inventory-issues">'+r.issues.map(function(i){return '<li><b>'+esc(i.name||'Produto sem nome')+'</b><span>'+i.missing.join(' e ')+'</span></li>'}).join('')+'</ul></details></div>';
  out+='<div class="sales-panel inventory-method"><h3>Como ler os valores</h3><p>Para cada produto, multiplicamos a quantidade pelo custo unitário e, separadamente, pelo preço de venda. Usamos o preço promocional, se houver, ou o de varejo. Atacado, frete, taxas e outras despesas ficam de fora. A diferença não é lucro líquido nem valor recebido.</p>'+
    '<p>Peças ocultas ou marcadas como esgotadas com saldo registrado entram na simulação.'+(r.notListed?' No momento, '+salesNum.format(r.notListed)+(r.notListed===1?' produto com saldo não está':' produtos com saldo não estão')+' à venda na vitrine.':'')+'</p></div></section>';
  return out;
}
async function loadInventory(signal){
  var response=await sb.rpc('inventory_valuation_rows').abortSignal(signal);
  if(response.error)throw response.error;
  if(!Array.isArray(response.data))throw new Error('Resposta de estoque inválida');
  return response.data;
}
async function refreshInventory(){
  if(salesRequest)salesRequest.abort();
  var request=new AbortController();salesRequest=request;
  var report=$('inventory-report');
  report.setAttribute('aria-busy','true');
  report.innerHTML='<div class="empty" role="status">Carregando estoque…</div>';
  try{
    var rows=await loadInventory(request.signal);
    if(report.isConnected&&!request.signal.aborted)report.innerHTML=inventoryHtml(rows);
  }catch(e){
    if(report.isConnected&&!request.signal.aborted)report.innerHTML='<div class="empty" role="alert">'+(e.code==='42501'?'A análise de estoque só está disponível para administradores da loja.':'Não consegui carregar o estoque. Use Atualizar para tentar outra vez.')+'</div>';
  }finally{
    if(salesRequest===request)salesRequest=null;
    if(!request.signal.aborted)report.setAttribute('aria-busy','false');
  }
}

/* ================= PEDIDOS ================= */
function statusPill(st){return '<span class="pill '+esc(st)+'">'+(st==='pendente'?'Aguardando':st==='confirmada'?'Venda fechada':'Cancelado')+'</span>'}
function ordersHtml(){
  var nP=S.orders.filter(function(o){return o.status==='pendente'}).length;
  var chips=[['pendente','Aguardando'+(nP?' ('+nP+')':'')],['confirmada','Fechadas'],['cancelada','Canceladas'],['todas','Todas']];
  var list=S.orders.filter(function(o){return S.ofilter==='todas'||o.status===S.ofilter});
  return '<div class="sechead"><h2>Pedidos</h2><button class="btn ghost sm" id="orefresh">Atualizar</button></div>'+
  '<div class="chips">'+chips.map(function(c){return '<button class="chip'+(S.ofilter===c[0]?' on':'')+'" data-of="'+c[0]+'">'+c[1]+'</button>'}).join('')+'</div>'+
  (list.length?list.map(function(o){
    var its=(o.items||[]);var q=0;its.forEach(function(i){q+=i.qty||1});
    var cust=(o.customer&&o.customer.name)||'Cliente';
    return '<div class="card pressable" data-open-order="'+o.id+'"><div class="orow">'+
    '<div class="grow"><div class="t1">'+esc(o.code)+' · '+esc(cust)+'</div>'+
    '<div class="t2">'+fmtDT(o.created_at)+' · '+q+(q===1?' item':' itens')+(o.total!=null?' · R$ '+brl(o.total):'')+'</div></div>'+
    statusPill(o.status)+'</div></div>';
  }).join(''):'<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/></svg>Nenhum pedido aqui ainda.<br>Quando uma cliente enviar a sacola pelo site, o pedido aparece nesta lista.</div>');
}
function wireOrders(){
  $('orefresh').onclick=async function(){await renderTab();toast('Pedidos atualizados')};
  document.querySelectorAll('[data-of]').forEach(function(b){b.onclick=function(){S.ofilter=b.getAttribute('data-of');renderTab()}});
  document.querySelectorAll('[data-open-order]').forEach(function(c){c.onclick=function(){orderModal(c.getAttribute('data-open-order'))}});
}
function orderModal(id){
  var o=null;S.orders.forEach(function(x){if(x.id===id)o=x});
  if(!o)return;
  var c=o.customer||{};
  var end=[c.rua,c.numero].filter(Boolean).join(', ');if(c.bairro)end+=(end?' — ':'')+c.bairro;
  openModal('Pedido '+esc(o.code),
  '<div class="orow" style="margin-bottom:12px"><div class="grow"><div class="t1">'+esc(c.name||'Cliente')+'</div><div class="t2">'+fmtDT(o.created_at)+'</div></div>'+statusPill(o.status)+'</div>'+
  '<div class="ilist">'+(o.items||[]).map(function(i){
    return '<div class="ii"><div><b>'+(i.qty||1)+'x '+esc(i.name)+'</b>'+(i.variant?'<small>'+esc(i.variant)+'</small>':'')+(i.price_mode==='atacado'?'<small>Preço de atacado</small>':'')+'</div>'+(i.price!=null?'<span>R$ '+brl(i.price*(i.qty||1))+'</span>':'<span>—</span>')+'</div>';
  }).join('')+'</div>'+
  (o.total!=null?'<div class="total"><span>Total</span><span>R$ '+brl(o.total)+'</span></div>':'')+
  '<div style="height:14px"></div>'+
  (c.recebimento?'<div class="kv"><b>Recebimento</b><span>'+esc(c.recebimento)+'</span></div>':'')+
  (end?'<div class="kv"><b>Endereço</b><span>'+esc(end)+'</span></div>':'')+
  (c.obs?'<div class="kv"><b>Observações</b><span>'+esc(c.obs)+'</span></div>':'')+
  '<div class="warnbox" style="margin-top:12px">A cliente gerou este pedido no site e a conversa segue no WhatsApp da loja. Confirme com ela por lá antes de fechar a venda.</div>'+
  (o.message?'<div class="msgprev">'+esc(o.message)+'</div>':'')+
  (o.status==='pendente'?
    '<button class="btn gold full" id="oconfirm">✓ Fechar venda (baixa o estoque)</button>'+
    '<div style="height:8px"></div>'+
    '<button class="btn ghost full" id="ocancel">Cancelar pedido</button>':'')+
  (o.status==='cancelada'?'<button class="btn danger full" id="odel">Excluir este pedido</button>':''),
  function(){
    if($('oconfirm'))$('oconfirm').onclick=async function(){
      var b=$('oconfirm');b.disabled=true;b.textContent='Fechando…';
      try{
        var r=await sb.rpc('confirm_order',{p_id:o.id});
        if(r.error)throw r.error;
        var d=r.data||{};
        if(!d.ok){b.disabled=false;b.textContent='✓ Fechar venda (baixa o estoque)';toast(d.error||'Não consegui fechar a venda',true);return}
        toast(d.already?'Esta venda já estava fechada':'Venda fechada! Estoque atualizado ✨');
        await loadOrders();await loadCatalog();
        closeModal();renderTab();
      }catch(e){b.disabled=false;b.textContent='✓ Fechar venda (baixa o estoque)';toast('Erro: '+errMsg(e),true)}
    };
    if($('ocancel'))$('ocancel').onclick=async function(){
      if(!confirm('Cancelar este pedido? O estoque não muda.'))return;
      var r=await sb.from('orders').update({status:'cancelada'}).eq('id',o.id).eq('status','pendente').select();
      if(r.error){toast('Erro: '+errMsg(r.error),true);return}
      if(!(r.data||[]).length){toast('Este pedido já não estava aguardando',true)}
      else toast('Pedido cancelado');
      await loadOrders();closeModal();renderTab();
    };
    if($('odel'))$('odel').onclick=async function(){
      if(!confirm('Excluir este pedido cancelado? Não dá para desfazer.'))return;
      var r=await sb.from('orders').delete().eq('id',o.id);
      if(r.error){toast('Erro: '+errMsg(r.error),true);return}
      toast('Pedido excluído');await loadOrders();closeModal();renderTab();
    };
  });
}

/* ================= PRODUTOS ================= */
function prodPriceTxt(p){
  if(p.promo_price!=null&&p.price!=null)return '<s style="color:var(--mut)">R$ '+brl(p.price)+'</s> <b style="color:var(--gold2)">R$ '+brl(p.promo_price)+'</b>';
  if(p.price!=null)return '<b style="color:var(--gold2)">R$ '+brl(p.price)+'</b>';
  return '<span style="color:var(--mut)">sem preço</span>';
}
function isLowStock(p){return p.active&&p.stock!=null&&p.stock<=2}
function prodsHtml(){
  return '<div class="sechead"><h2>Produtos <span style="font-size:13px;color:var(--mut);font-family:var(--fb);font-weight:400">'+S.prods.length+' cadastrados</span></h2>'+
  '<button class="btn solid sm" id="pnew">+ Novo</button></div>'+
  '<div class="prodfilters"><div class="field"><input id="pq" type="search" aria-label="Buscar produto" placeholder="Buscar produto…" value="'+esc(S.q)+'"></div>'+
  '<button type="button" class="chip" id="plow" aria-pressed="'+S.lowOnly+'" aria-controls="plist">Estoque baixo <span id="plow-count"></span></button></div>'+
  '<p id="plow-hint" class="plow-hint" hidden>Produtos visíveis na vitrine com até 2 unidades.</p>'+
  '<div id="plist"></div>';
}
function prodListHtml(){
  var q=S.q.trim().toLowerCase();
  var list=S.prods.filter(function(p){
    return (!S.lowOnly||isLowStock(p))&&(!q||(p.name+' '+(p.cor||'')+' '+banhoTxt(p.banho)).toLowerCase().indexOf(q)>-1);
  });
  if(S.lowOnly)list.sort(function(a,b){return a.stock-b.stock});
  return list.length?list.map(function(p){
    return '<div class="card"><div class="orow">'+
    '<span data-edit-p="'+p.id+'">'+thumbHtml(p.img)+'</span>'+
    '<div class="grow" data-edit-p="'+p.id+'"><div class="t1">'+esc(p.name)+(p.active?'':' <span class="pill cancelada">oculto</span>')+(p.sold_out?' <span class="pill pendente">esgotado</span>':'')+'</div>'+
    '<div class="t2">'+esc(catName(p.category_id))+clsTxt(p)+' · '+prodPriceTxt(p)+'</div>'+
    (p.wholesale_price!=null?'<div class="t2">Atacado: R$ '+brl(p.wholesale_price)+'</div>':'')+'</div>'+
    (Array.isArray(p.variant_stock)?'<button type="button" class="step vstock-total'+(p.stock<=2?' low':'')+'" data-edit-p="'+esc(p.id)+'" title="Editar estoque por variação"><b>'+p.stock+'</b> no total</button>':p.stock!=null?'<span class="step'+(p.stock<=2?' low':'')+'"><button data-st="-1" data-p="'+p.id+'" aria-label="Diminuir">−</button><b>'+p.stock+'</b><button data-st="1" data-p="'+p.id+'" aria-label="Aumentar">+</button></span>':'')+
    '<label class="sw" title="Mostrar na vitrine"><input type="checkbox" data-act="'+p.id+'"'+(p.active?' checked':'')+'><i></i></label>'+
    '</div></div>';
  }).join(''):'<div class="empty">'+(S.lowOnly?(q?'Nenhum produto com estoque baixo para essa busca.':'Nenhum produto com estoque baixo.'):'Nenhum produto encontrado.')+'</div>';
}
function wireProds(){
  $('pq').oninput=function(){S.q=this.value;renderProdList()};
  $('pnew').onclick=function(){prodEditor(null)};
  $('plow').onclick=function(){S.lowOnly=!S.lowOnly;renderProdList()};
  renderProdList();
}
function renderProdList(){
  $('plow').setAttribute('aria-pressed',String(S.lowOnly));
  $('plow-count').textContent=S.prods.filter(isLowStock).length;
  $('plow-hint').hidden=!S.lowOnly;
  $('plist').innerHTML=prodListHtml();
  document.querySelectorAll('[data-edit-p]').forEach(function(el){el.onclick=function(){prodEditor(el.getAttribute('data-edit-p'))}});
  document.querySelectorAll('[data-st]').forEach(function(b){b.onclick=async function(){
    var id=b.getAttribute('data-p'),d=+b.getAttribute('data-st');
    var p=null;S.prods.forEach(function(x){if(x.id===id)p=x});
    if(!p||p.stock==null||Array.isArray(p.variant_stock))return;
    var nv=Math.max(0,p.stock+d);
    if(nv===p.stock)return;
    p.stock=nv;renderProdList();
    if(S.lowOnly&&!isLowStock(p))$('plow').focus();
    var r=await sb.from('products').update({stock:nv,updated_at:new Date().toISOString()}).eq('id',id);
    if(r.error){toast('Erro ao salvar estoque',true);await loadCatalog();renderTab()}
  }});
  document.querySelectorAll('[data-act]').forEach(function(sw){sw.onchange=async function(){
    var id=sw.getAttribute('data-act');
    var r=await sb.from('products').update({active:sw.checked,updated_at:new Date().toISOString()}).eq('id',id);
    if(r.error){toast('Erro: '+errMsg(r.error),true);sw.checked=!sw.checked;return}
    var p=null;S.prods.forEach(function(x){if(x.id===id)p=x});if(p)p.active=sw.checked;
    if($('plist')){
      if(S.lowOnly){renderProdList();$('plow').focus()}
      else $('plow-count').textContent=S.prods.filter(isLowStock).length;
    }
    toast(sw.checked?'Produto visível na vitrine':'Produto oculto da vitrine');
  }});
}

/* editor de produto */
function prodEditor(id){
  var p=id?null:{id:null,category_id:S.cats[0]&&S.cats[0].id,name:'',description:'',price:null,promo_price:null,wholesale_price:null,stock:null,badge:'',availability:'Consulte disponibilidade',img:'',images:[],opts:[],cor:'',banho:'',featured:null,best:false,active:true,sold_out:false};
  if(id){S.prods.forEach(function(x){if(x.id===id)p=JSON.parse(JSON.stringify(x))})}
  if(!p){toast('Produto não encontrado',true);return}
  var enableVariants=S.sets.variant_stock_editor==='1';
  var managed=Array.isArray(p.variant_stock);
  var imgs=(p.images&&p.images.length?p.images.slice():[]);
  if(p.img&&imgs.indexOf(p.img)===-1)imgs.unshift(p.img);
  openModal(id?'Editar produto':'Novo produto',
  '<div class="field"><label>Fotos</label><div class="imggrid" id="pimgs"></div>'+
  '<div style="display:flex;gap:8px"><button class="btn ghost sm" id="paddimg">📷 Enviar fotos</button><button class="btn ghost sm" id="ppickmi">Fotos do site</button></div>'+
  '<input type="file" id="pfile" accept="image/*" multiple hidden></div>'+
  '<div class="field"><label>Nome *</label><input id="pn" value="'+esc(p.name)+'" maxlength="90"></div>'+
  '<div class="frow"><div class="field"><label>Categoria *</label><select id="pc">'+S.cats.map(function(c){return '<option value="'+esc(c.id)+'"'+(c.id===p.category_id?' selected':'')+'>'+esc(c.name)+'</option>'}).join('')+'</select></div>'+
  '<div class="field"><label>Selo (opcional)</label><input id="pb" value="'+esc(p.badge||'')+'" placeholder="Ex.: Várias cores" maxlength="40"></div></div>'+
  '<div class="frow"><div class="field"><label>Cor</label><input id="pcor" list="ilcores" value="'+esc(p.cor||'')+'" placeholder="Ex.: azul, verde, amarelo" maxlength="30">'+
  '<datalist id="ilcores"><option value="Azul"></option><option value="Verde"></option><option value="Amarelo"></option><option value="Vermelho"></option><option value="Rosa"></option><option value="Branco"></option><option value="Preto"></option></datalist></div>'+
  '<div class="field"><label>Banho</label><select id="pbanho"><option value=""'+(p.banho?'':' selected')+'>—</option><option value="dourado"'+(p.banho==='dourado'?' selected':'')+'>Dourado</option><option value="prata"'+(p.banho==='prata'?' selected':'')+'>Prata</option></select>'+
  '<div class="hint">A mesma cor pode ter banho dourado ou prata.</div></div></div>'+
  '<div class="frow"><div class="field"><label for="pp">Preço de varejo (R$)</label><input id="pp" inputmode="decimal" placeholder="0,00" value="'+(p.price!=null?brl(p.price):'')+'"></div>'+
  '<div class="field"><label for="ppr">Preço promocional (R$)</label><input id="ppr" inputmode="decimal" placeholder="0,00" value="'+(p.promo_price!=null?brl(p.promo_price):'')+'"></div></div>'+
  '<div class="field"><label for="pwh">Preço de atacado (R$)</label><input id="pwh" inputmode="decimal" placeholder="0,00" value="'+(p.wholesale_price!=null?brl(p.wholesale_price):'')+'" aria-describedby="pwhint"><div class="hint" id="pwhint">'+(S.sets.wholesale_cart_rule==='seis-por-grupo-v1'?'Opcional. A sacola aplica a partir de 6 peças do grupo. Rivieras contam à parte. Se faltar o valor, fica o preço de varejo ou promoção.':'Opcional. Só aparece no painel enquanto o atacado na sacola estiver desligado.')+'</div></div>'+
  '<div class="field"><label for="pcost">Custo por unidade (R$)</label><input id="pcost" inputmode="decimal" placeholder="Ex.: 12,50" aria-describedby="pcosthint"'+(id?' disabled':'')+'><div class="hint" id="pcosthint">'+(id?'Buscando custo…':'Opcional. Só administradores veem este valor.')+'</div></div>'+
  '<div class="frow"><div class="field"><label>Estoque</label><input id="pst" inputmode="numeric" placeholder="—" value="'+(p.stock!=null?p.stock:'')+'"><div class="hint">Vazio = sem controle de estoque</div></div>'+
  '<div class="field"><label>Disponibilidade (texto)</label><input id="pav" value="'+esc(p.availability||'')+'" maxlength="60"></div></div>'+
  '<div class="field"><label>Descrição</label><textarea id="pd" rows="3" maxlength="300">'+esc(p.description||'')+'</textarea></div>'+
  '<div class="field" id="pLegacyOpts"><label>Variações (letra, tamanho…)</label><div id="popts"></div><button class="btn ghost sm" id="paddopt">+ Adicionar variação</button></div>'+
  ((enableVariants||managed)?'<section class="vstock-card" aria-labelledby="pvar-title"><div class="vstock-intro"><h3 id="pvar-title">Estoque e fotos por variação</h3><p>Use para letras, cores ou combinações como “A / Dourado”.</p></div>'+
  '<label class="vstock-switch"><input type="checkbox" id="pUseVariants" '+(managed?'checked ':'')+((managed||!enableVariants)?'disabled':'')+'> Controlar estoque por variação</label>'+
  '<div id="pVariantPanel" hidden><p class="vstock-help">O cliente escolhe uma das opções abaixo. Se uma opção não tiver fotos, mostramos as fotos gerais do produto.</p>'+
  '<p class="vstock-help" id="pVariantLegacy" hidden>As opções antigas ficam guardadas, mas na vitrine passam a valer as opções daqui. O estoque geral antigo não será dividido automaticamente.</p>'+
  '<div class="vstock-rows" id="pVariantRows"></div><button class="btn ghost sm" type="button" id="pNewVariant">+ Adicionar opção</button>'+
  '<p class="vstock-summary" id="pVariantTotal" role="status"></p></div></section>':'')+
  '<div class="frow"><div class="field"><label>Destaque da home</label><select id="pft"><option value="">Não</option><option value="1"'+(p.featured===1?' selected':'')+'>Destaque 1</option><option value="2"'+(p.featured===2?' selected':'')+'>Destaque 2</option><option value="3"'+(p.featured===3?' selected':'')+'>Destaque 3</option></select></div>'+
  '<div class="field"><label>Vitrine</label><label style="display:flex;align-items:center;gap:10px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--ink);font-weight:600"><span class="sw"><input type="checkbox" id="pbest"'+(p.best?' checked':'')+'><i></i></span>Mais vendido</label>'+
  '<label style="display:flex;align-items:center;gap:10px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--ink);font-weight:600;margin-top:10px"><span class="sw"><input type="checkbox" id="pact"'+(p.active?' checked':'')+'><i></i></span>Visível na vitrine</label>'+
  '<label style="display:flex;align-items:center;gap:10px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--ink);font-weight:600;margin-top:10px"><span class="sw"><input type="checkbox" id="psold"'+(p.sold_out?' checked':'')+'><i></i></span>Esgotado</label>'+
  '<div class="hint" style="margin-top:2px">Peça esgotada aparece com o selo "Esgotado" na vitrine e não dá para colocar na sacola, mesmo tendo estoque. Para sumir com a peça da vitrine, use "Visível na vitrine".</div></div></div>'+
  '<button class="btn gold full" id="psave">'+(id?'Salvar alterações':'Cadastrar produto')+'</button>'+
  (id?'<div style="height:8px"></div><button class="btn danger full" id="pdel">Excluir produto</button>':''),
  function(){wireProdEditor(p,imgs)});
}
function renderOpts(p){
  var box=$('popts');
  box.innerHTML=p.opts.length?p.opts.map(function(o,x){
    return '<div class="optrow"><div class="frow">'+
    '<div class="field" style="margin:0"><input data-o-l="'+x+'" value="'+esc(o.l||'')+'" placeholder="Nome (ex.: Tamanho do aro)" maxlength="40"></div>'+
    '<div class="field" style="margin:0;max-width:118px"><select data-o-t="'+x+'"><option value="choices"'+(o.t==='choices'?' selected':'')+'>Lista</option><option value="letters"'+(o.t==='letters'?' selected':'')+'>Letra A-Z</option><option value="text"'+(o.t==='text'?' selected':'')+'>Texto livre</option></select></div></div>'+
    '<div class="frow" style="align-items:center"><div class="field" style="margin:0"><input data-o-c="'+x+'" value="'+esc((o.c||[]).join(', '))+'" placeholder="Opções, separadas por vírgula" '+(o.t==='choices'?'':'disabled')+'></div>'+
    '<label style="font-size:12.5px;font-weight:700;white-space:nowrap"><input type="checkbox" data-o-r="'+x+'"'+(o.req?' checked':'')+'> obrig.</label>'+
    '<button class="rm" data-o-x="'+x+'">Remover</button></div></div>';
  }).join(''):'<p style="font-size:12.5px;color:var(--mut);margin-bottom:8px">Sem variações: a peça vai direto para a sacola.</p>';
  box.querySelectorAll('[data-o-t]').forEach(function(s){s.onchange=function(){var x=+s.getAttribute('data-o-t');p.opts[x].t=s.value;renderOpts(p)}});
  box.querySelectorAll('[data-o-l]').forEach(function(i){i.oninput=function(){var x=+i.getAttribute('data-o-l');p.opts[x].l=i.value}});
  box.querySelectorAll('[data-o-c]').forEach(function(i){i.oninput=function(){var x=+i.getAttribute('data-o-c');p.opts[x].c=i.value.split(',').map(function(s){return s.trim()}).filter(Boolean)}});
  box.querySelectorAll('[data-o-r]').forEach(function(i){i.onchange=function(){var x=+i.getAttribute('data-o-r');p.opts[x].req=i.checked?1:0}});
  box.querySelectorAll('[data-o-x]').forEach(function(b){b.onclick=function(){var x=+b.getAttribute('data-o-x');p.opts.splice(x,1);renderOpts(p)}});
}
function renderImgs(imgs,tid){
  var box=$(tid||'pimgs');if(!box)return;
  box.innerHTML=imgs.length?imgs.map(function(k,x){
    return '<div class="imgcell'+(x===0?' capa':'')+'"><img src="'+imgSrc(k)+'" alt="">'+(x===0?'<span class="tag-capa">Capa</span>':'')+
    '<span class="acts">'+(x>0?'<button data-img-capa="'+x+'" title="Virar capa">★</button>':'')+'<button data-img-x="'+x+'" title="Remover">✕</button></span></div>';
  }).join(''):'<div class="empty" style="padding:18px;grid-column:1/-1">Nenhuma foto ainda</div>';
  box.querySelectorAll('[data-img-x]').forEach(function(b){b.onclick=function(){imgs.splice(+b.getAttribute('data-img-x'),1);renderImgs(imgs,tid)}});
  box.querySelectorAll('[data-img-capa]').forEach(function(b){b.onclick=function(){var x=+b.getAttribute('data-img-capa');var k=imgs.splice(x,1)[0];imgs.unshift(k);renderImgs(imgs,tid)}});
}
function wireProdEditor(p,imgs){
  var costInput=$('pcost'), costOriginal=null, variants=wireVariantEditor(p);
  if(p.id)(async function(){
    try{
      var r=await sb.from('product_costs').select('unit_cost').eq('product_id',p.id).maybeSingle();
      if(!costInput.isConnected)return;
      if(r.error)throw r.error;
      costOriginal=r.data?Number(r.data.unit_cost):null;
      costInput.value=costOriginal===null?'':brl(costOriginal);
      costInput.disabled=false;
      $('pcosthint').textContent='Opcional. Só administradores veem este valor.';
    }catch(e){if(costInput.isConnected)$('pcosthint').textContent='Não consegui carregar o custo. Feche e abra o produto para tentar novamente.'}
  })();
  renderImgs(imgs);renderOpts(p);
  $('paddopt').onclick=function(){p.opts.push({k:'var'+(p.opts.length+1),l:'',t:'choices',c:[],req:0});renderOpts(p)};
  $('ppickmi').onclick=function(){
    var keys=Object.keys(MI).filter(function(k){return k!=='logo'});
    openModal('Fotos do site','<p style="font-size:12.5px;color:var(--mut);margin-bottom:10px">Toque para adicionar uma foto que já está no site.</p><div class="mipick">'+keys.map(function(k){return '<button data-mi-pick="'+esc(k)+'" title="'+esc(k)+'"><img src="'+MI[k]+'" alt="'+esc(k)+'" loading="lazy"></button>'}).join('')+'</div>',function(){
      document.querySelectorAll('[data-mi-pick]').forEach(function(b){b.onclick=function(){imgs.push(b.getAttribute('data-mi-pick'));renderImgs(imgs);closeModal()}});
    },true);
  };
  $('paddimg').onclick=function(){$('pfile').click()};
  $('pfile').onchange=async function(){
    var files=Array.prototype.slice.call(this.files||[]);if(!files.length)return;
    toast('Enviando '+files.length+(files.length===1?' foto…':' fotos…'));
    for(var i=0;i<files.length;i++){
      try{var u=await uploadImage(files[i]);imgs.push(u);renderImgs(imgs)}
      catch(e){toast('Foto não enviada: '+errMsg(e),true)}
    }
    this.value='';
    toast('Fotos no ar ✨');
  };
  $('psave').onclick=async function(){
    var name=$('pn').value.trim();
    if(!name){toast('Dê um nome ao produto',true);return}
    var price=parseMoney($('pp').value),promo=parseMoney($('ppr').value),wholesale=parseWholesale($('pwh').value);
    if($('pwh').value.trim()&&wholesale==null){toast('Preço de atacado inválido. Use o formato 0,00.',true);return}
    var unitCost=parseWholesale(costInput.value), changeCost=!costInput.disabled&&unitCost!==costOriginal;
    if(!costInput.disabled&&costInput.value.trim()&&unitCost==null){toast('Custo inválido. Use o formato 0,00.',true);return}
    if($('pp').value.trim()&&price==null){toast('Preço inválido',true);return}
    if($('ppr').value.trim()&&promo==null){toast('Preço promocional inválido',true);return}
    if(promo!=null&&price==null){toast('Para promoção, preencha também o preço normal',true);return}
    if(promo!=null&&promo>=price){toast('A promoção precisa ser menor que o preço normal',true);return}
    var stv=$('pst').value.trim();var stock=stv===''?null:Math.max(0,parseInt(stv,10)||0);
    var variantRows=variants.collect();if(variantRows===false)return;
    var opts=p.opts.filter(function(o){return o.l&&o.l.trim()}).map(function(o,x){
      var oo={k:'opt'+x,l:o.l.trim(),t:o.t,req:o.req?1:0};
      if(o.t==='choices')oo.c=(o.c||[]).filter(Boolean);
      if(o.t==='text')oo.ph='Escreva aqui';
      return oo;
    });
    var feat=$('pft').value?+$('pft').value:null;
    var pid=p.id||slug(name)+'-'+Math.random().toString(36).slice(2,6);
    var row={id:pid,category_id:$('pc').value,name:name,description:$('pd').value.trim(),
      price:price,promo_price:promo,stock:stock,badge:$('pb').value.trim()||null,
      availability:$('pav').value.trim()||'Consulte disponibilidade',
      img:imgs[0]||'',images:imgs,opts:opts,cor:$('pcor').value.trim()||null,banho:$('pbanho').value||null,featured:feat,
      best:$('pbest').checked,active:$('pact').checked,sold_out:$('psold').checked,updated_at:new Date().toISOString()};
    var b=$('psave');b.disabled=true;b.textContent='Salvando…';
    try{
      var args={p_product:row,p_wholesale:wholesale};
      if(changeCost)args.p_unit_cost=unitCost;
      var operation=changeCost?'save_product_with_cost':'save_product_prices';
      if(variantRows){operation='save_product_with_variants';args.p_variants=variantRows;args.p_expected_updated_at=p.updated_at||null;args.p_change_cost=changeCost}
      var r=await sb.rpc(operation,args);
      if(r.error)throw r.error;
      toast(p.id?'Produto salvo ✨':'Produto cadastrado ✨');
      await loadCatalog();closeModal();renderTab();
    }catch(e){b.disabled=false;b.textContent='Salvar';toast('Erro ao salvar: '+errMsg(e),true)}
  };
  if($('pdel'))$('pdel').onclick=async function(){
    if(!confirm('Excluir "'+p.name+'"? Não dá para desfazer.'))return;
    var r=await sb.from('products').delete().eq('id',p.id);
    if(r.error){toast('Erro: '+errMsg(r.error),true);return}
    toast('Produto excluído');await loadCatalog();closeModal();renderTab();
  };
}

function wireVariantEditor(p){
  var control=$('pUseVariants');if(!control)return{collect:function(){return null}};
  var box=$('pVariantRows'), panel=$('pVariantPanel'), general=$('pst'), old=$('pLegacyOpts'), pending=0;
  var editing=S.sets.variant_stock_editor==='1';
  var rows=Array.isArray(p.variant_stock)?p.variant_stock.map(function(v){return{id:v.id,label:v.label,qty:String(v.qty),photos:(v.photos||[]).slice()}}):[];
  function validAmount(q){return /^(0|[1-9][0-9]{0,4})$/.test(q)}
  function summarize(){
    var complete=rows.length>0&&rows.every(function(row){return validAmount(row.qty)});
    var sum=rows.reduce(function(a,v){return a+(validAmount(v.qty)?Number(v.qty):0)},0);
    $('pVariantTotal').textContent=complete?'Estoque total: '+sum+(sum===1?' unidade':' unidades'):'Preencha o saldo de cada opção. Use 0 para esgotada.';
    general.value=complete?String(sum):'';
  }
  function add(){if(rows.length>=120){toast('Limite de 120 variações por produto.',true);return};rows.push({id:crypto.randomUUID(),label:'',qty:'',photos:[]});render();var f=box.querySelectorAll('[data-vlabel]');f[f.length-1].focus()}
  function render(){
    box.innerHTML=rows.map(function(v,i){
      var photos=v.photos.map(function(key,n){return '<div class="vstock-photo"><img src="'+esc(imgSrc(key))+'" alt="Foto '+(n+1)+'"><button type="button" data-vr-photo="'+n+'" aria-label="Remover foto '+(n+1)+'">×</button></div>'}).join('');
      return '<section class="vstock-row" data-vi="'+i+'" aria-label="Opção '+(i+1)+'"><div class="vstock-top"><div class="field"><label for="vlabel'+i+'">Opção</label><input id="vlabel'+i+'" data-vlabel maxlength="85" placeholder="Ex.: Letra A" value="'+esc(v.label)+'"></div>'+
        '<div class="field"><label for="vqty'+i+'">Quantidade</label><input id="vqty'+i+'" data-vqty inputmode="numeric" maxlength="5" placeholder="0" value="'+esc(v.qty)+'"></div></div>'+
        (photos?'<div class="vstock-photos">'+photos+'</div>':'<p class="vstock-muted">Sem fotos próprias. Usa as fotos gerais.</p>')+
        '<div class="vstock-actions"><button type="button" class="btn ghost sm" data-vphoto>Enviar fotos</button><button type="button" class="btn ghost sm" data-vcopy>Copiar fotos gerais</button><button type="button" class="btn danger sm" data-vremove>Remover opção</button><input type="file" data-vfile accept="image/*" multiple hidden></div></section>';
    }).join('');
    box.querySelectorAll('[data-vi]').forEach(function(node){
      var i=Number(node.dataset.vi),row=rows[i],file=node.querySelector('[data-vfile]');
      node.querySelector('[data-vlabel]').oninput=function(){row.label=this.value};
      node.querySelector('[data-vqty]').oninput=function(){row.qty=this.value;summarize()};
      node.querySelector('[data-vremove]').onclick=function(){if(pending)return;rows.splice(i,1);render();$('pNewVariant').focus()};
      node.querySelector('[data-vcopy]').onclick=function(){
        if(pending)return;
        var list=Array.from($('pimgs').querySelectorAll('.imgcell img')).map(function(x){var src=x.getAttribute('src');var k=Object.keys(MI).find(function(name){return MI[name]===src});return k||src}).filter(Boolean);
        if(!list.length){toast('Adicione fotos gerais primeiro.',true);return}
        row.photos=Array.from(new Set(row.photos.concat(list))).slice(0,6);render();
      };
      node.querySelectorAll('[data-vr-photo]').forEach(function(b){b.onclick=function(){if(pending)return;row.photos.splice(Number(b.dataset.vrPhoto),1);render()}});
      node.querySelector('[data-vphoto]').onclick=function(){if(!pending)file.click()};
      file.onchange=async function(){
        var batch=Array.from(this.files||[]).slice(0,6-row.photos.length);if(!batch.length){if(this.files.length)toast('Até 6 fotos por opção.',true);return}
        pending++;toast('Enviando fotos da opção…');
        for(var j=0;j<batch.length;j++){try{row.photos.push(await uploadImage(batch[j]))}catch(e){toast('Foto não enviada: '+errMsg(e),true)}}
        pending--;if(box.isConnected)render();
      };
    });
    if(!editing) box.querySelectorAll('input,button').forEach(function(el){el.disabled=true});
    summarize();
  }
  var generalBefore=general.value;
  function sync(){
    var on=control.checked;panel.hidden=!on;old.hidden=on;general.readOnly=on;
    $('pVariantLegacy').hidden=!p.opts.length;$('pNewVariant').disabled=!editing;
    if(on)render();else general.value=generalBefore;
  }
  control.onchange=function(){if(control.checked)generalBefore=general.value;if(control.checked&&!rows.length)add();sync()};$('pNewVariant').onclick=add;sync();
  return {collect:function(){
    if(!control.checked||!editing)return null;
    if(pending){toast('Aguarde o envio das fotos antes de salvar.',true);return false}
    if(!rows.length){toast('Adicione pelo menos uma opção.',true);return false}
    var names=new Set();
    for(var i=0;i<rows.length;i++){
      var v=rows[i],key=v.label.trim().toLocaleLowerCase('pt-BR');
      if(!key||names.has(key)||!validAmount(v.qty)){toast('Preencha nome único e quantidade em cada opção.',true);box.querySelectorAll(!key||names.has(key)?'[data-vlabel]':'[data-vqty]')[i].focus();return false}
      names.add(key);
    }
    return rows.map(function(v){return{id:v.id,label:v.label.trim(),qty:Number(v.qty),photos:v.photos}});
  }};
}

/* upload com redução de tamanho no aparelho */
function uploadImage(file){
  return new Promise(function(res,rej){
    var rd=new FileReader();
    rd.onerror=function(){rej(new Error('leitura falhou'))};
    rd.onload=function(){
      var im=new Image();
      im.onerror=function(){rej(new Error('imagem inválida'))};
      im.onload=async function(){
        try{
          var M=1200,w=im.width,h=im.height,sc=Math.min(1,M/Math.max(w,h));
          var cv=document.createElement('canvas');cv.width=Math.round(w*sc);cv.height=Math.round(h*sc);
          cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
          var blob=await new Promise(function(r2){cv.toBlob(r2,'image/jpeg',.85)});
          if(!blob)throw new Error('compressão falhou');
          var path='fotos/'+Date.now()+'-'+Math.random().toString(36).slice(2,7)+'.jpg';
          var up=await sb.storage.from('produtos').upload(path,blob,{contentType:'image/jpeg',upsert:false});
          if(up.error)throw up.error;
          var pu=sb.storage.from('produtos').getPublicUrl(path);
          res(pu.data.publicUrl);
        }catch(e){rej(e)}
      };
      im.src=rd.result;
    };
    rd.readAsDataURL(file);
  });
}

/* ================= BANNERS ================= */
function bansHtml(){
  return '<div class="sechead"><h2>Banners da home</h2><button class="btn solid sm" id="bnew">+ Novo</button></div>'+
  '<p style="font-size:12.5px;color:var(--mut);margin-bottom:14px">Eles rodam no topo da vitrine, em ordem. Toque para editar.</p>'+
  (S.bans.length?S.bans.map(function(b,x){
    return '<div class="card"><div class="orow">'+
    '<span data-edit-b="'+b.id+'">'+thumbHtml(b.img)+'</span>'+
    '<div class="grow" data-edit-b="'+b.id+'"><div class="t1">'+esc(b.title||'(sem título)')+(b.active?'':' <span class="pill cancelada">pausado</span>')+'</div>'+
    '<div class="t2">'+esc(b.tag||'')+'</div></div>'+
    '<span style="display:flex;flex-direction:column;gap:4px"><button data-mv="up" data-b="'+b.id+'" class="btn ghost sm" style="padding:4px 10px" '+(x===0?'disabled':'')+'>↑</button><button data-mv="down" data-b="'+b.id+'" class="btn ghost sm" style="padding:4px 10px" '+(x===S.bans.length-1?'disabled':'')+'>↓</button></span>'+
    '<label class="sw" title="Rodando"><input type="checkbox" data-bact="'+b.id+'"'+(b.active?' checked':'')+'><i></i></label>'+
    '</div></div>';
  }).join(''):'<div class="empty">Nenhum banner. Toque em + Novo.</div>');
}
function wireBans(){
  $('bnew').onclick=function(){banEditor(null)};
  document.querySelectorAll('[data-edit-b]').forEach(function(el){el.onclick=function(){banEditor(el.getAttribute('data-edit-b'))}});
  document.querySelectorAll('[data-bact]').forEach(function(sw){sw.onchange=async function(){
    var r=await sb.from('banners').update({active:sw.checked}).eq('id',sw.getAttribute('data-bact'));
    if(r.error){toast('Erro: '+errMsg(r.error),true);sw.checked=!sw.checked;return}
    S.bans.forEach(function(b){if(b.id===sw.getAttribute('data-bact'))b.active=sw.checked});
    toast(sw.checked?'Banner rodando na vitrine':'Banner pausado');renderTab();
  }});
  document.querySelectorAll('[data-mv]').forEach(function(b){b.onclick=async function(){
    var id=b.getAttribute('data-b'),dir=b.getAttribute('data-mv')==='up'?-1:1;
    var x=-1;S.bans.forEach(function(bb,i){if(bb.id===id)x=i});
    var y=x+dir;if(x<0||y<0||y>=S.bans.length)return;
    var A=S.bans[x],B=S.bans[y],original=A.sort;
    document.querySelectorAll('[data-mv]').forEach(function(el){el.disabled=true});
    var r1=await sb.from('banners').update({sort:B.sort}).eq('id',A.id);
    if(r1.error){toast('Erro ao reordenar',true);renderTab();return}
    var r2=await sb.from('banners').update({sort:original}).eq('id',B.id);
    if(r2.error){
      await sb.from('banners').update({sort:original}).eq('id',A.id);
      toast('Erro ao reordenar',true);
    }
    await loadCatalog();renderTab();
  }});
}
function banEditor(id){
  var b=id?null:{id:null,img:'hero',tag:'',title:'',sub:'',link:'',link_label:'Ver mais',active:true,sort:(S.bans.length?S.bans[S.bans.length-1].sort+1:0)};
  if(id){S.bans.forEach(function(x){if(x.id===id)b=JSON.parse(JSON.stringify(x))})}
  openModal(id?'Editar banner':'Novo banner',
  '<div class="field"><label>Imagem</label><div class="imggrid" style="grid-template-columns:1fr" id="bimg"></div>'+
  '<div style="display:flex;gap:8px"><button class="btn ghost sm" id="baddimg">📷 Enviar imagem</button><button class="btn ghost sm" id="bpickmi">Fotos do site</button></div>'+
  '<input type="file" id="bfile" accept="image/*" hidden><div class="hint">Imagens largas (paisagem) ficam melhores no topo.</div></div>'+
  '<div class="field"><label>Estilo do banner</label><select id="bdark"><option value="0">Champanhe · apoio acima do título</option><option value="1" '+(b.dark?'selected':'')+'>Marrom · apoio abaixo do título</option></select></div><div class="field"><label>Chamada pequena (tag)</label><input id="btag" value="'+esc(b.tag||'')+'" placeholder="Ex.: Novidades" maxlength="50"></div>'+
  '<div class="field"><label>Título *</label><input id="bti" value="'+esc(b.title||'')+'" maxlength="60"></div>'+
  '<div class="field"><label>Texto de apoio</label><textarea id="bsub" rows="2" maxlength="140">'+esc(b.sub||'')+'</textarea></div>'+
  '<div class="frow"><div class="field"><label>Link do botão</label><input id="bli" value="'+esc(b.link||'')+'" placeholder="/categorias/aneis/"></div>'+
  '<div class="field"><label>Texto do botão</label><input id="bll" value="'+esc(b.link_label||'')+'" maxlength="24"></div></div>'+
  '<button class="btn gold full" id="bsave">'+(id?'Salvar alterações':'Criar banner')+'</button>'+
  (id?'<div style="height:8px"></div><button class="btn danger full" id="bdel">Excluir banner</button>':''),
  function(){
    var cur=[b.img||''];
    renderImgs(cur,'bimg');
    window.__banImg=function(){return cur[0]||''};
    $('baddimg').onclick=function(){$('bfile').click()};
    $('bfile').onchange=async function(){
      var f=(this.files||[])[0];if(!f)return;
      toast('Enviando imagem…');
      try{cur[0]=await uploadImage(f);renderImgs(cur,'bimg');toast('Imagem no ar ✨')}catch(e){toast('Erro: '+errMsg(e),true)}
      this.value='';
    };
    $('bpickmi').onclick=function(){
      var keys=Object.keys(MI).filter(function(k){return k!=='logo'});
      openModal('Fotos do site','<div class="mipick">'+keys.map(function(k){return '<button data-mi-pick="'+esc(k)+'"><img src="'+MI[k]+'" alt="'+esc(k)+'" loading="lazy"></button>'}).join('')+'</div>',function(){
        document.querySelectorAll('[data-mi-pick]').forEach(function(bt){bt.onclick=function(){cur[0]=bt.getAttribute('data-mi-pick');renderImgs(cur,'bimg');closeModal()}});
      },true);
    };
    $('bsave').onclick=async function(){
      var title=$('bti').value.trim();
      if(!title){toast('Dê um título ao banner',true);return}
      if(!cur[0]){toast('Escolha uma imagem',true);return}
      try{if(!['http:','https:'].includes(new URL($('bli').value.trim(), 'https://imperiolucenacessorios.com.br/').protocol))throw Error()}catch(e){toast('Confira o link do botão',true);return}
      var row={dark:$('bdark').value==='1',img:cur[0]||'',tag:$('btag').value.trim(),title:title,sub:$('bsub').value.trim(),
        link:$('bli').value.trim(),link_label:$('bll').value.trim()||'Ver mais',active:b.active!==false};
      if(!id)row.sort=b.sort;
      if(id)row.id=b.id;
      var bt=$('bsave');bt.disabled=true;bt.textContent='Salvando…';
      var r=id?await sb.from('banners').update(row).eq('id',b.id):await sb.from('banners').insert(row);
      if(r.error){bt.disabled=false;bt.textContent='Salvar';toast('Erro: '+errMsg(r.error),true);return}
      toast('Banner salvo ✨');await loadCatalog();closeModal();renderTab();
    };
    if($('bdel'))$('bdel').onclick=async function(){
      if(!confirm('Excluir este banner?'))return;
      var r=await sb.from('banners').delete().eq('id',b.id);
      if(r.error){toast('Erro: '+errMsg(r.error),true);return}
      toast('Banner excluído');await loadCatalog();closeModal();renderTab();
    };
  });
}

/* ================= CATEGORIAS ================= */
function catsHtml(){
  return '<div class="sechead"><h2>Categorias</h2><button class="btn solid sm" id="cnew">+ Nova</button></div>'+
  '<p style="font-size:12.5px;color:var(--mut);margin-bottom:14px">Aparecem no menu da vitrine, nesta ordem.</p>'+
  S.cats.map(function(c,x){
    var n=S.prods.filter(function(p){return p.category_id===c.id}).length;
    return '<div class="card"><div class="orow">'+
    '<span data-edit-c="'+c.id+'">'+thumbHtml(c.img)+'</span>'+
    '<div class="grow" data-edit-c="'+c.id+'"><div class="t1">'+esc(c.name)+'</div><div class="t2">'+esc(c.sub||'')+' · '+n+(n===1?' produto':' produtos')+'</div></div>'+
    '<span style="display:flex;flex-direction:column;gap:4px"><button data-mv="up" data-c="'+c.id+'" class="btn ghost sm" style="padding:4px 10px" '+(x===0?'disabled':'')+'>↑</button><button data-mv="down" data-c="'+c.id+'" class="btn ghost sm" style="padding:4px 10px" '+(x===S.cats.length-1?'disabled':'')+'>↓</button></span>'+
    '</div></div>';
  }).join('');
}
function wireCats(){
  $('cnew').onclick=function(){catEditor(null)};
  document.querySelectorAll('[data-edit-c]').forEach(function(el){el.onclick=function(){catEditor(el.getAttribute('data-edit-c'))}});
  document.querySelectorAll('[data-mv]').forEach(function(b){b.onclick=async function(){
    var id=b.getAttribute('data-c'),dir=b.getAttribute('data-mv')==='up'?-1:1;
    var x=-1;S.cats.forEach(function(cc,i){if(cc.id===id)x=i});
    var y=x+dir;if(x<0||y<0||y>=S.cats.length)return;
    var A=S.cats[x],B=S.cats[y];
    var r1=await sb.from('categories').update({sort:B.sort}).eq('id',A.id);
    var r2=await sb.from('categories').update({sort:A.sort}).eq('id',B.id);
    if(r1.error||r2.error){toast('Erro ao reordenar',true);return}
    await loadCatalog();renderTab();
  }});
}
function catEditor(id){
  var c=id?null:{id:null,name:'',sub:'',img:'',sort:(S.cats.length?S.cats[S.cats.length-1].sort+1:0)};
  if(id){S.cats.forEach(function(x){if(x.id===id)c=JSON.parse(JSON.stringify(x))})}
  openModal(id?'Editar categoria':'Nova categoria',
  '<div class="field"><label>Imagem de capa</label><div class="imggrid" style="grid-template-columns:1fr" id="cimg"></div>'+
  '<button class="btn ghost sm" id="cpickmi">Escolher foto do site</button></div>'+
  '<div class="field"><label>Nome *</label><input id="cn" value="'+esc(c.name||'')+'" maxlength="30"></div>'+
  '<div class="field"><label>Descrição curta</label><input id="cs" value="'+esc(c.sub||'')+'" placeholder="Ex.: do delicado ao statement" maxlength="60"></div>'+
  '<button class="btn gold full" id="csave">'+(id?'Salvar alterações':'Criar categoria')+'</button>'+
  (id?'<div style="height:8px"></div><button class="btn danger full" id="cdel">Excluir categoria</button>':''),
  function(){
    var cur=[c.img||''];
    renderImgs(cur,'cimg');
    $('cpickmi').onclick=function(){
      var keys=Object.keys(MI).filter(function(k){return k!=='logo'});
      openModal('Fotos do site','<div class="mipick">'+keys.map(function(k){return '<button data-mi-pick="'+esc(k)+'"><img src="'+MI[k]+'" alt="'+esc(k)+'" loading="lazy"></button>'}).join('')+'</div>',function(){
        document.querySelectorAll('[data-mi-pick]').forEach(function(bt){bt.onclick=function(){cur[0]=bt.getAttribute('data-mi-pick');renderImgs(cur,'cimg');closeModal()}});
      },true);
    };
    $('csave').onclick=async function(){
      var name=$('cn').value.trim();
      if(!name){toast('Dê um nome à categoria',true);return}
      var row={name:name,sub:$('cs').value.trim(),img:cur[0]||''};
      var r;
      if(id){r=await sb.from('categories').update(row).eq('id',c.id)}
      else{var nid=slug(name);if(S.cats.some(function(x){return x.id===nid}))nid=nid+'-'+Math.random().toString(36).slice(2,5);row.id=nid;row.sort=c.sort;r=await sb.from('categories').insert(row)}
      if(r.error){toast('Erro: '+errMsg(r.error),true);return}
      toast('Categoria salva ✨');await loadCatalog();closeModal();renderTab();
    };
    if($('cdel'))$('cdel').onclick=async function(){
      var n=S.prods.filter(function(p){return p.category_id===c.id}).length;
      if(n){toast('Mova os '+n+' produtos desta categoria antes de excluir',true);return}
      if(!confirm('Excluir a categoria "'+c.name+'"?'))return;
      var r=await sb.from('categories').delete().eq('id',c.id);
      if(r.error){toast('Erro: '+errMsg(r.error),true);return}
      toast('Categoria excluída');await loadCatalog();closeModal();renderTab();
    };
  });
}

/* ================= LOJA / CONFIG ================= */
function shopHtml(){
  var st=S.sets;
  return '<div class="sechead"><h2>Minha loja</h2></div>'+
  '<div class="card"><div class="field"><label>WhatsApp que recebe os pedidos *</label>'+
  '<input id="swa" inputmode="numeric" value="'+esc(st.whatsapp||'')+'" placeholder="55819...">'+
  '<div class="hint">Com DDI e DDD, só números. Os pedidos da vitrine chegam neste WhatsApp.</div></div>'+
  '<div class="field"><label>Instagram (link)</label><input id="sig" value="'+esc(st.instagram||'')+'" placeholder="https://instagram.com/..."></div>'+
  '<div class="field"><label>Modo prévia (demonstração)</label>'+
  '<label style="display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600;text-transform:none;letter-spacing:0;color:var(--ink)"><span class="sw"><input type="checkbox" id="sprev"'+(st.preview_mode!=='0'?' checked':'')+'><i></i></span>Site em modo prévia</label>'+
  '<div class="hint">Ligado: visitantes não enviam pedidos nem dados (só você, logado como admin, testa). Desligue quando a loja for ativada com o WhatsApp oficial.</div></div>'+
  '<div class="field"><label>Seções da home</label>'+
  '<label style="display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600;text-transform:none;letter-spacing:0;color:var(--ink);margin-bottom:10px"><span class="sw"><input type="checkbox" id="ssf"'+(st.show_featured!=='0'?' checked':'')+'><i></i></span>Mostrar "Destaques da vitrine"</label>'+
  '<label style="display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600;text-transform:none;letter-spacing:0;color:var(--ink)"><span class="sw"><input type="checkbox" id="ssb"'+(st.show_best!=='0'?' checked':'')+'><i></i></span>Mostrar "Mais vendidos"</label></div>'+
  '<button class="btn gold full" id="ssave">Salvar configurações</button></div>'+
  '<div class="card"><h3 style="font-size:16px;margin-bottom:10px">Minha conta</h3>'+
  '<div class="t2" style="margin-bottom:12px">Logada como <b>'+esc(S.session.user.email||'')+'</b></div>'+
  '<div class="frow"><div class="field"><label>Nova senha</label><input id="snw" type="password" autocomplete="new-password" minlength="6"></div>'+
  '<div class="field"><label>Repetir senha</label><input id="snw2" type="password" autocomplete="new-password"></div></div>'+
  '<button class="btn ghost full" id="spw">Trocar senha</button></div>'+
  '<div class="card"><button class="btn danger full" id="sout">Sair do painel</button></div>';
}
function wireShop(){
  $('ssave').onclick=async function(){
    var wa=$('swa').value.replace(/\D/g,'');
    if(wa.length<12){toast('WhatsApp incompleto (use DDI+DDD+número)',true);return}
    var rows=[{key:'whatsapp',value:wa},{key:'instagram',value:$('sig').value.trim()},
      {key:'preview_mode',value:$('sprev').checked?'1':'0'},
      {key:'show_featured',value:$('ssf').checked?'1':'0'},{key:'show_best',value:$('ssb').checked?'1':'0'}];
    var r=await sb.from('settings').upsert(rows);
    if(r.error){toast('Erro: '+errMsg(r.error),true);return}
    toast('Configurações salvas ✨');await loadCatalog();
  };
  $('spw').onclick=async function(){
    var a=$('snw').value,b=$('snw2').value;
    if(a.length<6){toast('A senha precisa de ao menos 6 caracteres',true);return}
    if(a!==b){toast('As senhas não coincidem',true);return}
    var r=await sb.auth.updateUser({password:a});
    if(r.error){toast('Erro: '+errMsg(r.error),true);return}
    $('snw').value='';$('snw2').value='';toast('Senha trocada com sucesso');
  };
  $('sout').onclick=async function(){await doLogout();toast('Você saiu do painel')};
}

/* ---------- modal ---------- */
function openModal(title,body,wire,stacked){
  var m=$('modal');
  var html='<div class="mscrim" data-mx></div><div class="mbox"><div class="mhead"><h3>'+title+'</h3><button class="mx" data-mx aria-label="Fechar">✕</button></div><div class="mbody">'+body+'</div></div>';
  if(stacked){var w=document.createElement('div');w.id='modal2';w.innerHTML=html;w.children[1].style.zIndex=53;w.children[0].style.zIndex=52;document.body.appendChild(w);
    w.querySelectorAll('[data-mx]').forEach(function(b){b.onclick=function(){w.remove()}});wire&&wire();return}
  m.innerHTML=html;
  m.querySelectorAll('[data-mx]').forEach(function(b){b.onclick=closeModal});
  wire&&wire();
}
function closeModal(){$('modal').innerHTML='';var w=$('modal2');if(w)w.remove()}

/* ---------- aviso de pedido novo (confere o banco a cada 30 s) ---------- */
var knownPending=null;
async function pollOrders(){
  if(!S.session)return;
  try{
    var r=await sb.from('orders').select('id,customer,status').eq('status','pendente');
    if(r.error)return;
    var rows=r.data||[];
    var ids=rows.map(function(o){return o.id});
    if(knownPending===null){
      knownPending=S.orders.filter(function(o){return o.status==='pendente'}).map(function(o){return o.id});
      ids.forEach(function(i){if(knownPending.indexOf(i)===-1)knownPending.push(i)});
      return;
    }
    var fresh=rows.filter(function(o){return knownPending.indexOf(o.id)===-1});
    knownPending=ids;
    if(!fresh.length)return;
    var nm=(fresh[0].customer&&fresh[0].customer.name)||'Uma cliente';
    toast(fresh.length===1?'Pedido novo de '+nm+' \uD83D\uDECD\uFE0F':fresh.length+' pedidos novos \uD83D\uDECD\uFE0F');
    if(S.tab==='pedidos'&&!$('modal').innerHTML){await loadOrders();var v=$('view');if(v){v.innerHTML=ordersHtml();wireOrders()}}
    refreshBadge();
  }catch(e){}
}
setInterval(pollOrders,30000);

boot();
})();
