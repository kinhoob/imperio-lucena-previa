/* Página de categoria: grade completa da categoria escolhida. */
function ILCatBoot(){
"use strict";
var ILU=window.ILU,IL=window.IL;
var $=ILU.$,esc=ILU.esc,reduce=ILU.reduce;
var q=new URLSearchParams(location.search).get('c');
var cat=null;IL.CATS.forEach(function(c){if(c.id===q)cat=c});
if(!cat)cat=IL.CATS[0];
document.body.setAttribute('data-cat',cat.id);
document.title='Império Lucena | '+cat.n+' (prévia de demonstração)';
$('catN').textContent=cat.n;
$('catS').textContent=cat.sub;
var list=IL.ITEMS.filter(function(it){return it.c===cat.id});
$('catC').textContent=list.length+(list.length===1?' peça':' peças')+' nesta categoria';
var g=$('grid');
g.innerHTML=list.map(function(i){return ILU.card(i)}).join('');
var nav=document.querySelector('#nav');
if(nav)nav.querySelectorAll('a').forEach(function(a){
  var on=a.getAttribute('data-cat')===cat.id;
  a.classList.toggle('on',on);
  if(on)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');
});
var CIMG={riviera:'riviera-ouro-close',colares:'colares-delicados',conjuntos:'coracao',aneis:'aneis-par',brincos:'estrela'};
IL.CATS.forEach(function(c){if(c.img)CIMG[c.id]=c.img});
$('others').innerHTML=IL.CATS.filter(function(c){return c.id!==cat.id}).map(function(c){
  return '<a class="ccirc" href="categoria.html?c='+c.id+'"><span class="cim"><img data-mi="'+CIMG[c.id]+'" alt="'+c.n+'" loading="lazy"></span><b>'+c.n+'</b></a>';
}).join('');
ILU.paintImgs();
ILU.watchRv();
}
if(window.ILReady&&window.ILReady.then){window.ILReady.then(function(){ILCatBoot()})}else{ILCatBoot()}
