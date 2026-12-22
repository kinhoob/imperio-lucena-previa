# Histórico do Supabase em 22/12/2026

O histórico remoto não é uma fila de scripts a reaplicar. Esta tabela relaciona os efeitos verificados em produção aos arquivos locais. A equivalência funcional parcial não garante igualdade de todas as definições SQL.

| Arquivo local | Registro remoto ou efeito observado |
|---|---|
| 20261214222000_product_wholesale_prices | product_wholesale_prices presente, incluída no baseline |
| 20261215180000_campaign_banners | 20261215234331 campaign_banners, incluída no baseline |
| 20261216120000_validated_orders | 20261216030825 validated_orders, pedido criado via place_order |
| 20261216120100_remove_direct_order_insert | 20261216044517 require_validated_checkout, anon sem INSERT em orders |
| 20261216045300_sales_count | incremento verificado em confirm_order |
| 20261218213000_freight_estimate_quota | tabela privada e reserva da cotação verificadas |
| 20261222041800_private_inventory_costs | product_costs presente com RLS |
| 20261222153000_variant_stock | baixa de estoque por opção verificada |
| 20261222204415_catalog_category_index_and_quota_policy | versão e nome idênticos no histórico, índice válido e política restritiva |

Para restauração nova siga a ordem do README. Antes de automatizar o deploy no banco existente, compare o esquema restaurado e o remoto, inclusive funções, permissões e políticas. Preserve os registros históricos. Não execute db push com as versões antigas sem essa comparação.
