/* Lógica compartilhada: navbar, sacola, toast, animações de entrada. */
(function(){
"use strict";
var IL=window.IL,MI=window.MI||{};
var CATS=IL.CATS,ITEMS=IL.ITEMS,WA=IL.WA;
function byId(id){for(var i=0;i<ITEMS.length;i++)if(ITEMS[i].id===id)return ITEMS[i]}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function $(i){return document.getElementById(i)}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
window.ILU={byId:byId,esc:esc,$:$,reduce:reduce};

function paintImgs(root){(root||document).querySelectorAll('img[data-mi]').forEach(function(im){var s=MI[im.getAttribute('data-mi')];if(s&&im.getAttribute('src')!==s)im.src=s})}
window.ILU.paintImgs=paintImgs;

/* card de produto (usado na home e nas páginas de categoria) */
window.ILU.card=function(i,extra){
  return '<article class="pc rv" data-id="'+i.id+'">'+(i.b?'<span class="badge">'+esc(i.b)+'</span>':'')+'<div class="ph"><img data-mi="'+i.img+'" alt="'+esc(i.n)+'" loading="lazy" width="600" height="600"></div><div class="bd"><h4>'+esc(i.n)+'</h4><p>'+esc(i.d)+'</p><div class="ft"><span class="av">'+esc(i.av||'Consulte a loja')+'</span><button class="add" data-add="'+i.id+'">Quero esta +</button></div></div></article>';
};

/* navbar: cada categoria abre a própria página */
var nav=$('nav');
if(nav){
  var curCat=document.body.getAttribute('data-cat')||'';
  nav.innerHTML=CATS.map(function(c){
    return '<a href="categoria.html?c='+c.id+'" data-cat="'+c.id+'"'+(c.id===curCat?' class="on" aria-current="true"':'')+'>'+c.n+'</a>';
  }).join('');
}

/* seleção (sacola) */
var items={};try{items=JSON.parse(localStorage.getItem('il_cart')||'{}')||{}}catch(e){items={}}
Object.keys(items).forEach(function(k){if(!byId(k))delete items[k]});
function save(){try{localStorage.setItem('il_cart',JSON.stringify(items))}catch(e){}render()}
function count(){var n=0;for(var k in items)n+=items[k];return n}
var foot=document.querySelector('footer');
if('IntersectionObserver' in window&&foot){new IntersectionObserver(function(es){es.forEach(function(e){var f=$('fab');if(f)f.classList.toggle('hide',e.isIntersecting)})},{rootMargin:'0px 0px -10% 0px'}).observe(foot)}
var toastT;function toast(t){var el=$('toast');if(!el)return;$('toastT').textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(function(){el.classList.remove('on')},2000)}
function render(){
  var n=count();
  if($('cartN'))$('cartN').textContent=n;
  if($('fabN'))$('fabN').textContent=n+(n===1?' item':' itens');
  var fab=$('fab');if(fab)fab.classList.toggle('on',n>0&&!$('bag').classList.contains('on'));
  var ids=Object.keys(items);
  if($('bl'))$('bl').innerHTML=ids.length?ids.map(function(k){var i=byId(k);return '<div class="ci"><div class="im">'+(i.img?'<img data-mi="'+i.img+'" alt="">':'')+'</div><div style="flex:1"><div class="cn">'+esc(i.n)+'</div><div class="cp">'+esc(i.av||'')+'</div><div class="q"><button data-q="-1" data-id="'+k+'" aria-label="Menos">−</button><span>'+items[k]+'</span><button data-q="1" data-id="'+k+'" aria-label="Mais">+</button></div></div></div>'}).join(''):'<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg><div>Sua seleção está vazia</div>Toque em “Quero esta” nas peças</div>';
  paintImgs($('bl'));
}
function openBag(o){$('bag').classList.toggle('on',o);$('scrim').classList.toggle('on',o);render()}
if($('bagbtn'))$('bagbtn').onclick=function(){openBag(true)};
if($('vbag'))$('vbag').onclick=function(){openBag(true)};
if($('bagx'))$('bagx').onclick=function(){openBag(false)};
if($('scrim'))$('scrim').onclick=function(){openBag(false)};
if($('fabgo'))$('fabgo').onclick=function(){openBag(true)};
function flyTo(btn){
  if(!window.gsap||reduce)return;
  var host=btn.closest('[data-id]');var im=host&&host.querySelector('img');if(!im||!im.src)return;
  var r=im.getBoundingClientRect(),t=$('bagbtn').getBoundingClientRect();
  var f=document.createElement('div');f.className='fly';f.innerHTML='<img alt="">';f.firstChild.src=im.src;document.body.appendChild(f);
  gsap.set(f,{x:r.left+r.width/2-30,y:r.top+r.height/2-30,scale:r.width>120?1.6:1});
  gsap.to(f,{x:t.left+t.width/2-30,y:t.top+30,scale:.35,rotate:10,opacity:.4,duration:.8,ease:'power3.inOut',onComplete:function(){f.remove()}});
}
function add(id,btn){items[id]=(items[id]||0)+1;save();toast(byId(id).n+' entrou na seleção');var nb=$('cartN');if(nb){nb.classList.remove('bump');void nb.offsetWidth;nb.classList.add('bump')}if(btn)flyTo(btn)}
document.addEventListener('click',function(e){
  var a=e.target.closest('[data-add]');if(a){add(a.getAttribute('data-add'),a);return}
  var q=e.target.closest('[data-q]');if(q){var id=q.getAttribute('data-id');items[id]=(items[id]||0)+(+q.getAttribute('data-q'));if(items[id]<=0)delete items[id];save()}
});
if($('clr'))$('clr').onclick=function(){items={};save()};
if($('send'))$('send').onclick=function(){
  if(!count()){toast('Escolha uma peça primeiro');return}
  var L=['*Nova seleção - IMPÉRIO LUCENA (site)*',''];
  Object.keys(items).forEach(function(k){var i=byId(k);L.push(items[k]+'x '+i.n)});
  L.push('');
  L.push('Pode confirmar disponibilidade e valores?');
  var nm=$('cname').value.trim(),ob=$('cobs').value.trim();if(nm)L.push('Nome: '+nm);if(ob)L.push('Obs: '+ob);
  if(!WA){toast('Prévia: aqui a seleção vai direto para o WhatsApp da loja');return}
  window.open('https://wa.me/'+WA+'?text='+encodeURIComponent(L.join('\n')),'_blank','noopener');
};

/* reveal on scroll: entradas suaves em cascata */
function watchRv(){
  if(reduce){document.querySelectorAll('.rv').forEach(function(el){el.classList.add('in')});return}
  var io=new IntersectionObserver(function(es){
    es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})
  },{rootMargin:'0px 0px -8% 0px',threshold:.08});
  document.querySelectorAll('.rv:not(.in)').forEach(function(el){
    var sibs=el.parentElement?Array.prototype.indexOf.call(el.parentElement.children,el):0;
    el.style.transitionDelay=Math.min(sibs*70,420)+'ms';
    io.observe(el);
  });
}
window.ILU.watchRv=watchRv;

paintImgs();
render();
watchRv();
})();
