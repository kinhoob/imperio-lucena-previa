# Estimativa de frete da Império Lucena

A sacola usa uma saída fixa: **Galeria Aurora, Rua Benjamin Constant, 174, Sítio Novo, Olinda/PE (53110-270)**. Com entrega selecionada e a opção de estimar marcada, calcula automaticamente quando rua, número, bairro e cidade (PE) estão preenchidos. Calcula **R$ 1,00 por quilômetro de rota de moto**, arredondando apenas o valor para os centavos. Ex.: 7.400 m → R$ 7,40. Não é cotação da Uber, nem cobra ou chama entregador. O valor final é combinado pela loja no WhatsApp.

Sem endereço confiável ou se o serviço falhar, a sacola mostra “Frete a confirmar pelo WhatsApp” e o pedido segue sem valor estimado. Sem número, em outra UF, com correspondência ambígua, ou para rotas de mais de 150 km, não gera preço; esse limite técnico não define a área em que a loja aceita entregar. Escolher retirada ou desmarcar a opção cancela a consulta e limpa o valor. Endereço alterado invalida instantaneamente a estimativa anterior.

## O que fica guardado

- O código, a regra e a configuração do ponto fixo ficam preparados. O pino correto da saída é configurado uma vez no backend. Não há tabela pré-calculada por endereço, pedido de corrida, cobrança ou configuração em produção neste pacote.
- O valor estimado só fica na tela da aba e entra na mensagem de WhatsApp junto com o endereço quando o cliente registra o pedido, marcado como estimativa. O subtotal é só das peças. A estimativa não é gravada no banco, não muda o total do painel e não é reaproveitada em outra sessão. A cidade, quando informada, segue junto ao bairro no pedido e no WhatsApp. A sacola continua lembrando os campos do pedido no aparelho, como já fazia.
- O backend envia somente os dados indispensáveis à Geoapify: rua, número, bairro e cidade para achar o ponto e coordenadas para traçar a rota. Não envia nome, telefone, observações, itens, código de pedido nem credenciais do cliente. Não há cache de endereços ou registro dos dados no código da função; a tabela da cota guarda só dia, horário e contagem. Geoapify tem suas próprias políticas de retenção.

## Antes de ligar (produção segue intacta)

1. Confirmar o pino exato da entrada/retirada na Galeria Aurora, não o centro do bairro ou do CEP. Usar as coordenadas conferidas como `FREIGHT_ORIGIN_LAT` e `FREIGHT_ORIGIN_LON` nas variáveis da função. O endereço cadastrado não prova o pino.
2. Usar conta da loja ou conta autorizada para um projeto **Geoapify Free exclusivo para esta loja, sem cartão nem upgrade automático**. A chave entra somente em `GEOAPIFY_API_KEY` no Supabase, nunca no navegador nem no Git. Geoapify anuncia 3.000 créditos/dia no plano Free, uso comercial com atribuição. As cotas do provedor são flexíveis e os termos reservam direito a suspensão ou excedente; portanto, confirmar a modalidade da conta e manter o limite interno. O backend reserva até 400 tentativas/dia UTC e uma tentativa por segundo para o projeto, antes de acessar o provedor; são uma geocodificação e uma rota simples por tentativa (em geral até 800 créditos/dia). Não compartilhar a chave com outras funções. Requests que excederem o limite usam o fluxo manual. O endpoint público pode ser abusado para esgotar a disponibilidade do estimador; o limite limita o impacto no provedor, mas não elimina consumo de invocações do Supabase. Monitorar e desligar a função se necessário.
3. Validar com a loja a informação de privacidade ao cliente e as condições de tratamento/transferência sob a LGPD antes de aceitar endereço real. O código usa `api-eu.geoapify.com` (processamento do fornecedor na UE segundo o DPA), e só consulta após a escolha do cliente. O DPA inclui endereço/coordenadas e menciona até 24 horas para detalhes pessoais em circunstâncias normais e até dois meses em casos excepcionais. Isso não substitui a decisão de privacidade da loja e o aviso que ela deve manter.
4. Em projeto de teste, aplicar a migração `20261218213000_freight_estimate_quota.sql`, configurar a função `freight-estimate` e os segredos, e testar a entrega de **estimativa** com endereços públicos numerados de Olinda e Recife. Conferir se a geocodificação encontra o número correto (não basta reconhecer a rua), comparar a distância com um mapa e testar um endereço que não deve casar. Em ambiente separado, adaptar a origem CORS `STOREFRONT` para o domínio do ambiente. Não abrir o WhatsApp nem criar pedido real durante o ensaio.
5. Somente com autorização de publicação e testes reais de mapas aprovados: aplicar a migração e subir a função, testar os endereços públicos permitidos, publicar o frontend, definir o segredo `FREIGHT_ESTIMATE_LIVE = 1` e habilitar `freight_estimate_enabled = '1'` em `public.settings`. O recurso fica escondido se a chave de configuração estiver ausente/desligada ou se o checkout estiver indisponível. Para desativar, volte a configuração para `0`; se precisar interromper chamadas já existentes, remova a chave Geoapify da função também. Não altere a RPC dos pedidos nem os dados do catálogo.

## Testes reproduzíveis

- `node --check app.js`
- `node --experimental-strip-types --test tests/freight-*.test.ts` (Node 22)
- `tsc --noEmit --strict --lib ES2022,DOM --module ESNext --moduleResolution bundler --allowImportingTsExtensions tests/freight-runtime.d.ts supabase/functions/freight-estimate/index.ts`
- Em uma cópia de testes, instale `@electric-sql/pglite`, `playwright-core` e `@supabase/supabase-js@2.120.1` com `npm install --no-save`:
  - `node tests/freight-quota.mjs` (PostgreSQL local em memória).
  - `SCREENSHOTS=/tmp/frete-preview node tests/freight-checkout.mjs` (Chrome/Chromium local, `CHROME_PATH` se necessário; rede interceptada, sem pedidos reais).

## Fontes oficiais consultadas

- Vitrine e endereço: https://imperiolucenacessorios.com.br/
- Geoapify: [preços e atribuição](https://www.geoapify.com/pricing/), [termos](https://www.geoapify.com/terms-and-conditions/), [privacidade](https://www.geoapify.com/privacy-policy/), [DPA](https://www.geoapify.com/data-processing-agreement/), [geocodificação](https://apidocs.geoapify.com/docs/geocoding/forward-geocoding/), [rotas e créditos](https://apidocs.geoapify.com/docs/routing/).
- Alternativas: [Google Maps Routes exige faturamento para produção](https://developers.google.com/maps/documentation/routes/usage-and-billing); [HeiGIT/openrouteservice proíbe transmissão de dados pessoais](https://account.heigit.org/info/tos).
- [ANPD: transferência internacional de dados](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados).
