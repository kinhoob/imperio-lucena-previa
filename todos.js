/* Catálogo completo: preços e vendas não cadastrados ficam zerados. */
function ILAllBoot(){
"use strict";
var ILU=window.ILU,IL=window.IL;
var $=ILU.$,esc=ILU.esc;
var all=IL.ITEMS.slice();
var grid=$("grid"), maxPrice=$("maxPrice"), sort=$("sortProducts");
var note=$("filterNote"), count=$("allCount"), result=$("resultCount");
function priceOf(i){
  if(i.price!=null&&Number.isFinite(Number(i.price)))return i.promo!=null&&Number.isFinite(Number(i.promo))?Number(i.promo):Number(i.price);
  return 0;
}
function soldOf(i){return i.sales_count!=null&&Number.isFinite(Number(i.sales_count))?Number(i.sales_count):0;}
function compare(a,b){
  var mode=sort.value,pa=priceOf(a),pb=priceOf(b);
  if(mode==='price-asc'&&pa!==pb)return pa-pb;
  if(mode==='price-desc'&&pa!==pb)return pb-pa;
  if(mode==='best'&&soldOf(a)!==soldOf(b))return soldOf(b)-soldOf(a);
  return String(a.n||'').localeCompare(String(b.n||''),'pt-BR',{sensitivity:'base'});
}
function refreshNote(){
  var text='Produtos sem preço cadastrado entram como R$ 0,00 apenas no filtro e na ordenação. A vitrine não exibe esse valor como preço.';
  if(sort.value==='best'){
    var anySales=all.some(function(i){return soldOf(i)>0;});
    text+=anySales?' A ordem usa a contagem real de vendas cadastrada pela loja.':' Ainda não há vendas reais cadastradas; todos ficam em 0, sem uma ordem de mais vendidos.';
  }
  note.textContent=text;
}
function draw(){
  var ceiling=maxPrice.value===''?null:Number(maxPrice.value);
  var shown=all.filter(function(i){return ceiling===null||priceOf(i)<=ceiling;}).slice().sort(compare);
  count.textContent=all.length+(all.length===1?' produto':' produtos')+' na vitrine';
  result.textContent=shown.length+(shown.length===1?' produto':' produtos');
  grid.innerHTML=shown.map(function(i){
    var card=ILU.card(i),cat=ILU.catOf(i);
    return card.replace('<div class="bd">','<div class="bd"><span class="product-cat">'+esc(cat.n)+'</span>');
  }).join('');
  refreshNote();
  ILU.paintImgs(grid);
  ILU.watchRv();
}
maxPrice.addEventListener('input',draw);
sort.addEventListener('change',draw);
draw();
}
if(window.ILReady&&window.ILReady.then){window.ILReady.then(function(){ILAllBoot()})}else{ILAllBoot()}
