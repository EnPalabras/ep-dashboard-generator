# Base de datos de En Palabras (v2) — guía para consultar

Postgres, sólo lectura. Dos schemas: `public` (ventas, pagos, envíos, stock: lo escribe
`en-palabras-core`) y `analytics` (marketing y tráfico: lo escribe el batch del generador cada 12 h).
Fechas en `timestamptz` (UTC): para agrupar por día de Argentina usá
`(placed_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date`. Plata en pesos, `double precision`.

## Ventas (`public`)

- `channels`: `id` = `tiendanube`, `mercadolibre`, `coshowroom`, `mayoristas` (con intake hoy) y
  `empresas`, `empretienda`, `bioferia`, `personal`, `regalo` (sólo historia, importados del sistema viejo).
- `orders`: una fila por orden. Clave natural `(channel, channel_order_id)`.
  - `placed_at` es **la fecha de negocio** (cuándo se hizo la compra). Reportá por `placed_at`, no por `created_at`.
  - `status`: `open`, `closed`, `cancelled`. En Mercado Libre nunca llega a `closed`.
  - `total`, `subtotal`, `discount_total`, `shipping_total`. `channel_order_number` es el número que ve
    el cliente (TN `#107071`); ML no tiene.
  - Filtrá siempre `deleted_at IS NULL`.
  - Atribución de TN: `landing_page`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`.
  - Los packs de ML son una sola orden (`channel_order_id` = `pack_id`).
- **Una venta** = orden no cancelada con al menos un pago `paid`:
  ```sql
  WHERE o.deleted_at IS NULL AND o.status <> 'cancelled'
    AND EXISTS (SELECT 1 FROM order_payments p WHERE p.order_id = o.id AND p.status = 'paid')
  ```
  Con esto los pedidos de Tienda Nube por mes coinciden con los de la tienda.
- `order_items`: renglones (`quantity`, `unit_price`, `product_name`, `sku` tal como lo manda el canal,
  `variant_id` → `product_variants` → `products`). `variant_id` null en un combo de TN es a propósito.
  `source` dice si el renglón vino de cross-sell.
- `order_payments`: un pago por fila. `status` (`pending`, `authorized`, `paid`, `voided`, `refunded`,
  `abandoned`), `payment_method` (`cash`, `credit_card`, `debit_card`, `prepaid_card`, `transfer`,
  `wallet`, `voucher`, `free`, `other`), `gateway`, `gross_amount` (lo que pagó el cliente),
  `net_amount` (lo que nos queda después de comisiones), `installments`, `paid_at`.
- `payment_charges`: comisiones, impuestos y financiación de cada pago (`type`, `amount`). Ahí vive la
  comisión de ML y de Mercado Pago, no en los ítems.
- `order_discounts`: descuentos con la granularidad que da el canal (`promotion`, `coupon`, `gateway`). No se prorratean.
- `order_shipping` (`carrier` elegido, `carrier_real` = quién lo llevó; leé `coalesce(carrier_real, carrier)`,
  `shipping_mode` `ship`/`pickup`), `order_shipping_events` (historia: `delivered`, `returned`, …),
  `order_shipping_address`.
- `customers`: por canal (`(channel, channel_customer_id)`): la misma persona en TN y en ML son dos filas.
- `products`, `product_variants`, `skus`, `sku_aliases` (traduce el `sku` de cada sistema al canónico),
  `sku_components` (cajas/combos).
- `stock_snapshots`: foto diaria de stock por depósito (`urbano`, `shipnow`, `mercadolibre` Full, `coshowroom`).
- `sales_projections` / `sales_vs_projections`: proyección de ventas por día, canal y SKU.
- `logistics_charges`: costos de logística por proveedor (ShipNow, Urbano, CoShowroom), con `order_id` cuando se pudo vincular.

## Marketing y tráfico (`analytics`)

- `ga4_landing_daily`: GA4 por día × landing page × canal × source × medium: `sessions`,
  `engaged_sessions`, `transactions` (compras), `purchase_revenue`. Es la tabla para conversión por página o canal.
- `ga4_traffic_daily`: GA4 por día × canal × source × medium, con usuarios y duración. Su `conversions`
  suma **todos** los key events, no sólo compras: para ventas usá `transactions` de `ga4_landing_daily`.
- `ga4_site_daily`: totales del sitio por día sin abrir por fuente (`total_users` sin duplicar, `sessions`,
  `page_views`, `avg_session_duration`, `bounce_rate`). Es lo que muestra Estadísticas Nube. Para un rango
  sumá sesiones y páginas, y ponderá duración y rebote por sesiones; los usuarios de varios días no se suman.
- `ga4_device_region_daily`: lo mismo por día × `device_category` × `country` × `region` (provincia).
- `ga4_events_daily`, `events_per_month_page`, `checkout_dropoff_funnel`, `users_cr_by_product`, `sessions_per_month`.
- `meta_account_daily`: Meta a nivel cuenta por día (`amount_spent`, `purchase`, `purchase_value`,
  `link_click`, reach). Para totales de Meta usá esta. Hay dos cuentas (`account_id`): la vieja hasta
  mediados de sep-2026 y la nueva desde el 11/09/2026; sumalas.
- `meta_campaign_insights`: por anuncio y día (`campaign_name`, `adset_name`, `ad_name`, `spend`,
  `purchase`, …). `reach` y `frequency` no se suman entre filas.
- `meta_platform_insights` (por plataforma/ubicación), `meta_ad_entities` (estado actual de cada anuncio).
- `meta_ad_video_daily`: video por anuncio y día (`video_3s_views`, `video_p25`…`video_p100`, `thruplays`,
  `avg_watch_seconds`). Sólo anuncios con video.
- `meta_ad_demographics` (por `age` × `gender`) y `meta_ad_regions` (por `region`): gasto, clics y compras
  por anuncio y día. `reach` no se suma entre filas.
- `google_ads_daily`: costo, clics e impresiones por campaña y día. **Sale de GA4** (cuenta vinculada):
  `key_events` no son las conversiones de Google Ads. Campañas: `EP_Pmax_*`, `EP_Search_*`, el resto Shopping/Video.
  Para todo lo propio de Google Ads (conversiones, cuota de impresiones, presupuesto) usá las `gads_*`.
- `ga4_transactions`: una fila por compra de GA4 (`transaction_id` = número de orden de Tiendanube) con la
  sesión que la trajo: `source_medium`, `campaign_name`, `google_ads_campaign_name`, `landing_page`,
  `purchase_revenue`. Desde jun-2024. Una compra puede aparecer en más de una fila (~1%).

## Google Ads directo (`gads_*`, desde la API de Google Ads)

Desde jun-2024, cuenta `567-128-6615`. Montos en pesos. Son los números de la interfaz de Google Ads (no
de GA4). `conversions` son las conversiones de Google Ads, imputadas a la **fecha del clic**; las
`*_by_conversion_date` las imputan al día en que ocurrió la compra. Google sigue sumando conversiones a días
pasados: los últimos 45 días se reescriben en cada corrida, así que los días recientes todavía crecen.
Sólo `campaign_id` en casi todas: el nombre sale de `gads_campaign_daily` o `gads_campaign_config`.

Métricas por día (todas con `cost`, `clicks`, `impressions`, `conversions`, `conversions_value`):
- `gads_campaign_daily`: por campaña. Además `all_conversions`, `conversions_by_conversion_date` y la cuota
  de impresiones de búsqueda (`search_impression_share`, `search_budget_lost_impression_share` = perdida por
  presupuesto, `search_rank_lost_impression_share` = perdida por ranking, y las variantes `top`/`absolute_top`),
  como fracción 0–1. Sólo campañas de Búsqueda y PMax las tienen; en el resto son null. No se promedian
  entre días ni campañas: ponderá por impresiones.
- `gads_campaign_device_daily` (`device`), `gads_campaign_hourly` (`hour` 0–23, hora argentina).
- `gads_location_daily`: por `region_id` (provincia) y `country_id`; el nombre está en `gads_geo_targets`
  (`geo_target_id`). Es la ubicación del usuario, no la segmentada.
- `gads_conversion_lag_daily`: conversiones por `conversion_action_name` y `lag_bucket` (días entre el clic y
  la conversión, `LESS_THAN_ONE_DAY`, `ONE_TO_TWO_DAYS`, …). Para la curva de maduración.
- `gads_search_terms_daily`: términos de búsqueda de campañas de Búsqueda (`search_term`, `match_type`,
  `status` = si se agregó o excluyó).
- `gads_pmax_search_insights`: categorías de búsqueda de PMax por **mes** (`month`, `period_to`), no por día:
  Google no las abre por día. `category_label` vacío = búsquedas sin categoría.
- `gads_product_daily`: por producto de Shopping/PMax (`product_item_id` = id de variante de TN,
  `product_title`, `product_type_l1`, `custom_attribute0..4`).
- `gads_asset_group_daily`: grupos de recursos de PMax con `ad_strength` del día.
- `gads_keyword_daily`: por palabra clave, con el nivel de calidad **de ese día** (`quality_score` 1–10,
  `creative_quality`, `landing_page_quality`, `predicted_ctr`: `BELOW_AVERAGE`/`AVERAGE`/`ABOVE_AVERAGE`).
- `gads_landing_page_daily`: por URL final expandida. Sólo filas con costo. Su costo total no cuadra con el de
  campañas: no lo sumes como inversión.

Fotos de configuración (una por día en `snapshot_date`, desde dic-2026; filtrá por la fecha que quieras):
- `gads_campaign_config`: presupuesto diario (`daily_budget`), estrategia de puja, `target_cpa`, `target_roas`,
  `primary_status` y `primary_status_reasons` (array; `BUDGET_CONSTRAINED` = limitada por presupuesto).
- `gads_asset_group_assets` (textos, imágenes y videos de PMax con su `primary_status`; Google ya no da la
  etiqueta Best/Good/Low), `gads_asset_group_listing_filters` (filtros de productos, `case_value` JSON),
  `gads_asset_group_signals` (temas de búsqueda y públicos).
- `gads_keyword_quality`: nivel de calidad actual de cada palabra clave activa.
- `gads_recommendations` (pendientes, con `potential_metrics`), `gads_recommendation_subscriptions` (tipos
  que se aplican solos; vacía = ninguno).
- `gads_campaign_negatives`, `gads_shared_sets`, `gads_shared_criteria` (palabras de cada lista),
  `gads_campaign_shared_sets` (qué lista usa cada campaña).
- `gads_assets` (sitelinks, textos destacados, promociones, precios, fragmentos; `detail` JSON) y
  `gads_campaign_assets` (en qué campaña está cada uno).

Catálogos e historia:
- `gads_conversion_actions`: acciones de conversión (`primary_for_goal`, `counting_type`, `status`).
- `gads_change_events`: historial de cambios desde nov-2026 (la API sólo guarda 30 días, se va acumulando).
  `client_type` distingue quién cambió: `GOOGLE_ADS_WEB_CLIENT` (una persona en la interfaz),
  `GOOGLE_ADS_AUTOMATED_RULE`, `GOOGLE_ADS_RECOMMENDATIONS` / `GOOGLE_ADS_RECOMMENDATIONS_AUTO_APPLY`,
  `GOOGLE_ADS_API`, etc. `old_resource`/`new_resource` son JSON con sólo los campos que cambiaron
  (`changed_fields`); los montos ahí vienen en micros.
- `tiktok_ads_daily` (desde ago-2025), `mercadolibre_ads_daily` (Product Ads de ML).
- `combined_report_by_day`: inversión diaria de todos los canales juntos.
- `gsc_site_daily`, `gsc_page_daily`, `gsc_query_daily`: Google Search Console.
- `instagram_by_day`, `instagram_posts`: orgánico de Instagram. Los clics en la bio de `instagram_by_day` son
  del día, sin saber qué post los trajo. Por post, `instagram_posts` tiene `profile_visits`, `follows`,
  `profile_activity` y `bio_link_clicks` (clics en el link de la bio después de ver el post): **sólo para
  imágenes y carruseles** (`media_product_type = 'FEED'`); en reels Instagram no los da y quedan null.
- `instagram_stories`: una fila por historia desde el 2026-12-01 (`date` en hora argentina). `link_clicks` son
  los toques en el sticker de link, `bio_link_clicks` los clics en la bio después de verla, y `navigation` se
  abre en `tap_forward` (avances), `tap_back` (retrocesos), `tap_exit` (salidas) y `swipe_forward` (pase a la
  siguiente cuenta). Son los números de la última lectura antes de que la historia venciera.
- `fx_rates_daily`: dólar por día y `casa` (`oficial`, `mayorista`, `blue`, `mep`, `ccl`, `tarjeta`, `cripto`),
  `compra` y `venta`. `fx_rates_calendar` repite la última cotización en los días sin dato.
- `logistics_spending`, `cmv_products`, `marketing_spend_manual`, `influencer_costs`: planillas manuales viejas.

## Etiquetas de GA4

"Meta pago" junta `facebook / paid_social`, `ig / paid`, `fb / paid` y las variantes por ubicación
(`ig / Instagram_Stories`, …); "TikTok pago" es `tiktok / paid` y `tiktok / paid_social`. Las
etiquetas cambiaron a mediados de sep-2025. "Cross-network" en GA4 es Google PMax.
