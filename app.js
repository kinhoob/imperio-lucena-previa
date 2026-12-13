/* Lógica compartilhada: navbar, sacola, detalhe da peça, toast, animações de entrada. */
(function(){
"use strict";
var IL=window.IL,MI=window.MI||{};
var CATS=IL.CATS,ITEMS=IL.ITEMS,WA=IL.WA;
function byId(id){for(var i=0;i<ITEMS.length;i++)if(ITEMS[i].id===id)return ITEMS[i]}
function catOf(i){for(var j=0;j<CATS.length;j++)if(CATS[j].id===i.c)return CATS[j];return CATS[0]}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function $(i){return document.getElementById(i)}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
window.ILU={byId:byId,catOf:catOf,esc:esc,$:$,reduce:reduce};

function paintImgs(root){(root||document).querySelectorAll('img[data-mi]').forEach(function(im){var s=MI[im.getAttribute('data-mi')];if(s&&im.getAttribute('src')!==s)im.src=s})}
window.ILU.paintImgs=paintImgs;

/* card de produto (usado na home e nas páginas de categoria) */
window.ILU.card=function(i){
  return '<article class="pc rv" data-id="'+i.id+'">'+(i.b?'<span class="badge">'+esc(i.b)+'</span>':'')+
  '<button class="ph" data-open="'+i.id+'" aria-label="Ver detalhes de '+esc(i.n)+'"><img data-mi="'+i.img+'" alt="'+esc(i.n)+'" loading="lazy" width="600" height="600"></button>'+
  '<div class="bd"><button class="nm" data-open="'+i.id+'">'+esc(i.n)+'</button><p>'+esc(i.d)+'</p><div class="ft"><span class="av">'+esc(i.av||'Consulte a loja')+'</span><button class="add" data-add="'+i.id+'">Quero esta</button></div></div></article>';
};

/* navbar: cada categoria abre a própria página */
var nav=$('nav');
if(nav){
  var curCat=document.body.getAttribute('data-cat')||'';
  nav.innerHTML='<a href="index.html" data-cat="">Início</a>'+CATS.map(function(c){
    return '<a href="categoria.html?c='+c.id+'" data-cat="'+c.id+'"'+(c.id===curCat?' class="on" aria-current="true"':'')+'>'+c.n+'</a>';
  }).join('');
}

/* ===== seleção (sacola) — itens guardam variações: {chave:{id,q,v}} ===== */
var items={};try{items=JSON.parse(localStorage.getItem('il_cart')||'{}')||{}}catch(e){items={}}
(function(){ /* migra o formato antigo {id:quantidade} */
  var fixed={},ch=false;
  Object.keys(items).forEach(function(k){
    var e=items[k];
    if(typeof e==='number'){ch=true;if(byId(k))fixed[k]={id:k,q:e,v:''}}
    else if(e&&byId(e.id))fixed[k]={id:e.id,q:e.q||1,v:e.v||''};
    else ch=true;
  });
  if(ch){items=fixed;try{localStorage.setItem('il_cart',JSON.stringify(items))}catch(e){}}
})();
function save(){try{localStorage.setItem('il_cart',JSON.stringify(items))}catch(e){}render()}
function count(){var n=0;for(var k in items)n+=items[k].q;return n}
var foot=document.querySelector('footer');
if('IntersectionObserver' in window&&foot){new IntersectionObserver(function(es){es.forEach(function(e){var f=$('fab');if(f)f.classList.toggle('hide',e.isIntersecting)})},{rootMargin:'0px 0px -10% 0px'}).observe(foot)}
var toastT;function toast(t){var el=$('toast');if(!el)return;$('toastT').textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(function(){el.classList.remove('on')},2200)}
function render(){
  var n=count();
  if($('cartN')){$('cartN').textContent=n;$('cartN').classList.toggle('on',n>0)}
  if($('fabN'))$('fabN').textContent=n+(n===1?' item':' itens');
  var fab=$('fab');if(fab)fab.classList.toggle('on',n>0&&!$('bag').classList.contains('on'));
  var ids=Object.keys(items);
  if($('bl'))$('bl').innerHTML=ids.length?ids.map(function(k){var e=items[k],i=byId(e.id);return '<div class="ci"><div class="im">'+(i.img?'<img data-mi="'+i.img+'" alt="">':'')+'</div><div style="flex:1"><div class="cn">'+esc(i.n)+'</div>'+(e.v?'<div class="cv">'+esc(e.v)+'</div>':'')+'<div class="cp">'+esc(i.av||'')+'</div><div class="q"><button data-q="-1" data-id="'+k+'" aria-label="Menos">−</button><span>'+e.q+'</span><button data-q="1" data-id="'+k+'" aria-label="Mais">+</button></div></div></div>'}).join(''):'<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg><div>Sua sacola está vazia</div>Toque em “Quero esta” nas peças para adicionar à sacola</div>';
  paintImgs($('bl'));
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
function addKey(id,v){var k=id+(v?'|'+v:'');if(items[k])items[k].q++;else items[k]={id:id,q:1,v:v||''};save()}

/* ===== detalhe da peça (foto com zoom + variações) ===== */
var pdCur=null,pdZoom=false;
function letters(){var a=[];for(var i=65;i<=90;i++)a.push(String.fromCharCode(i));return a}
function openDetail(id){
  var i=byId(id);if(!i||!$('pdetail'))return;
  pdCur=i;pdZoom=false;
  $('pdImg').removeAttribute('src');$('pdImg').setAttribute('data-mi',i.img);$('pdImg').alt=i.n;
  $('pdImg').classList.remove('zoomed');$('pdImg').style.transformOrigin='50% 50%';
  $('pdCat').textContent=catOf(i).n;
  $('pdN').textContent=i.n;
  $('pdD').textContent=i.d;
  $('pdAv').textContent=i.av||'Consulte a loja';
  var box=$('pdOpts');
  if(i.opts&&i.opts.length){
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
  var i=pdCur;if(!i||!i.opts)return{ok:true,v:''};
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
  if(!r.ok){toast('Escolha '+r.missing.toLowerCase()+' antes de adicionar');var miss=document.querySelector('#pdOpts [data-opt]');if(miss)miss.focus();return}
  addKey(pdCur.id,r.v);toast('Item adicionado na sacola');bump();flyTo($('pdAdd'));closeDetail();
};

document.addEventListener('click',function(e){
  var o=e.target.closest('[data-open]');if(o){openDetail(o.getAttribute('data-open'));return}
  var a=e.target.closest('[data-add]');if(a){
    var id=a.getAttribute('data-add'),i=byId(id);
    if(i&&i.opts&&i.opts.length){openDetail(id);return}
    addKey(id,'');toast('Item adicionado na sacola');bump();flyTo(a);return
  }
  var q=e.target.closest('[data-q]');if(q){var k=q.getAttribute('data-id');if(!items[k])return;items[k].q+=(+q.getAttribute('data-q'));if(items[k].q<=0)delete items[k];save()}
});
if($('clr'))$('clr').onclick=function(){items={};save()};

/* dados da cliente: lembrados no aparelho para o próximo pedido */
(function(){
  var c={};try{c=JSON.parse(localStorage.getItem('il_customer')||'{}')||{}}catch(e){c={}}
  function syncEntrega(){var entrega=$('cret').value==='Entrega';['crua','cnumero','cbairro'].forEach(function(id){var el=$(id);if(el)el.hidden=!entrega})}
  if($('cname')&&c.n)$('cname').value=c.n;
  if($('cret')&&c.r)$('cret').value=c.r;
  if($('crua')&&c.s)$('crua').value=c.s;
  if($('cnumero')&&c.no)$('cnumero').value=c.no;
  if($('cbairro')&&c.b)$('cbairro').value=c.b;
  syncEntrega();
  if($('cret'))$('cret').onchange=syncEntrega;
})();
if($('send'))$('send').onclick=function(){
  if(!count()){toast('Escolha uma peça para colocar na sacola');return}
  var total=count();
  var nm=$('cname').value.trim(),ret=$('cret').value,rua=$('crua').value.trim(),numero=$('cnumero').value.trim(),br=$('cbairro').value.trim(),ob=$('cobs').value.trim();
  if(ret==='Entrega'&&(!rua||!numero||!br)){toast('Preencha rua, número e bairro para entrega');var missing=!rua?'crua':(!numero?'cnumero':'cbairro');$(missing).focus();return}
  try{localStorage.setItem('il_customer',JSON.stringify({n:nm,r:ret,s:rua,no:numero,b:br}))}catch(e){}
  var L=['Olá! Montei minha sacola no site da *Império Lucena* e quero fechar um pedido.',''];
  L.push('*MINHA SACOLA ('+total+(total===1?' item':' itens')+')*');
  var n=0;
  Object.keys(items).forEach(function(k){
    var e=items[k],i=byId(e.id);n++;
    L.push(n+') '+e.q+'x '+i.n);
    if(e.v)e.v.split('·').forEach(function(p){p=p.trim();if(p)L.push('   - '+p)});
  });
  if(nm||ret||rua||numero||br||ob){
    L.push('');L.push('*MEUS DADOS*');
    if(nm)L.push('Nome: '+nm);
    if(ret)L.push('Recebimento: '+ret);
    if(ret==='Entrega'){if(rua)L.push('Rua: '+rua);if(numero)L.push('Número: '+numero);if(br)L.push('Bairro: '+br)}
    else if(br)L.push('Bairro: '+br);
    if(ob)L.push('Observações: '+ob);
  }
  L.push('');
  L.push('Pode me confirmar disponibilidade e valores? Obrigado(a)!');
  if(!WA){toast('Prévia: sua sacola vai direto para o WhatsApp da loja');return}
  window.open('https://wa.me/'+WA+'?text='+encodeURIComponent(L.join('\n')),'_blank','noopener');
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
})();
