/* Home: banner rotativo, destaques e mais vendidos. */
function ILHomeBoot(){
"use strict";
var ILU=window.ILU,IL=window.IL;
var $=ILU.$,esc=ILU.esc,byId=ILU.byId,reduce=ILU.reduce;

/* destaques (seleção editorial da vitrine) */
$('hz').innerHTML=IL.FEAT.map(function(f){var i=byId(f.id);var esg=i.stock===0||i.sold_out;return '<article class="card rv" data-id="'+i.id+'"><button class="fr" data-open="'+i.id+'" aria-label="Ver detalhes de '+esc(i.n)+'"><img data-mi="'+i.img+'" alt="'+esc(i.n)+'" width="560" height="560"></button><div class="tx"><div><span class="no">'+f.no+' / 03</span><button class="nm" data-open="'+i.id+'"><h3>'+esc(i.n)+'</h3></button><p>'+esc(i.d)+'</p></div><div>'+(esg?'<span class="esgotado">Esgotado</span>':'<button class="add sm" data-add="'+i.id+'">Quero esta</button>')+'</div></div></article>'}).join('');

/* setas dos destaques (rolam um card por vez) */
var hz=$('hz');
function hzStep(){var c=hz.querySelector('.card');return c?c.getBoundingClientRect().width+18:320}
var hprev=$('hprev'),hnext=$('hnext');
if(hprev)hprev.addEventListener('click',function(){hz.scrollBy({left:-hzStep(),behavior:reduce?'auto':'smooth'})});
if(hnext)hnext.addEventListener('click',function(){hz.scrollBy({left:hzStep(),behavior:reduce?'auto':'smooth'})});

/* mais vendidos (seleção editorial; sem dados de vendas) */
$('best').innerHTML=IL.BEST.map(function(id){var i=byId(id);return ILU.card(i)}).join('');
ILU.paintImgs();

/* seções opcionais (painel da loja) */
if(IL.SHOW&&!IL.SHOW.featured){var sF=$('destaques');if(sF)sF.style.display='none'}
if(IL.SHOW&&!IL.SHOW.best){var sB=$('mais-vendidos');if(sB)sB.style.display='none'}
if(!IL.FEAT.length){var sF2=$('destaques');if(sF2)sF2.style.display='none'}
if(!IL.BEST.length){var sB2=$('mais-vendidos');if(sB2)sB2.style.display='none'}

/* banner rotativo (banners gerenciados pelo painel quando o banco responde) */
if(IL.BANNERS&&IL.BANNERS.length){
  var container=$('slides');
  container.querySelectorAll('[data-slide]:not([data-campaign])').forEach(function(s){s.remove()});
  container.insertAdjacentHTML('beforeend',IL.BANNERS.map(function(b,x){
    return '<div class="slide" data-slide inert><img class="sbg" data-mi="'+esc(b.img)+'" alt=""><div class="scopy">'+
    (b.tag?'<span class="stag">'+esc(b.tag)+'</span>':'')+
    '<'+(x===0?'h1':'h2')+' class="sttl">'+esc(b.title||'')+'</'+(x===0?'h1':'h2')+'>'+
    (b.sub?'<p class="stx">'+esc(b.sub)+'</p>':'')+
    (b.link?'<div class="cta"><a class="btn solid" href="'+esc(b.link)+'">'+esc(b.label||'Ver mais')+'</a></div>':'')+
    '</div></div>';
  }).join(''));
  ILU.paintImgs(container);
}
var slides=Array.prototype.slice.call(document.querySelectorAll('[data-slide]'));
var dots=$('sdots');
if(slides.length){
  var cur=0,timer=null,playing=true,DELAY=5600;
  dots.innerHTML=slides.map(function(s,i){return '<button data-dot="'+i+'" aria-label="Ir para o banner '+(i+1)+'"></button>'}).join('');
  var db=Array.prototype.slice.call(dots.children),hero=document.querySelector('.hero2');
  function show(n){
    cur=(n+slides.length)%slides.length;
    slides.forEach(function(s,i){
      var active=i===cur;
      s.classList.toggle('on',active);s.toggleAttribute('inert',!active);
      db[i].classList.toggle('on',active);
      if(active)db[i].setAttribute('aria-current','true');else db[i].removeAttribute('aria-current');
    });
    hero.classList.toggle('art-light',slides[cur].hasAttribute('data-light'));
  }
  function play(){stop();playing=true;syncPause();if(!reduce)timer=setInterval(function(){show(cur+1)},DELAY)}
  function stop(){if(timer){clearInterval(timer);timer=null}playing=false;syncPause()}
  var pbtn=$('spause');
  function syncPause(){if(pbtn){pbtn.classList.toggle('paused',!playing);pbtn.setAttribute('aria-label',playing?'Pausar banners':'Retomar banners');pbtn.setAttribute('aria-pressed',playing?'false':'true')}}
  if(pbtn)pbtn.addEventListener('click',function(){playing?stop():play()});
  db.forEach(function(b){b.addEventListener('click',function(){show(+b.getAttribute('data-dot'));play()})});
  var prev=document.querySelector('.sarr.prev'),next=document.querySelector('.sarr.next');
  if(prev)prev.addEventListener('click',function(){show(cur-1);play()});
  if(next)next.addEventListener('click',function(){show(cur+1);play()});
  hero.addEventListener('mouseenter',function(){if(timer){clearInterval(timer);timer=null}});
  hero.addEventListener('mouseleave',function(){if(playing)play()});
  hero.addEventListener('focusin',function(){if(timer){clearInterval(timer);timer=null}});
  hero.addEventListener('focusout',function(){if(playing)play()});
  var sx=null;
  hero.addEventListener('touchstart',function(e){sx=e.touches[0].clientX},{passive:true});
  hero.addEventListener('touchend',function(e){
    if(sx===null)return;var dx=e.changedTouches[0].clientX-sx;sx=null;
    if(Math.abs(dx)>46){show(cur+(dx<0?1:-1));play()}
  },{passive:true});
  document.addEventListener('visibilitychange',function(){if(document.hidden){if(timer){clearInterval(timer);timer=null}}else if(playing)play()});
  show(0);
  if(reduce)stop();else play();
}
ILU.watchRv();
}
if(window.ILReady&&window.ILReady.then){window.ILReady.then(function(){ILHomeBoot()})}else{ILHomeBoot()}
