# Império Lucena Acessórios

A loja estática é publicada pelo GitHub Pages. O Supabase armazena catálogo, estoque, campanhas e pedidos. A página administrativa fica em `admin.html`.

## Recriar o banco em outro projeto

1. Crie um projeto Supabase vazio. Execute `supabase/baseline.sql` no SQL Editor. Esse arquivo inclui as alterações das duas primeiras migrações. As contas, os produtos, os pedidos e as fotos enviadas pela loja precisam de restauração separada.
2. Recrie os usuários administrativos pelo Supabase Auth. No novo banco, substitua a função `public.is_admin()` pela versão abaixo, trocando o UUID pelo identificador do usuário novo. Mantenha a função com `security invoker`.

   ```sql
   create or replace function public.is_admin()
   returns boolean language sql stable security invoker set search_path = ''
   as $$ select auth.uid() in ('00000000-0000-0000-0000-000000000000'::uuid) $$;
   ```

3. Execute `20261216120000_validated_orders.sql` e `20261216120100_remove_direct_order_insert.sql`, nessa ordem. A migração que remove a inserção direta exige que a vitrine já use a função `place_order`.
4. Depois das duas migrações de pedidos, execute `20261216045300_sales_count.sql`. Para esta restauração, a ordem é intencional: a migração de validação também redefine `confirm_order`; rodar a de contagem por último mantém o incremento de vendas, além da baixa de estoque. Não reaplique esse passo em produção sem verificar o histórico e a definição atual da função.
5. No projeto novo, execute em sequência `20261218213000_freight_estimate_quota.sql`, `20261222041800_private_inventory_costs.sql`, `20261222153000_variant_stock.sql` e `20261222204415_catalog_category_index_and_quota_policy.sql`. Confira a [configuração do frete](docs/frete-estimado.md) e o [roteiro de validação das variações](docs/variant-stock-rollout.md). Mantenha os custos em `product_costs` e restaure-os após os produtos correspondentes.
6. Restaure os dados do catálogo e as configurações. Cadastre as categorias antes dos produtos. Restaure as imagens enviadas no bucket `produtos` e ajuste URLs que apontem para o projeto anterior. Mantenha `preview_mode` em `1` até conferir a loja.
7. Atualize `supabase-config.js` com a URL e a chave pública do projeto novo. Confirme o login, a leitura da vitrine e o fluxo de pedidos antes de liberar o envio.

Em produção, aplique apenas migrações pendentes. Guarde os backups do banco e do bucket fora do repositório, com acesso restrito.

## Pedidos

A sacola registra o pedido no Supabase e depois disponibiliza o link para enviar a mensagem pelo WhatsApp. Em caso de falha de rede, a mesma sacola com os mesmos dados reutiliza o identificador da tentativa na sessão da aba. O banco calcula os preços com os dados do catálogo. Peças sem preço continuam sob consulta.

O estoque disponível é revalidado e baixado quando a loja confirma o pedido. Pedidos pendentes não reservam estoque.

## Imagens do site

As imagens do projeto ficam em `assets/`. O arquivo `images.js` associa as chaves usadas pelo catálogo e pelo painel aos arquivos. Fotos enviadas pelo painel continuam no bucket `produtos`.
