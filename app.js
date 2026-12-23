/* Lógica compartilhada: navbar, sacola, detalhe da peça, toast, animações de entrada. */
function ILAppBoot(){
"use strict";
var IL=window.IL,MI=window.MI||{};
var CATS=IL.CATS,ITEMS=IL.ITEMS,WA=IL.WA;
function byId(id){for(var i=0;i<ITEMS.length;i++)if(ITEMS[i].id===id)return ITEMS[i]}
function catOf(i){for(var j=0;j<CATS.length;j++)if(CATS[j].id===i.c)return CATS[j];return CATS[0]}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function $(i){return document.getElementById(i)}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
window.ILU={byId:byId,catOf:catOf,esc:esc,$:$,reduce:reduce};
function brl(v){return (Math.round(v*100)/100).toFixed(2).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'.')}
window.ILU.brl=brl;
function priceHtml(i){
  if(i.promo!=null&&i.price!=null)return '<span class="prw"><s>R$ '+brl(i.price)+'</s><b>R$ '+brl(i.promo)+'</b></span>';
  if(i.price!=null)return '<span class="prw"><b>R$ '+brl(i.price)+'</b></span>';
  return '';
}
window.ILU.priceHtml=priceHtml;
function inStock(i){return i.stock!==0&&!i.sold_out}
window.ILU.inStock=inStock;

function paintImgs(root){(root||document).querySelectorAll('img[data-mi]').forEach(function(im){var k=im.getAttribute('data-mi')||'';var s=k.indexOf('http')===0?k:MI[k];if(s&&im.getAttribute('src')!==s)im.src=s})}
window.ILU.paintImgs=paintImgs;

/* card de produto (usado na home e nas páginas de categoria) */
window.ILU.card=function(i){
  var esg=i.stock===0||i.sold_out;
  return '<article class="pc rv" data-id="'+i.id+'">'+(i.b?'<span class="badge">'+esc(i.b)+'</span>':'')+
  '<button class="ph" data-open="'+i.id+'" aria-label="Ver detalhes de '+esc(i.n)+'"><img data-mi="'+i.img+'" alt="'+esc(i.n)+'" loading="lazy" width="600" height="600"></button>'+
  '<div class="bd"><button class="nm" data-open="'+i.id+'">'+esc(i.n)+'</button><p>'+esc(i.d)+'</p><div class="ft">'+
  (esg?'<span class="av esgotado">Esgotado</span>':(priceHtml(i)||'<span class="av">'+esc(i.av||'Consulte a loja')+'</span>'))+
  (esg?'':'<button class="add" data-add="'+i.id+'">Quero esta</button>')+'</div></div></article>';
};

/* navbar: categorias e acesso ao catálogo completo */
var nav=$('nav');
if(nav){
  var curCat=window.ILRoutes.currentCategory();
  function navLink(label,href,active){
    return '<a href="'+esc(href)+'"'+(active?' class="on" aria-current="page"':'')+'>'+esc(label)+'</a>';
  }
  nav.innerHTML=navLink('Início','/',location.pathname==='/')+
    navLink('Todos os produtos','/produtos/',location.pathname==='/produtos/')+
    navLink('Categorias','/categorias/',location.pathname==='/categorias/'&&!curCat)+
    CATS.map(function(c){
      return navLink(c.n,window.ILRoutes.category(c.id),c.id===curCat);
    }).join('');
}

/* ===== seleção (sacola) — itens guardam variações: {chave:{id,q,v}} ===== */
var items={};try{items=JSON.parse(localStorage.getItem('il_cart')||'{}')||{}}catch(e){items={}}
(function(){ /* migra o formato antigo {id:quantidade} */
  var fixed={},ch=false;
  Object.keys(items).forEach(function(k){
    var e=items[k];
    if(typeof e==='number'){ch=true;if(byId(k))fixed[k]={id:k,q:e,v:''}}
    else if(e&&byId(e.id))fixed[k]={id:e.id,q:e.q||1,v:e.v||'',vid:e.vid||null};
    else ch=true;
  });
  if(ch){items=fixed;try{localStorage.setItem('il_cart',JSON.stringify(items))}catch(e){}}
})();
function save(){try{localStorage.setItem('il_cart',JSON.stringify(items))}catch(e){}invalidateCheckout();render()}
/* Sem WhatsApp confirmado ou catálogo disponível, não registre pedidos. */
var GATED=!WA||(IL.PREVIEW&&!IL.ADMIN);
var WHOLESALE_RULE='seis-por-grupo-v1';
var wholesaleActive=!!(!GATED&&IL.SET&&IL.SET.wholesale_cart_rule===WHOLESALE_RULE);
(function(){
  var header=$('hd');
  if(!header||IL.PREVIEW||!wholesaleActive||IL.SET.wholesale_notice_rule!==WHOLESALE_RULE)return;
  var notice=document.createElement('div');notice.className='store-announcement';notice.setAttribute('role','region');notice.setAttribute('aria-label','Aviso da loja');
  notice.textContent='Atacado a partir de 6 peças comuns, em itens selecionados';
  header.prepend(notice);
  function resize(){document.documentElement.style.setProperty('--store-announcement-height',notice.getBoundingClientRect().height+'px')}
  resize();if(window.ResizeObserver)new ResizeObserver(resize).observe(notice);else window.addEventListener('resize',resize);
})();
document.body.classList.toggle('il-gated',GATED);
if(GATED){
  var bn=document.querySelector('#bag .bnote');
  if(bn)bn.textContent='O envio pelo WhatsApp está temporariamente indisponível. Você ainda pode montar sua sacola.';
  if($('send')){$('send').textContent='Envio indisponível';$('send').disabled=true}
}
function count(){var n=0;for(var k in items)n+=items[k].q;return n}
function managedVariant(product,id){return product&&product.variants&&product.variants.find(function(row){return row.id===id})}
function variantLimit(product,id){
  if(product.variants){var v=managedVariant(product,id);return v?v.qty:0}
  return id?0:product.stock;
}
function selectedPhotos(product,variant){
  var keys=variant&&Array.isArray(variant.photos)&&variant.photos.filter(function(p){return typeof p==='string'&&(Object.prototype.hasOwnProperty.call(MI,p)||(/^https:\/\//.test(p)&&window.ILSB&&p.indexOf(window.ILSB.url+'/storage/v1/object/public/produtos/fotos/')===0))});
  if(keys&&keys.length)return keys;
  return Array.from(new Set([product.img].concat(product.images||[]).filter(Boolean)));
}
/* tira da sacola peça que ficou indisponível depois de salva no aparelho (esgotada ou sem estoque) */
function purgeUnavailable(){
  var removed=false,used=Object.create(null);
  Object.keys(items).forEach(function(k){
    var e=items[k],it=byId(e.id);
    if(!it||it.sold_out||!Number.isSafeInteger(e.q)||e.q<1){delete items[k];removed=true;return}
    var limit=variantLimit(it,e.vid),group=JSON.stringify([e.id,e.vid||null]);
    if(limit!=null){var remaining=limit-(used[group]||0);if(remaining<1){delete items[k];removed=true;return}
      if(e.q>remaining){e.q=remaining;removed=true}}
    used[group]=(used[group]||0)+e.q;
    var picked=managedVariant(it,e.vid);if(picked&&e.v!==picked.label){e.v=picked.label;removed=true}
  });
  if(removed){try{localStorage.setItem('il_cart',JSON.stringify(items))}catch(e){}invalidateCheckout();render();toast('Atualizamos sua sacola: uma peça ficou indisponível')}
  return !removed
}
var foot=document.querySelector('footer');
if('IntersectionObserver' in window&&foot){new IntersectionObserver(function(es){es.forEach(function(e){var f=$('fab');if(f)f.classList.toggle('hide',e.isIntersecting)})},{rootMargin:'0px 0px -10% 0px'}).observe(foot)}
var toastT;function toast(t){var el=$('toast');if(!el)return;$('toastT').textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(function(){el.classList.remove('on')},2200)}
var cartSummary, cartSubtotalCents=null, wholesaleBox, wholesaleRetry;
var priceState={key:null,status:'idle',value:null}, priceSequence=0, priceTimer, priceRequest, orderBusy=false;
if($('bl')){
  cartSummary=document.createElement('div');cartSummary.className='cart-summary';
  cartSummary.setAttribute('role','status');$('bl').after(cartSummary);
  if(wholesaleActive){
    wholesaleBox=document.createElement('section');wholesaleBox.className='wholesale-box';wholesaleBox.hidden=true;
    wholesaleBox.setAttribute('aria-label','Preços de atacado');
    wholesaleBox.innerHTML='<strong>Atacado na sacola</strong><p id="wholesaleRule"></p><div id="wholesaleAverage" class="wholesale-average" hidden><span>Média por peça no atacado</span><strong></strong><small>Somamos os preços de atacado pelas quantidades. A média é informativa.</small></div><p id="wholesaleQuoteStatus" role="status"></p><button id="wholesaleRetry" type="button" hidden>Recalcular preços</button>';
    $('bl').before(wholesaleBox);wholesaleRetry=$('wholesaleRetry');wholesaleRetry.onclick=function(){checkWholesalePrices(true)};
  }
}
function cartUnitCents(product){
  var value=product.promo!=null?product.promo:product.price;
  return typeof value==='number'&&Number.isFinite(value)&&value>=0?Math.round(value*100):null;
}
function checkoutCart(keys){
  return keys.map(function(key){
    var entry=items[key],line={product_id:entry.id,qty:entry.q,variant:entry.v||''};
    if(entry.vid)line.variant_id=entry.vid;return line;
  });
}
function priceKey(cart){return JSON.stringify(cart)}
function updateOrderButton(){
  if($('send'))$('send').disabled=GATED||orderBusy||(wholesaleActive&&count()>0&&(priceState.status!=='ready'||priceState.key!==priceKey(checkoutCart(Object.keys(items).sort()))));
}
function checkWholesalePrices(force){
  if(!wholesaleActive||!$('bag')||!$('bag').classList.contains('on'))return;
  var cart=checkoutCart(Object.keys(items).sort());
  var key=priceKey(cart);
  if(!cart.length){
    priceSequence++;clearTimeout(priceTimer);if(priceRequest)priceRequest.abort();
    priceState={key:key,status:'idle',value:null};return;
  }
  if(!force&&priceState.key===key)return;
  var sequence=++priceSequence;
  clearTimeout(priceTimer);if(priceRequest)priceRequest.abort();
  priceState={key:key,status:'loading',value:null};
  if(force)render(true);
  priceTimer=setTimeout(async function(){
    var controller=new AbortController();priceRequest=controller;
    var timeout=setTimeout(function(){controller.abort()},9000);
    try{
      if(!window.ILDB)throw Error();
      var result=await window.ILDB.rpc('quote_wholesale_cart',{p_items:cart}).abortSignal(controller.signal);
      if(sequence!==priceSequence)return;
      var quote=result.data;
      if(result.error||!quote||quote.enabled!==true||!Array.isArray(quote.snapshot)||!Array.isArray(quote.items)||
        quote.snapshot.length!==cart.length||quote.items.length!==cart.length||!quote.items.every(function(line,i){
          return line.product_id===cart[i].product_id&&line.qty===cart[i].qty&&
            (line.variant_id||null)===(cart[i].variant_id||null)&&
            (line.price===null||typeof line.price==='number'&&Number.isFinite(line.price)&&line.price>=0);
        }))throw Error();
      priceState={key:key,status:'ready',value:quote};
    }catch(e){if(sequence===priceSequence)priceState={key:key,status:'error',value:null}}
    finally{clearTimeout(timeout);if(priceRequest===controller)priceRequest=null;if(sequence===priceSequence)render(true)}
  },125);
}
function render(quoteOnly){
  if(!quoteOnly)checkWholesalePrices(false);
  var n=count();
  if($('cartN')){$('cartN').textContent=n;$('cartN').classList.toggle('on',n>0)}
  if($('fabN'))$('fabN').textContent=n+(n===1?' item':' itens');
  var fab=$('fab');if(fab)fab.classList.toggle('on',n>0&&!$('bag').classList.contains('on'));
  var ids=Object.keys(items), subtotalCents=0, allPriced=true, quoted=Object.create(null);
  var sorted=ids.slice().sort(), currentKey=priceKey(checkoutCart(sorted));
  var quote=wholesaleActive&&priceState.key===currentKey&&priceState.status==='ready'?priceState.value:null;
  if(quote)sorted.forEach(function(key,i){quoted[key]=quote.items[i]});
  if(wholesaleBox){
    wholesaleBox.hidden=!ids.length;
    $('wholesaleRule').textContent=quote
      ? 'Peças comuns: '+Math.min(6,quote.common_qty)+'/6 · Rivieras: '+Math.min(6,quote.riviera_qty)+'/6. Vale nos itens com preço de atacado cadastrado; se a promoção for menor, ela continua.'
      : 'O atacado entra a partir de 6 peças comuns ou 6 Rivieras. Os grupos contam separadamente.';
    var average=$('wholesaleAverage');
    average.hidden=!quote||!quote.wholesale_qty||quote.wholesale_average==null;
    if(!average.hidden)average.querySelector('strong').textContent='R$ '+brl(quote.wholesale_average);
    $('wholesaleQuoteStatus').textContent=quote?'':(priceState.status==='error'?'Não conseguimos atualizar os preços. Recalcule antes de registrar.':'Calculando preços da sacola…');
    wholesaleRetry.hidden=priceState.status!=='error';
  }
  var priorButton=quoteOnly&&$('bl')&&$('bl').contains(document.activeElement)&&document.activeElement.closest('[data-q]');
  if($('bl'))$('bl').innerHTML=ids.length?ids.map(function(k){
    var e=items[k],i=byId(e.id),offer=quoted[k],pic=selectedPhotos(i,managedVariant(i,e.vid))[0];
    var cents=wholesaleActive?(offer&&offer.price!=null?Math.round(offer.price*100):null):cartUnitCents(i);
    if(cents==null)allPriced=false;else subtotalCents+=cents*e.q;
    var unit=wholesaleActive&&!offer?'Preço em atualização':(cents==null?'Preço a confirmar':'R$ '+brl(cents/100)+' por peça');
    if(offer&&offer.price_mode==='atacado')unit='<span class="wholesale-tag">Atacado</span> '+unit;
    return '<div class="ci"><div class="im">'+(pic?'<img data-mi="'+esc(pic)+'" alt="">':'')+'</div><div style="flex:1"><div class="cn">'+esc(i.n)+'</div>'+(e.v?'<div class="cv">'+esc(e.v)+'</div>':'')+'<div class="cp">'+unit+'</div>'+'<div class="q"><button data-q="-1" data-id="'+esc(k)+'" aria-label="Menos">−</button><span>'+e.q+'</span><button data-q="1" data-id="'+esc(k)+'" aria-label="Mais">+</button></div></div></div>';
  }).join(''):'<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg><div>Sua sacola está vazia</div>Toque em “Quero esta” nas peças para adicionar à sacola</div>';
  if(cartSummary){
    cartSubtotalCents=ids.length&&allPriced?subtotalCents:null;
    cartSummary.hidden=!ids.length;
    cartSummary.innerHTML=ids.length?'<span>Subtotal das peças</span><strong>'+(wholesaleActive&&!quote?'Em atualização':allPriced?'R$ '+brl(subtotalCents/100):'A confirmar')+'</strong>':'';
  }
  if(freight)freight.refreshTotal();
  paintImgs($('bl'));
  if(priorButton){
    var restored=Array.from($('bl').querySelectorAll('[data-q]')).find(function(button){return button.dataset.q===priorButton.dataset.q&&button.dataset.id===priorButton.dataset.id});
    if(restored)restored.focus({preventScroll:true});
  }
  if(wholesaleActive)updateOrderButton();
}

/* ===== foco preso em painéis (sacola e detalhe) + Esc ===== */
var trapEl=null,trapReturn=null;
function focusables(el){return Array.prototype.slice.call(el.querySelectorAll('a[href],button:not([disabled]),input,textarea,select,[tabindex]:not([tabindex="-1"])')).filter(function(n){return n.offsetParent!==null||n===document.activeElement})}
function openTrap(el,first){trapEl=el;trapReturn=document.activeElement;var f=focusables(el);(first||f[0]||el).focus&&((first||f[0]||el).focus())}
function closeTrap(){if(trapReturn&&trapReturn.focus)try{trapReturn.focus()}catch(e){}trapEl=null;trapReturn=null}
document.addEventListener('keydown',function(e){
  if(!trapEl)return;
  if(e.key==='Escape'){e.preventDefault();if($('pdetail').classList.contains('on'))closeDetail();else openBag(false);return}
  if(e.key!=='Tab')return;
  var f=focusables(trapEl);if(!f.length)return;
  var i=f.indexOf(document.activeElement);
  if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus()}
  else if(!e.shiftKey&&(i===f.length-1||i===-1)){e.preventDefault();f[0].focus()}
});

function openBag(o){
  if(o)purgeUnavailable();
  $('bag').classList.toggle('on',o);$('scrim').classList.toggle('on',o);render();
  if(o)openTrap($('bag'),$('bagx'));else if(!$('pdetail').classList.contains('on'))closeTrap();
}
if($('bagbtn'))$('bagbtn').onclick=function(){openBag(true)};
if($('vbag'))$('vbag').onclick=function(){openBag(true)};
if($('bagx'))$('bagx').onclick=function(){openBag(false)};
if($('scrim'))$('scrim').onclick=function(){openBag(false)};
if($('fabgo'))$('fabgo').onclick=function(){openBag(true)};

function flyTo(btn){
  if(!window.gsap||reduce)return;
  var host=btn.closest('[data-id]')||btn.closest('.pdetail');var im=host&&host.querySelector('img');if(!im||!im.src)return;
  var r=im.getBoundingClientRect(),t=$('bagbtn').getBoundingClientRect();
  var f=document.createElement('div');f.className='fly';f.innerHTML='<img alt="">';f.firstChild.src=im.src;document.body.appendChild(f);
  gsap.set(f,{x:r.left+r.width/2-30,y:r.top+r.height/2-30,scale:r.width>120?1.6:1});
  gsap.to(f,{x:t.left+t.width/2-30,y:t.top+30,scale:.35,rotate:10,opacity:.4,duration:.8,ease:'power3.inOut',onComplete:function(){f.remove()}});
}
function bump(){var nb=$('cartN');if(nb){nb.classList.remove('bump');void nb.offsetWidth;nb.classList.add('bump')}}
function addKey(id,v,vid){var it=byId(id);
  if(!it||it.sold_out){toast('Peça esgotada no momento');return false}
  var capacity=variantLimit(it,vid);
  if(capacity!=null){var cur=0;Object.keys(items).forEach(function(k){if(items[k].id===id&&(items[k].vid||null)===(vid||null))cur+=items[k].q});
    if(cur+1>capacity){toast(capacity===0?'Opção esgotada no momento':'Quantidade máxima disponível já na sacola');return false}}
  var k=vid?JSON.stringify([id,vid]):id+(v?'|'+v:'');
  if(items[k])items[k].q++;else items[k]={id:id,q:1,v:v||'',vid:vid||null};save();return true;
}

/* ===== detalhe da peça (foto com zoom + variações) ===== */
var pdCur=null,pdZoom=false,pdPhotoFade=null;
function letters(){var a=[];for(var i=65;i<=90;i++)a.push(String.fromCharCode(i));return a}
function setDetailGallery(product,variant,motion){
  var pics=selectedPhotos(product,variant),main=$('pdImg'),media=main.parentNode,strip=$('pdGallery');
  if(!strip){strip=document.createElement('div');strip.id='pdGallery';strip.className='pd-gallery';strip.setAttribute('aria-label','Fotos da opção');media.append(strip)}
  var label=product.n+(variant?' / '+variant.label:'');
  function show(index,animatePhoto){
    if(pdPhotoFade){pdPhotoFade.cancel();pdPhotoFade=null}
    main.removeAttribute('src');main.removeAttribute('data-mi');
    if(pics[index])main.setAttribute('data-mi',pics[index]);
    main.alt=pics[index]?label+(pics.length>1?', foto '+(index+1):''):'Nenhuma foto cadastrada';
    pdZoom=false;main.classList.remove('zoomed');main.style.transformOrigin='50% 50%';
    strip.querySelectorAll('button').forEach(function(btn,n){btn.setAttribute('aria-pressed',String(n===index))});
    paintImgs(media);
    if(animatePhoto&&pics[index]&&typeof main.animate==='function'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      pdPhotoFade=main.animate([{opacity:.73},{opacity:1}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});
    }
  }
  strip.replaceChildren();strip.hidden=pics.length<2;media.classList.toggle('with-gallery',!strip.hidden);
  if(!strip.hidden)pics.forEach(function(key,n){
    var button=document.createElement('button'),image=document.createElement('img');button.type='button';
    button.setAttribute('aria-label','Ver foto '+(n+1));image.alt='';image.setAttribute('data-mi',key);
    button.append(image);button.onclick=function(){show(n,button.getAttribute('aria-pressed')!=='true')};strip.append(button);
  });
  show(0,motion);
}
function fillManagedOptions(product,box){
  box.innerHTML='<label class="pdopt pd-variant-field" for="pdVariant"><span class="pd-variant-label">Escolha a variação <span class="pd-required" aria-hidden="true">*</span></span><span class="pd-picker"><svg class="pd-picker-mark" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="m12 4 8 5-8 5-8-5 8-5Z"/><path d="m4 13 8 5 8-5"/></svg><select class="pdsel" id="pdVariant" required aria-describedby="pdVariantNote"></select><svg class="pd-picker-chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg></span></label><p id="pdVariantNote" class="pd-variant-note" role="status"></p>';
  box.style.display='';var select=$('pdVariant'),add=$('pdAdd'),note=$('pdVariantNote'),picker=select.parentNode;
  select.append(new Option('Selecione uma opção',''));
  product.variants.forEach(function(row){var option=new Option(row.label+(row.qty===0?' (esgotada)':''),row.id);select.append(option)});
  function sync(motion){
    var variant=managedVariant(product,select.value);
    var available=variant&&variant.qty>0&&!product.sold_out;
    var state=variant?(available?'available':'sold-out'):'empty';
    picker.dataset.state=note.dataset.state=state;
    setDetailGallery(product,variant,motion);
    if(!variant){note.textContent='As fotos mudam com a opção escolhida.';add.disabled=product.sold_out||product.stock===0;add.textContent=add.disabled?'Esgotado':'Adicionar à sacola';return}
    note.textContent=available?'Opção disponível.':'Esta opção está esgotada.';
    add.disabled=!available;add.textContent=available?'Adicionar à sacola':'Opção esgotada';
  }
  select.addEventListener('change',function(){sync(true)});sync(false);
}
function openDetail(id){
  var i=byId(id);if(!i||!$('pdetail'))return;
  pdCur=i;pdZoom=false;
  $('pdetail').classList.toggle('pd-managed',Boolean(i.variants));
  if(!i.variants)setDetailGallery(i,null);
  $('pdCat').textContent=catOf(i).n;
  $('pdN').textContent=i.n;
  $('pdD').textContent=i.d;
  var avTxt=i.av||'Consulte a loja';
  if(!i.variants&&i.stock!=null&&i.stock>0&&i.stock<=3)avTxt='Só restam '+i.stock+' · '+avTxt;
  if(i.stock===0||i.sold_out){$('pdAv').innerHTML='<span class="esgotado">Esgotado no momento</span>'}
  else{var ph=priceHtml(i);$('pdAv').innerHTML=ph?ph+'<span class="pdav2">'+esc(avTxt)+'</span>':esc(avTxt)}
  var pdA=$('pdAdd');if(i.stock===0||i.sold_out){pdA.disabled=true;pdA.textContent='Esgotado'}else{pdA.disabled=false;pdA.textContent='Adicionar à sacola'}
  var box=$('pdOpts');
  if(i.variants){fillManagedOptions(i,box)}else if(i.opts&&i.opts.length){
    box.innerHTML=i.opts.map(function(o,x){
      var inner='';
      if(o.t==='letters')inner='<select data-opt="'+o.k+'" class="pdsel"><option value="">Escolha a letra</option>'+letters().map(function(L){return '<option>'+L+'</option>'}).join('')+'</select>';
      else if(o.t==='choices')inner='<select data-opt="'+o.k+'" class="pdsel"><option value="">Escolha uma opção</option>'+o.c.map(function(c){return '<option>'+esc(c)+'</option>'}).join('')+'</select>';
      else inner='<input data-opt="'+o.k+'" class="pdsel" type="text" maxlength="60" placeholder="'+esc(o.ph||'')+'">';
      return '<label class="pdopt"><span>'+esc(o.l)+(o.req?' *':'')+'</span>'+inner+'</label>';
    }).join('');
    box.style.display='';
  }else{box.innerHTML='';box.style.display='none'}
  $('pdetail').classList.add('on');$('pscrim').classList.add('on');
  paintImgs($('pdetail'));
  document.querySelector('.pdetail').scrollTop=0;var pi=document.querySelector('.pdinfo');if(pi)pi.scrollTop=0;
  openTrap($('pdetail'),$('pdx'));
}
function closeDetail(){$('pdetail').classList.remove('on');$('pscrim').classList.remove('on');pdCur=null;closeTrap()}
function detailVariant(){
  var i=pdCur;if(i&&i.variants){var selected=managedVariant(i,$('pdVariant').value);return selected?{ok:selected.qty>0,vid:selected.id,v:selected.label,missing:'a variação'}:{ok:false,missing:'a variação'}}
  if(!i||!i.opts)return{ok:true,v:''};
  var parts=[],missing=null;
  i.opts.forEach(function(o){
    var el=document.querySelector('#pdOpts [data-opt="'+o.k+'"]');
    var val=el?el.value.trim():'';
    if(!val&&o.req)missing=o.l;
    if(val)parts.push(o.l.replace(/\?$/,'')+': '+val);
  });
  if(missing)return{ok:false,missing:missing};
  return{ok:true,v:parts.join(' · ')};
}
if($('pdx'))$('pdx').onclick=closeDetail;
if($('pscrim'))$('pscrim').onclick=closeDetail;
if($('pdImg'))$('pdImg').addEventListener('click',function(e){
  pdZoom=!pdZoom;this.classList.toggle('zoomed',pdZoom);
  if(pdZoom){var r=this.getBoundingClientRect();this.style.transformOrigin=(((e.clientX-r.left)/r.width)*100)+'% '+(((e.clientY-r.top)/r.height)*100)+'%'}
});
if($('pdAdd'))$('pdAdd').onclick=function(){
  var r=detailVariant();
  if(!r.ok){toast('Escolha '+r.missing.toLowerCase()+' antes de adicionar');var miss=document.querySelector('#pdOpts select, #pdOpts input');if(miss)miss.focus();return}
  if(!addKey(pdCur.id,r.v,r.vid))return;toast('Item adicionado na sacola');bump();flyTo($('pdAdd'));closeDetail();
};

document.addEventListener('click',function(e){
  var o=e.target.closest('[data-open]');if(o){openDetail(o.getAttribute('data-open'));return}
  var a=e.target.closest('[data-add]');if(a){
    var id=a.getAttribute('data-add'),i=byId(id);
    if(i&&(i.variants||(i.opts&&i.opts.length))){openDetail(id);return}
    if(!addKey(id,''))return;toast('Item adicionado na sacola');bump();flyTo(a);return
  }
  var q=e.target.closest('[data-q]');if(q){var k=q.getAttribute('data-id');if(!items[k])return;
    var dq=+q.getAttribute('data-q');
    if(dq>0){var it2=byId(items[k].id);
      if(it2){var vid=items[k].vid||null,lim=variantLimit(it2,vid);var tot=0;Object.keys(items).forEach(function(kk){if(items[kk].id===it2.id&&(items[kk].vid||null)===vid)tot+=items[kk].q});
        if(lim!=null&&tot+dq>lim){toast('Quantidade máxima disponível já na sacola');return}}}
    items[k].q+=dq;if(items[k].q<=0)delete items[k];save()}
});
if($('clr'))$('clr').onclick=function(){items={};save()};

/* Os dados já usados pelo pedido continuam no aparelho. A estimativa fica só na aba. */
var freight = null;
(function(){
  var mode=$('cret');if(!mode)return;
  var c={};try{c=JSON.parse(localStorage.getItem('il_customer')||'{}')||{}}catch(e){}
  if(!$('freightCity')){
    var cityInput=document.createElement('input');cityInput.id='freightCity';cityInput.autocomplete='address-level2';$('cbairro').after(cityInput);
  }
  var deliveryFields=['crua','cnumero','cbairro','freightCity'];
  function section(n,title,description,anchor){
    var block=document.createElement('section');block.className='checkout-card';
    block.innerHTML='<div class="checkout-heading"><span aria-hidden="true">'+n+'</span><div><h4>'+title+'</h4><p>'+description+'</p></div></div>';
    anchor.before(block);return block;
  }
  function labelField(id,text,block){
    var el=$(id),wrap=document.createElement('div'),label=document.createElement('label');
    wrap.className='checkout-field';label.htmlFor=id;label.textContent=text;el.removeAttribute('aria-label');
    wrap.append(label,el);block.append(wrap);
  }
  var contact=section('1','Seus dados','* Campos obrigatórios',$('cname'));
  labelField('cname','Nome *',contact);$('cname').placeholder='Como podemos te chamar?';
  var receipt=section('2','Como você quer receber?','Escolha retirada ou entrega.',mode);
  labelField('cret','Forma de recebimento *',receipt);
  var addressBlock=document.createElement('div');addressBlock.className='checkout-address';receipt.append(addressBlock);
  var fieldNames={'crua':'Rua ou avenida','cnumero':'Número','cbairro':'Bairro','freightCity':'Cidade (PE)'};
  deliveryFields.forEach(function(id){var el=$(id);el.maxLength=120;el.removeAttribute('hidden');labelField(id,fieldNames[id]+' *',addressBlock)});
  $('crua').placeholder='Ex.: Rua do Bom Jesus';$('cnumero').placeholder='Ex.: 197';
  $('cbairro').placeholder='Ex.: Bairro do Recife';$('freightCity').placeholder='Ex.: Recife';
  var pickup=document.createElement('p');pickup.className='checkout-helper';
  pickup.textContent='Combine a retirada com a loja pelo WhatsApp após registrar o pedido.';receipt.append(pickup);
  var next=section('3','Revise e envie','A loja confirma a disponibilidade e os valores pelo WhatsApp.',$('cobs'));
  labelField('cobs','Observações (opcional)',next);$('cobs').placeholder='Ex.: complemento ou referência para entrega';
  if(GATED){contact.hidden=true;receipt.hidden=true;next.hidden=true}

  if($('cname')&&c.n)$('cname').value=c.n;
  if(c.r)mode.value=c.r;
  if($('crua')&&c.s)$('crua').value=c.s;
  if($('cnumero')&&c.no)$('cnumero').value=c.no;
  if($('cbairro')&&c.b)$('cbairro').value=c.b;
  if($('freightCity')&&c.city)$('freightCity').value=c.city;
  if(!GATED&&IL.SET&&IL.SET.freight_estimate_enabled==='1'&&window.ILSB&&window.ILSB.url){
    freight=setupFreight();
  }
  function syncEntrega(){
    var entrega=mode.value==='Entrega';
    addressBlock.hidden=!entrega;pickup.hidden=mode.value!=='Retirada na loja';
    deliveryFields.forEach(function(id){var el=$(id);el.required=entrega;el.disabled=!entrega;el.setCustomValidity('')});
    if(freight)freight.sync(entrega);
    if($('freightManual'))$('freightManual').hidden=!entrega;
  }
  if(!GATED&&!freight){
    var manual=document.createElement('p');manual.id='freightManual';manual.className='bnote';
    manual.textContent='Frete a confirmar pelo WhatsApp.';receipt.append(manual);
  }
  syncEntrega();mode.addEventListener('change',syncEntrega);
})();

function setupFreight(){
  var fields=[$('crua'),$('cnumero'),$('cbairro')], mode=$('cret');
  var wrap=document.createElement('section');wrap.className='freight';wrap.setAttribute('aria-label','Estimativa de frete');wrap.hidden=true;
  wrap.innerHTML='<div class="freight-card"><div class="freight-title">Valor do frete aproximado</div>'+
    '<label class="freight-option"><input type="checkbox" id="freightOptIn"><span>Calcular meu frete</span></label>'+
    '<p class="freight-help">Se você ativar a estimativa, enviamos rua, número, bairro e cidade à Geoapify, que processa a consulta na União Europeia. O cálculo é opcional.</p>'+
    '<p class="freight-result" id="freightResult" role="status" aria-atomic="true">Ative para ver uma estimativa. Frete a confirmar pelo WhatsApp.</p>'+
    '<button type="button" id="freightRetry" class="freight-retry" hidden>Tentar novamente</button>'+
    '<div class="freight-total" id="freightTotal" hidden><span>Total estimado com frete</span><strong></strong></div>'+
    '<p class="freight-credits"><a href="https://www.geoapify.com/">Powered by Geoapify</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></p></div>';
  $('freightCity').closest('.checkout-address').after(wrap);
  var city=$('freightCity'), optIn=$('freightOptIn'), result=$('freightResult');
  var timer, controller, generation=0, lastKey='', currentQuote=null;
  var retry=$('freightRetry'),total=$('freightTotal');
  function refreshTotal(){
    var has=!!currentQuote&&cartSubtotalCents!=null;total.hidden=!has;
    if(has)total.querySelector('strong').textContent='R$ '+brl((cartSubtotalCents+currentQuote.estimate_cents)/100);
  }
  var km=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
  var fallback='Frete a confirmar pelo WhatsApp.';
  var endpoint=new URL('/functions/v1/freight-estimate',window.ILSB.url).href;
  function address(){return {street:fields[0].value.trim(),number:fields[1].value.trim(),district:fields[2].value.trim(),city:city.value.trim()}}
  function description(quote){return 'R$ '+brl(quote.estimate_cents/100)+' · '+km.format(quote.distance_m/1000)+' km'}
  function update(force){
    var dest=address();
    var active=mode.value==='Entrega'&&optIn.checked;
    var key=active?JSON.stringify(dest):'';
    if(key===lastKey&&force!==true)return;
    lastKey=key;generation++;currentQuote=null;retry.hidden=true;refreshTotal();
    var job=generation;
    clearTimeout(timer);if(controller)controller.abort();controller=null;
    if(!active){result.textContent='Ative para ver uma estimativa. '+fallback;return}
    if(!Object.values(dest).every(function(value){return value.length>0&&value.length<=120})||!/^\d{1,6}\s?[a-z]?$/i.test(dest.number)){
      result.textContent=Object.values(dest).every(Boolean)?'O cálculo precisa de um número como 197 ou 197 A. Se o endereço não tiver número, confirme o frete pelo WhatsApp.':'Preencha rua, número, bairro e cidade para calcular.';return;
    }
    result.textContent='Calculando pela rota…';
    timer=setTimeout(async function(){
      var request=new AbortController();controller=request;
      var deadline=setTimeout(function(){request.abort()},9500);
      try{
        var response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:key,credentials:'omit',cache:'no-store',signal:request.signal});
        if(!response.ok)throw Error();
        var quote=await response.json();
        if(job!==generation)return;
        if(quote.status==='no_match'){result.textContent='Não encontramos o endereço exato. Confira rua, número, bairro e cidade. '+fallback;return}
        if(quote.status!=='estimated'||!Number.isSafeInteger(quote.distance_m)||quote.distance_m<1||quote.distance_m>150000||!Number.isSafeInteger(quote.estimate_cents)||quote.estimate_cents<0||quote.estimate_cents>15000)throw Error();
        currentQuote=quote;refreshTotal();
        var amount=document.createElement('strong');amount.textContent=description(quote);
        result.replaceChildren(amount,document.createElement('br'),document.createTextNode('Valor final confirmado pelo WhatsApp.'));
      }catch(e){if(job===generation){result.textContent='Não conseguimos calcular agora. '+fallback;retry.hidden=false}}
      finally{clearTimeout(deadline);if(controller===request)controller=null}
    },750);
  }
  fields.concat(city).forEach(function(el){el.addEventListener('input',update);el.addEventListener('change',update)});
  optIn.addEventListener('change',update);retry.addEventListener('click',function(){update(true)});
  wrap.querySelectorAll('a').forEach(function(link){link.target='_blank';link.rel='noopener noreferrer'});
  return {
    refreshTotal:refreshTotal,
    sync:function(delivery){wrap.hidden=!delivery;$('bag').classList.toggle('bag-freight',delivery);if(!delivery)optIn.checked=false;update()},
    line:function(){return currentQuote&&mode.value==='Entrega'&&optIn.checked&&lastKey===JSON.stringify(address())?'Valor do frete aproximado: '+description(currentQuote)+' (valor final a confirmar)':'Frete a confirmar pelo WhatsApp.'}
  };
}

var checkoutButton=$('send'), checkoutStatus, checkoutLink, checkoutRevision=0;
function invalidateCheckout(){
  checkoutRevision++;
  if(checkoutLink&&!checkoutLink.hidden){checkoutLink.hidden=true;checkoutLink.style.display='none';checkoutStatus.textContent='A sacola mudou. Revise e registre novamente.'}
}
if(checkoutButton){
  checkoutStatus=document.createElement('p');
  checkoutStatus.className='bnote';
  checkoutStatus.setAttribute('role','status');
  checkoutLink=document.createElement('a');
  checkoutLink.className=checkoutButton.className;
  checkoutLink.textContent='Continuar no WhatsApp';
  checkoutLink.target='_blank';
  checkoutLink.rel='noopener';
  checkoutLink.hidden=true;
  checkoutLink.style.display='none';
  checkoutButton.after(checkoutStatus,checkoutLink);
  ['cname','cret','crua','cnumero','cbairro','freightCity','cobs'].forEach(function(id){
    var field=$(id),clear=function(){field.setCustomValidity('');invalidateCheckout()};
    field.addEventListener('input',clear);field.addEventListener('change',clear);
  });
  if(!GATED){
    var steps=document.createElement('p');steps.id='checkoutSteps';steps.className='bnote';
    steps.textContent='Registrar não envia a mensagem. Depois, toque em “Continuar no WhatsApp” e em “Enviar”. A loja confirma o pedido por lá.';
    checkoutButton.before(steps);checkoutButton.setAttribute('aria-describedby',steps.id);
    checkoutButton.textContent='Registrar pedido';
  }
}

async function checkoutRequestId(customer,cart){
  var digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([customer,cart])));
  var fingerprint=Array.from(new Uint8Array(digest),function(n){return n.toString(16).padStart(2,'0')}).join('');
  var key='il_order_request:'+fingerprint;
  checkoutRequestId.pending=checkoutRequestId.pending||Object.create(null);
  if(checkoutRequestId.pending[key])return checkoutRequestId.pending[key];
  var request;
  try{request=sessionStorage.getItem(key)}catch(e){}
  request=request||crypto.randomUUID();
  checkoutRequestId.pending[key]=request;
  try{sessionStorage.setItem(key,request)}catch(e){}
  return request;
}

function checkoutRequired(id,message){
  var field=$(id);field.setCustomValidity(message);field.focus();field.reportValidity();
}
if(checkoutButton)checkoutButton.onclick=async function(){
  purgeUnavailable();
  if(!count()){toast('Escolha uma peça para colocar na sacola');return}
  if(GATED)return
  var total=count();
  var nm=$('cname').value.trim(),ret=$('cret').value,rua=$('crua').value.trim(),numero=$('cnumero').value.trim(),br=$('cbairro').value.trim(),ob=$('cobs').value.trim();
  if(!nm){checkoutRequired('cname','Informe seu nome para registrar o pedido.');return}
  if(ret!=='Retirada na loja'&&ret!=='Entrega'){checkoutRequired('cret','Escolha retirada ou entrega.');return}
  var city=$('freightCity').value.trim();
  if(ret==='Entrega'&&(!rua||!numero||!br||!city)){
    var missing=!rua?'crua':(!numero?'cnumero':(!br?'cbairro':'freightCity'));
    var prompts={crua:'Informe a rua para entrega.',cnumero:'Informe o número para entrega.',cbairro:'Informe o bairro para entrega.',freightCity:'Informe a cidade para entrega.'};
    checkoutRequired(missing,prompts[missing]);return;
  }
  var fullDistrict=ret==='Entrega'?br+', '+city+'/PE':'';
  var freightLine=ret==='Entrega'?(freight?freight.line():'Frete a confirmar pelo WhatsApp.'):'';
  try{localStorage.setItem('il_customer',JSON.stringify({n:nm,r:ret,s:rua,no:numero,b:br,city:city}))}catch(e){}
  var customer={name:nm,recebimento:ret,rua:ret==='Entrega'?rua:'',numero:ret==='Entrega'?numero:'',bairro:ret==='Entrega'?fullDistrict:'',obs:ob};
  var cart=checkoutCart(Object.keys(items).sort());
  var expectedPrices=wholesaleActive&&priceState.key===priceKey(cart)&&priceState.status==='ready'?priceState.value.snapshot:null;
  if(wholesaleActive&&!expectedPrices){checkWholesalePrices(true);return}
  orderBusy=true;checkoutButton.disabled=true;
  checkoutLink.hidden=true;
  checkoutLink.style.display='none';
  checkoutStatus.textContent='Registrando pedido…';
  var order, revision=checkoutRevision;
  try{
    if(!window.ILDB)throw Error();
    var request=await checkoutRequestId(customer,cart);
    var timeout=new AbortController(), timer=setTimeout(function(){timeout.abort()},12000);
    try{
      var orderArgs={p_request_id:request,p_customer:customer,p_items:cart};
      if(expectedPrices)orderArgs.p_expected_prices=expectedPrices;
      var response=await window.ILDB.rpc(expectedPrices?'place_order_with_quote':'place_order',orderArgs).abortSignal(timeout.signal);
      if(response.error)throw response.error;
      order=response.data;
      if(!order||!order.code||!Array.isArray(order.items))throw Error();
    }finally{clearTimeout(timer)}
  }catch(error){
    checkoutStatus.textContent=error.code==='P0001'?error.message:'Não foi possível confirmar o registro. Tente novamente com a mesma sacola.';
    if(wholesaleActive&&error.code==='P0001')checkWholesalePrices(true);
    return;
  }finally{orderBusy=false;updateOrderButton()}
  if(revision!==checkoutRevision){checkoutStatus.textContent='A sacola mudou. Revise e registre novamente.';return}
  var code=order.code;
  var L=['✨ *Pedido '+code+' — Império Lucena*',''];
  L.push('Olá! Montei minha sacola no site da loja e quero fechar este pedido:');
  L.push('');
  L.push('*MINHA SACOLA ('+total+(total===1?' item':' itens')+')*');
  order.items.forEach(function(item,index){
    L.push((index+1)+') '+item.qty+'x '+item.name);
    var det=[];
    if(item.variant){if(item.variant_id)det.push(item.variant);else item.variant.split('·').forEach(function(p){p=p.trim();if(p)det.push(p)})}
    det.push(item.price!=null?'R$ '+brl(item.price)+(item.qty>1?' cada':''):'Preço a confirmar');
    if(item.price_mode==='atacado')det.push('Atacado');
    if(det.length)L.push('   · '+det.join(' · '));
  });
  L.push('');
  L.push('*Subtotal das peças: '+(order.total!=null?'R$ '+brl(order.total):'a confirmar')+'*');
  if(freightLine)L.push(freightLine);
  if(nm||ret||rua||numero||br||ob){
    L.push('');L.push('*MEUS DADOS*');
    if(nm)L.push('Nome: '+nm);
    if(ret)L.push('Recebimento: '+ret);
    if(ret==='Entrega'){var end=[rua,numero].filter(Boolean).join(', ');if(fullDistrict)end+=' — '+fullDistrict;if(end)L.push('Endereço: '+end)}
    if(ob)L.push('Observações: '+ob);
  }
  L.push('');
  L.push('Pedido '+code+' · fico no aguardo da confirmação 😊');
  var msg=L.join('\n');
  checkoutLink.href='https://wa.me/'+WA+'?text='+encodeURIComponent(msg);
  checkoutLink.hidden=false;
  checkoutLink.style.display='';
  var orderMatches=!expectedPrices||JSON.stringify(order.items.map(function(line){
    return [line.price,line.price_mode==='atacado'?'atacado':'varejo'];
  }))===JSON.stringify(expectedPrices);
  checkoutStatus.textContent=orderMatches?'Pedido '+code+' registrado. Abra o WhatsApp e toque em “Enviar”.':
    'O pedido '+code+' já foi registrado antes, com os valores na mensagem. Confira no WhatsApp antes de enviar.';
};

/* reveal on scroll: entradas suaves em cascata */
function watchRv(){
  if(reduce){document.querySelectorAll('.rv').forEach(function(el){el.classList.add('in')});return}
  var io=new IntersectionObserver(function(es){
    es.forEach(function(e){if(e.isIntersecting){fired=true;e.target.classList.add('in');io.unobserve(e.target)}})
  },{rootMargin:'0px 0px -8% 0px',threshold:.08});
  var fired=false;
  document.querySelectorAll('.rv:not(.in)').forEach(function(el){
    var sibs=el.parentElement?Array.prototype.indexOf.call(el.parentElement.children,el):0;
    el.style.transitionDelay=Math.min(sibs*70,420)+'ms';
    io.observe(el);
  });
  /* segurança: se o observer nunca disparar, revela tudo */
  setTimeout(function(){if(!fired)document.querySelectorAll('.rv:not(.in)').forEach(function(el){el.classList.add('in')})},1800);
}
window.ILU.watchRv=watchRv;

paintImgs();
render();
watchRv();
}
if(window.ILReady&&window.ILReady.then){window.ILReady.then(function(){ILAppBoot()})}else{ILAppBoot()}
