/* Dados da vitrine Império Lucena — compartilhados entre a home e as páginas de categoria. */
window.IL=(function(){
"use strict";
/* >>> NÚMERO DA LOJA: preencher com o WhatsApp da Império Lucena (DDI+DDD+número, só dígitos). Ex.: '5581999999999' */
var WA='';
var CATS=[
{id:'riviera',n:'Riviera',sub:'Colares, pulseiras e conjuntos'},
{id:'colares',n:'Colares',sub:'do delicado ao statement'},
{id:'conjuntos',n:'Conjuntos',sub:'colar + pulseira + brinco'},
{id:'aneis',n:'Anéis',sub:'inclusive com a sua inicial'},
{id:'brincos',n:'Brincos',sub:'para todos os gostos'}
];
var ITEMS=[
{id:'conjunto-riviera-ouro',c:'riviera',n:'Conjunto Riviera Dourada',d:'Colar e pulseira riviera com brilho intenso, e brincos ponto de luz a combinar.',img:'riviera-ouro-conjunto',b:'O queridinho da loja',av:'Poucas unidades'},
{id:'riviera-ouro-close',c:'riviera',n:'Riviera Dourada — colar e pulseira',d:'O clássico das rivieras, com brilho de ponta a ponta. Use juntas ou separadas.',img:'riviera-ouro-close',av:'Poucas unidades'},
{id:'conjunto-riviera-prata',c:'riviera',n:'Conjunto Riviera Prateada',d:'Colar e pulseira riviera na versão prateada, com brincos ponto de luz. Um brilho de festa.',img:'riviera-prata',av:'Poucas unidades'},
{id:'colar-riviera-bust',c:'riviera',n:'Colar Riviera — ouro ou prata',d:'O colar riviera que veste qualquer decote, nas versões dourada e prateada.',img:'riviera-bust',av:'Dois tons'},
{id:'colares-delicados',c:'colares',n:'Colares delicados com ponto de cor',d:'Correntes fininhas com detalhes em tons de verde, perfeitas para mix de colares.',img:'colares-delicados',av:'Vários modelos'},
{id:'colar-verde',c:'colares',n:'Colar de pedras verde-oliva',d:'Corrente prateada com detalhes em tom verde-oliva. Elegante sem esforço.',img:'colar-verde',av:'Poucas unidades'},
{id:'conjunto-coracao',c:'conjuntos',n:'Conjunto Coração Dourado',d:'Colar e pulseira de elos em formato de coração, com anéis a combinar.',img:'coracao',b:'Veste super bem',av:'Poucas unidades'},
{id:'conjunto-verde',c:'conjuntos',n:'Conjunto Pedra Verde — colar e brincos',d:'O colar verde-oliva com os brincos combinando: conjunto completo para ocasiões.',img:'conjunto-verde',av:'Conjunto completo'},
{id:'aneis-par',c:'aneis',n:'Anéis Gota — ouro e prata',d:'Par de anéis em formato de gota, um dourado e um prateado, para usar juntos ou separados.',img:'aneis-par',av:'Consulte tamanhos'},
{id:'aneis-inicial',c:'aneis',n:'Anel Inicial',d:'O anel domo com a sua letra. Várias iniciais — a loja confirma o tamanho ideal.',img:'aneis-bandeja',b:'Com a sua letra',av:'Consulte tamanhos'},
{id:'brinco-estrela',c:'brincos',n:'Brinco Estrela do Mar',d:'Estrela do mar dourada em várias cores: escolha a sua.',img:'estrela',b:'Várias cores',av:'Cores variadas'}
];
var FEAT=[{id:'conjunto-riviera-ouro',no:'01'},{id:'conjunto-coracao',no:'02'},{id:'conjunto-riviera-prata',no:'03'}];
var BEST=['aneis-inicial','colar-riviera-bust','colares-delicados','brinco-estrela'];
return {WA:WA,CATS:CATS,ITEMS:ITEMS,FEAT:FEAT,BEST:BEST};
})();
