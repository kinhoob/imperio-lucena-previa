/* Caminhos públicos e compatibilidade com links de versões anteriores. */
(function(){
  'use strict';
  var categoryPaths = ['riviera','colares','conjuntos','aneis','brincos'];
  function category(id) {
    if(!id)return '/categorias/';
    return categoryPaths.indexOf(id)!==-1
      ? '/categorias/'+id+'/'
      : '/categorias/?'+new URLSearchParams({c:id});
  }
  function normalize(value) {
    var url=new URL(value,location.href);
    if(url.origin!==location.origin)return value;
    if(url.pathname==='/categoria.html'){
      var route=new URL(category(url.searchParams.get('c')),location.origin);
      url.searchParams.delete('c');
      url.searchParams.forEach(function(v,k){route.searchParams.append(k,v)});
      return route.pathname+route.search+url.hash;
    }
    if(url.pathname==='/index.html')return '/'+url.search+url.hash;
    if(url.pathname==='/todos.html')return '/produtos/'+url.search+url.hash;
    return value;
  }
  function currentCategory() {
    var path=location.pathname.split('/').filter(Boolean);
    return path[0]==='categorias'&&categoryPaths.indexOf(path[1])!==-1
      ? path[1]
      : new URLSearchParams(location.search).get('c');
  }
  window.ILRoutes={category:category,normalize:normalize,currentCategory:currentCategory};
  var current=location.pathname+location.search+location.hash;
  var clean=normalize(current);
  if(clean!==current){
    if(location.pathname==='/index.html')history.replaceState(null,'',clean);
    else location.replace(clean);
  }
})();
