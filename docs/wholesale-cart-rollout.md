# Atacado na sacola

- Seis peças das categorias comuns podem misturar modelos. Rivieras contam separadamente: seis da categoria `riviera`.
- Cada linha usa o atacado cadastrado se o grupo tiver seis ou mais e o valor não for maior que o de varejo ou promoção em vigor. Preço em branco não vira desconto. A média mostrada é informativa: subtotal das linhas com atacado dividido pela quantidade dessas linhas, arredondado só para exibição. O valor a pagar é a soma dos subtotais, sem reaplicar a média arredondada.
- O painel já mantém os preços por produto. A sacola consulta o servidor; registro e mensagem de WhatsApp usam o preço calculado, não um valor enviado pelo navegador. Pedidos registrados antes da mudança mantêm seu preço. Não muda confirmação, baixa do estoque, frete nem desconto promocional.
- Não anuncia condições de garantia adicional.

## Publicação

1. Confira a base de `main`, o catálogo e os preços cadastrados, a categoria `riviera`, e as definições e permissões de `private.place_order`, `public.place_order`, `public.confirm_order` e `public.save_product_prices`. Não aplique de novo migrações anteriores.
2. Rode `node tests/wholesale-cart-db.mjs`, `node tests/variant-stock-db.mjs`, `node tests/wholesale-cart-ui.mjs`, `node tests/variant-stock-ui.mjs` e `node tests/freight-checkout.mjs`. A migração `20261223133500_wholesale_cart.sql` é transacional, não muda preços nem ativa a regra.
3. Aplique somente a migração versionada. Verifique as funções e permissões, o envio legado enquanto desligado e que `public.confirm_order` permanece igual. Publique os arquivos web e compare a versão servida com a revisão esperada. Valide 390 px e desktop com dados de demonstração e pedidos simulados.
4. Ative `wholesale_cart_rule = 'seis-por-grupo-v1'` em `public.settings`. Confira a sacola real em modo anônimo sem registrar pedidos e compare o total com a leitura do servidor. Se faltar algum preço, informe à loja em vez de completar.
5. Só depois valide e ative, separadamente, `wholesale_notice_rule = 'seis-por-grupo-v1'`. A faixa anuncia peças comuns selecionadas; não promete atacado para Rivieras ou peças sem preço.

## Pausa

Atualize `wholesale_cart_rule` e `wholesale_notice_rule` para `0` numa transação. A vitrine recarregada volta ao preço de varejo/promoção; páginas antigas com orçamento ativo não confirmam novos pedidos com o valor anterior. Um pedido já registrado continua sendo retornado pelo mesmo identificador e com o preço anterior. Não apague valores do catálogo, itens de pedidos nem dados de estoque. Enquanto a migração estiver instalada, mantenha os RPCs para os navegadores em cache.
