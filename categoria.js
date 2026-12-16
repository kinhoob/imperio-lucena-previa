/* Página de categoria: grade completa da categoria escolhida. */
function ILCatBoot(){
"use strict";
var ILU=window.ILU,IL=window.IL;
var $=ILU.$,esc=ILU.esc;
var q=window.ILRoutes.currentCategory();
var cat=IL.CATS.find(function(c){return c.id===q});
if(cat){
  $('catBack').href='/categorias/';
  $('catBack').textContent='← Categorias';
  document.body.setAttribute('data-cat',cat.id);
  document.title='Império Lucena | '+cat.n;
  $('catN').textContent=cat.n;
  $('catS').textContent=cat.sub;
  var list=IL.ITEMS.filter(function(it){return it.c===cat.id});
  $('catC').textContent=list.length+(list.length===1?' peça':' peças')+' nesta categoria';
  $('grid').innerHTML=list.map(ILU.card).join('');
}else{
  $('colecao').hidden=true;
  $('other-label').hidden=true;
  if(q)$('catS').textContent='Essa categoria não está disponível. Confira as coleções abaixo.';
}
var CIMG={riviera:'riviera-ouro-close',colares:'colares-delicados',conjuntos:'coracao',aneis:'aneis-par',brincos:'estrela'};
IL.CATS.forEach(function(c){if(c.img)CIMG[c.id]=c.img});
$('others').innerHTML=IL.CATS.filter(function(c){return !cat||c.id!==cat.id}).map(function(c){
  return '<a class="ccirc" href="'+esc(window.ILRoutes.category(c.id))+'"><span class="cim"><img data-mi="'+esc(CIMG[c.id]||'logo')+'" alt="" loading="lazy"></span><b>'+esc(c.n)+'</b></a>';
}).join('');
ILU.paintImgs();
ILU.watchRv();
}
if(window.ILReady&&window.ILReady.then){window.ILReady.then(function(){ILCatBoot()})}else{ILCatBoot()}
