/* Dados da vitrine Império Lucena — compartilhados entre a home e as páginas de categoria. */
window.IL=(function(){
"use strict";
/* O número da loja vem do banco (configuração do painel). De propósito NÃO há número neste
   pacote público: se o banco não responder, a vitrine abre em modo prévia e nada é enviado. */
var WA='';
var CATS=[
{id:'riviera',n:'Riviera',sub:'Colares, pulseiras e conjuntos'},
{id:'colares',n:'Colares',sub:'do delicado ao statement'},
{id:'conjuntos',n:'Conjuntos',sub:'colar + pulseira + brinco'},
{id:'aneis',n:'Anéis',sub:'inclusive com a sua inicial'},
{id:'brincos',n:'Brincos',sub:'para todos os gostos'}
];
/* Variações opcionais de cada peça (escolhidas antes de ir para a seleção):
   t:'letters' letra A-Z · t:'size' aro de anel · t:'choices' lista fixa · t:'text' campo livre */
var SIZES=['Não sei, a loja me ajuda','12','13','14','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30','31','32','33','34'];
var ITEMS=[
{id:'conjunto-riviera-ouro',c:'riviera',n:'Conjunto Riviera Dourada',d:'Colar e pulseira riviera com brilho intenso, e brincos ponto de luz a combinar.',img:'riviera-ouro-conjunto',av:'Consulte disponibilidade'},
{id:'riviera-ouro-close',c:'riviera',n:'Riviera Dourada — colar e pulseira',d:'O clássico das rivieras, com brilho de ponta a ponta. Use juntas ou separadas.',img:'riviera-ouro-close',av:'Consulte disponibilidade'},
{id:'conjunto-riviera-prata',c:'riviera',n:'Conjunto Riviera Prateada',d:'Colar e pulseira riviera na versão prateada, com brincos ponto de luz. Um brilho de festa.',img:'riviera-prata',av:'Consulte disponibilidade'},
{id:'colar-riviera-bust',c:'riviera',n:'Colar Riviera — ouro ou prata',d:'O colar riviera que veste qualquer decote, nas versões dourada e prateada.',img:'riviera-bust',av:'Dois tons',opts:[{k:'tom',l:'Tom',t:'choices',c:['Dourado','Prateado'],req:1}]},
{id:'colares-delicados',c:'colares',n:'Colares delicados com ponto de cor',d:'Correntes fininhas com detalhes em tons de verde, perfeitas para mix de colares.',img:'colares-delicados',av:'Vários modelos',opts:[{k:'modelo',l:'Algum modelo chamou sua atenção?',t:'text',ph:'Conte pra loja qual você gostou (opcional)'}]},
{id:'colar-verde',c:'colares',n:'Colar de pedras verde-oliva',d:'Corrente prateada com detalhes em tom verde-oliva. Elegante sem esforço.',img:'colar-verde',av:'Consulte disponibilidade'},
{id:'conjunto-coracao',c:'conjuntos',n:'Conjunto Coração Dourado',d:'Colar e pulseira de elos em formato de coração, com anéis a combinar.',img:'coracao',b:'Veste super bem',av:'Consulte disponibilidade'},
{id:'conjunto-verde',c:'conjuntos',n:'Conjunto Pedra Verde — colar e brincos',d:'O colar verde-oliva com os brincos combinando: conjunto completo para ocasiões.',img:'conjunto-verde',av:'Conjunto completo'},
{id:'aneis-par',c:'aneis',n:'Anéis Gota — ouro e prata',d:'Par de anéis em formato de gota, um dourado e um prateado, para usar juntos ou separados.',img:'aneis-par',av:'Consulte tamanhos',opts:[{k:'tamanho',l:'Tamanho do aro',t:'choices',c:SIZES}]},
{id:'aneis-inicial',c:'aneis',n:'Anel Inicial',d:'O anel domo com a sua letra. Várias iniciais — a loja confirma o tamanho ideal.',img:'aneis-bandeja',b:'Com a sua letra',av:'Consulte tamanhos',opts:[{k:'letra',l:'Letra',t:'letters',req:1},{k:'tamanho',l:'Tamanho do aro',t:'choices',c:SIZES}]},
{id:'brinco-estrela',c:'brincos',n:'Brinco Estrela do Mar',d:'Estrela do mar dourada em várias cores: escolha a sua.',img:'estrela',b:'Várias cores',av:'Cores variadas',opts:[{k:'cor',l:'Cor desejada',t:'text',ph:'Ex.: vermelha, azul, branca...'}]}
];
var FEAT=[{id:'conjunto-riviera-ouro',no:'01'},{id:'conjunto-coracao',no:'02'},{id:'conjunto-riviera-prata',no:'03'}];
var BEST=['aneis-inicial','colar-riviera-bust','colares-delicados','brinco-estrela'];
return {WA:WA,CATS:CATS,ITEMS:ITEMS,FEAT:FEAT,BEST:BEST,PREVIEW:true,ADMIN:false};
})();
