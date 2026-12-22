/* Camada de dados da vitrine: carrega catálogo, banners e configurações do banco (Supabase).
   Se o banco não responder em alguns segundos, a vitrine abre com os dados locais de data.js. */
window.ILReady=(function(){
"use strict";
var cfg=window.ILSB;
if(!cfg||!cfg.url||!cfg.key||!window.supabase||!window.supabase.createClient)return Promise.resolve('local');
var sb=window.supabase.createClient(cfg.url,cfg.key);
window.ILDB=sb;
var NO=['01','02','03','04','05','06'];
var load=(async function(){
  var r=await Promise.all([
    sb.from('categories').select('*').order('sort',{ascending:true}),
    sb.from('products').select('*').eq('active',true),
    sb.from('banners').select('*').eq('active',true).order('sort',{ascending:true}),
    sb.from('settings').select('*')
  ]);
  for(var i=0;i<4;i++)if(r[i].error)throw r[i].error;
  var cats=r[0].data||[],prods=r[1].data||[],bans=r[2].data||[],sets=r[3].data||[];
  if(!cats.length||!prods.length)throw new Error('catálogo vazio');
  var IL=window.IL;
  IL.CATS=cats.map(function(c){return{id:c.id,n:c.name,sub:c.sub||'',img:c.img||''}});
  IL.ITEMS=prods.map(function(p){
    return{id:p.id,c:p.category_id,n:p.name,d:p.description||'',b:p.badge||'',
      av:p.availability||'Consulte a loja',img:p.img||'',opts:p.opts||[],
      price:p.price!=null?Number(p.price):null,
      promo:p.promo_price!=null?Number(p.promo_price):null,
      stock:p.stock,variants:Array.isArray(p.variant_stock)?p.variant_stock:null,sold_out:!!p.sold_out,images:p.images||[],featured:p.featured,best:!!p.best,
      sales_count:p.sales_count==null?0:Number(p.sales_count)};
  });
  IL.FEAT=IL.ITEMS.filter(function(it){return it.featured!=null}).sort(function(a,b){return a.featured-b.featured}).map(function(it,x){return{id:it.id,no:NO[x]||('0'+(x+1))}});
  IL.BEST=IL.ITEMS.filter(function(it){return it.best}).map(function(it){return it.id});
  IL.BANNERS=bans.map(function(b){return{dark:!!b.dark,img:b.img||'',tag:b.tag||'',title:b.title||'',sub:b.sub||'',link:b.link||'',label:b.link_label||''}});
  var S={};sets.forEach(function(s){S[s.key]=s.value});
  IL.SET=S;
  IL.SHOW={featured:S.show_featured!=='0',best:S.show_best!=='0'};
  IL.PREVIEW=S.preview_mode!=='0';
  IL.ADMIN=false;
  IL.WA='';
  if(IL.PREVIEW){
    try{
      var sess=await sb.auth.getSession();
      if(sess.data&&sess.data.session){var ia=await sb.rpc('is_admin');IL.ADMIN=ia.data===true}
    }catch(e){}
  }
  if((!IL.PREVIEW||IL.ADMIN)&&S.whatsapp)IL.WA=String(S.whatsapp).replace(/\D/g,'');
  return 'db';
})();
var timeout=new Promise(function(res){setTimeout(function(){res('local')},6000)});
return Promise.race([load,timeout]).catch(function(){return 'local'});
})();
