-- Google Ads directo desde su API (src/batch/google-ads-api). Sólo v2. Montos en pesos (cost_micros / 1e6).
-- Las *_daily se reescriben los últimos 45 días en cada corrida; las de snapshot_date son una foto por día;
-- gads_change_events acumula lo que la API borra a los 30 días. google_ads_daily (de GA4) sigue aparte.

CREATE TABLE IF NOT EXISTS gads_campaign_daily (
  date                                    DATE        NOT NULL,
  campaign_id                             TEXT        NOT NULL,
  campaign_name                           TEXT        NOT NULL,
  status                                  TEXT,
  channel_type                            TEXT,
  bidding_strategy_type                   TEXT,
  cost                                    NUMERIC     NOT NULL DEFAULT 0,
  clicks                                  INTEGER     NOT NULL DEFAULT 0,
  impressions                             INTEGER     NOT NULL DEFAULT 0,
  conversions                             NUMERIC     NOT NULL DEFAULT 0,
  conversions_value                       NUMERIC     NOT NULL DEFAULT 0,
  all_conversions                         NUMERIC     NOT NULL DEFAULT 0,
  all_conversions_value                   NUMERIC     NOT NULL DEFAULT 0,
  conversions_by_conversion_date          NUMERIC     NOT NULL DEFAULT 0,
  conversions_value_by_conversion_date    NUMERIC     NOT NULL DEFAULT 0,
  search_impression_share                 NUMERIC,
  search_budget_lost_impression_share     NUMERIC,
  search_rank_lost_impression_share       NUMERIC,
  search_top_impression_share             NUMERIC,
  search_absolute_top_impression_share    NUMERIC,
  search_budget_lost_top_impression_share NUMERIC,
  search_rank_lost_top_impression_share   NUMERIC,
  updated_at                              TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, campaign_id)
);

CREATE TABLE IF NOT EXISTS gads_campaign_device_daily (
  date              DATE        NOT NULL,
  campaign_id       TEXT        NOT NULL,
  device            TEXT        NOT NULL,
  cost              NUMERIC     NOT NULL DEFAULT 0,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, campaign_id, device)
);

CREATE TABLE IF NOT EXISTS gads_campaign_hourly (
  date              DATE        NOT NULL,
  hour              SMALLINT    NOT NULL,
  campaign_id       TEXT        NOT NULL,
  cost              NUMERIC     NOT NULL DEFAULT 0,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, hour, campaign_id)
);

CREATE TABLE IF NOT EXISTS gads_location_daily (
  date              DATE        NOT NULL,
  campaign_id       TEXT        NOT NULL,
  country_id        TEXT        NOT NULL,
  region_id         TEXT        NOT NULL,
  cost              NUMERIC     NOT NULL DEFAULT 0,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, campaign_id, country_id, region_id)
);

CREATE TABLE IF NOT EXISTS gads_conversion_lag_daily (
  date                   DATE        NOT NULL,
  campaign_id            TEXT        NOT NULL,
  conversion_action_name TEXT        NOT NULL,
  lag_bucket             TEXT        NOT NULL,
  conversions            NUMERIC     NOT NULL DEFAULT 0,
  conversions_value      NUMERIC     NOT NULL DEFAULT 0,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, campaign_id, conversion_action_name, lag_bucket)
);

CREATE TABLE IF NOT EXISTS gads_search_terms_daily (
  date              DATE        NOT NULL,
  campaign_id       TEXT        NOT NULL,
  ad_group_id       TEXT        NOT NULL,
  search_term       TEXT        NOT NULL,
  match_type        TEXT        NOT NULL,
  status            TEXT,
  cost              NUMERIC     NOT NULL DEFAULT 0,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, campaign_id, ad_group_id, search_term, match_type)
);

CREATE TABLE IF NOT EXISTS gads_pmax_search_insights (
  month             DATE        NOT NULL,
  period_to         DATE        NOT NULL,
  campaign_id       TEXT        NOT NULL,
  insight_id        TEXT        NOT NULL,
  category_label    TEXT        NOT NULL,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (month, campaign_id, insight_id)
);

CREATE TABLE IF NOT EXISTS gads_product_daily (
  date              DATE        NOT NULL,
  campaign_id       TEXT        NOT NULL,
  product_item_id   TEXT        NOT NULL,
  product_title     TEXT,
  product_type_l1   TEXT,
  custom_attribute0 TEXT,
  custom_attribute1 TEXT,
  custom_attribute2 TEXT,
  custom_attribute3 TEXT,
  custom_attribute4 TEXT,
  cost              NUMERIC     NOT NULL DEFAULT 0,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, campaign_id, product_item_id)
);

CREATE TABLE IF NOT EXISTS gads_asset_group_daily (
  date              DATE        NOT NULL,
  asset_group_id    TEXT        NOT NULL,
  campaign_id       TEXT        NOT NULL,
  asset_group_name  TEXT,
  status            TEXT,
  ad_strength       TEXT,
  cost              NUMERIC     NOT NULL DEFAULT 0,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, asset_group_id)
);

CREATE TABLE IF NOT EXISTS gads_keyword_daily (
  date                 DATE        NOT NULL,
  campaign_id          TEXT        NOT NULL,
  ad_group_id          TEXT        NOT NULL,
  criterion_id         TEXT        NOT NULL,
  keyword              TEXT,
  match_type           TEXT,
  status               TEXT,
  quality_score        SMALLINT,
  creative_quality     TEXT,
  landing_page_quality TEXT,
  predicted_ctr        TEXT,
  cost                 NUMERIC     NOT NULL DEFAULT 0,
  clicks               INTEGER     NOT NULL DEFAULT 0,
  impressions          INTEGER     NOT NULL DEFAULT 0,
  conversions          NUMERIC     NOT NULL DEFAULT 0,
  conversions_value    NUMERIC     NOT NULL DEFAULT 0,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, ad_group_id, criterion_id)
);

CREATE TABLE IF NOT EXISTS gads_landing_page_daily (
  date              DATE        NOT NULL,
  campaign_id       TEXT        NOT NULL,
  url               TEXT        NOT NULL,
  cost              NUMERIC     NOT NULL DEFAULT 0,
  clicks            INTEGER     NOT NULL DEFAULT 0,
  impressions       INTEGER     NOT NULL DEFAULT 0,
  conversions       NUMERIC     NOT NULL DEFAULT 0,
  conversions_value NUMERIC     NOT NULL DEFAULT 0,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, campaign_id, url)
);

CREATE TABLE IF NOT EXISTS gads_campaign_config (
  snapshot_date         DATE        NOT NULL,
  campaign_id           TEXT        NOT NULL,
  campaign_name         TEXT        NOT NULL,
  status                TEXT,
  serving_status        TEXT,
  primary_status        TEXT,
  primary_status_reasons TEXT[]     NOT NULL DEFAULT '{}',
  channel_type          TEXT,
  bidding_strategy_type TEXT,
  portfolio_strategy_id TEXT,
  budget_id             TEXT,
  daily_budget          NUMERIC,
  budget_delivery       TEXT,
  budget_shared         BOOLEAN,
  target_cpa            NUMERIC,
  target_roas           NUMERIC,
  start_date_time       TEXT,
  end_date_time         TEXT,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, campaign_id)
);

CREATE TABLE IF NOT EXISTS gads_asset_group_assets (
  snapshot_date          DATE        NOT NULL,
  asset_group_id         TEXT        NOT NULL,
  campaign_id            TEXT,
  asset_id               TEXT        NOT NULL,
  field_type             TEXT        NOT NULL,
  asset_type             TEXT,
  status                 TEXT,
  primary_status         TEXT,
  primary_status_reasons TEXT[]      NOT NULL DEFAULT '{}',
  source                 TEXT,
  text                   TEXT,
  url                    TEXT,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, asset_group_id, asset_id, field_type)
);

CREATE TABLE IF NOT EXISTS gads_asset_group_listing_filters (
  snapshot_date    DATE        NOT NULL,
  asset_group_id   TEXT        NOT NULL,
  filter_id        TEXT        NOT NULL,
  parent_filter_id TEXT,
  type             TEXT,
  listing_source   TEXT,
  case_value       JSONB,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, asset_group_id, filter_id)
);

CREATE TABLE IF NOT EXISTS gads_asset_group_signals (
  snapshot_date   DATE        NOT NULL,
  asset_group_id  TEXT        NOT NULL,
  signal_id       TEXT        NOT NULL,
  search_theme    TEXT,
  audience_id     TEXT,
  approval_status TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, asset_group_id, signal_id)
);

CREATE TABLE IF NOT EXISTS gads_keyword_quality (
  snapshot_date      DATE        NOT NULL,
  campaign_id        TEXT        NOT NULL,
  ad_group_id        TEXT        NOT NULL,
  criterion_id       TEXT        NOT NULL,
  keyword            TEXT,
  match_type         TEXT,
  status             TEXT,
  quality_score      SMALLINT,
  creative_quality   TEXT,
  post_click_quality TEXT,
  predicted_ctr      TEXT,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, ad_group_id, criterion_id)
);

CREATE TABLE IF NOT EXISTS gads_recommendations (
  snapshot_date     DATE        NOT NULL,
  recommendation_id TEXT        NOT NULL,
  type              TEXT        NOT NULL,
  campaign_id       TEXT,
  dismissed         BOOLEAN     NOT NULL DEFAULT false,
  base_metrics      JSONB,
  potential_metrics JSONB,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, recommendation_id)
);

CREATE TABLE IF NOT EXISTS gads_recommendation_subscriptions (
  snapshot_date      DATE        NOT NULL,
  type               TEXT        NOT NULL,
  status             TEXT,
  created_at_google  TEXT,
  modified_at_google TEXT,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, type)
);

CREATE TABLE IF NOT EXISTS gads_campaign_negatives (
  snapshot_date DATE        NOT NULL,
  campaign_id   TEXT        NOT NULL,
  criterion_id  TEXT        NOT NULL,
  type          TEXT,
  keyword       TEXT,
  match_type    TEXT,
  status        TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, campaign_id, criterion_id)
);

CREATE TABLE IF NOT EXISTS gads_shared_sets (
  snapshot_date DATE        NOT NULL,
  shared_set_id TEXT        NOT NULL,
  name          TEXT,
  type          TEXT,
  status        TEXT,
  member_count  INTEGER,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, shared_set_id)
);

CREATE TABLE IF NOT EXISTS gads_shared_criteria (
  snapshot_date DATE        NOT NULL,
  shared_set_id TEXT        NOT NULL,
  criterion_id  TEXT        NOT NULL,
  type          TEXT,
  keyword       TEXT,
  match_type    TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, shared_set_id, criterion_id)
);

CREATE TABLE IF NOT EXISTS gads_campaign_shared_sets (
  snapshot_date DATE        NOT NULL,
  campaign_id   TEXT        NOT NULL,
  shared_set_id TEXT        NOT NULL,
  status        TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, campaign_id, shared_set_id)
);

CREATE TABLE IF NOT EXISTS gads_assets (
  snapshot_date   DATE        NOT NULL,
  asset_id        TEXT        NOT NULL,
  type            TEXT,
  name            TEXT,
  text            TEXT,
  final_url       TEXT,
  approval_status TEXT,
  detail          JSONB,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, asset_id)
);

CREATE TABLE IF NOT EXISTS gads_campaign_assets (
  snapshot_date DATE        NOT NULL,
  campaign_id   TEXT        NOT NULL,
  asset_id      TEXT        NOT NULL,
  field_type    TEXT        NOT NULL,
  status        TEXT,
  source        TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, campaign_id, asset_id, field_type)
);

CREATE TABLE IF NOT EXISTS gads_conversion_actions (
  conversion_action_id   TEXT        PRIMARY KEY,
  name                   TEXT        NOT NULL,
  category               TEXT,
  status                 TEXT,
  type                   TEXT,
  primary_for_goal       BOOLEAN,
  counting_type          TEXT,
  origin                 TEXT,
  include_in_conversions BOOLEAN,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gads_geo_targets (
  geo_target_id  TEXT        PRIMARY KEY,
  name           TEXT        NOT NULL,
  canonical_name TEXT,
  country_code   TEXT,
  target_type    TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gads_change_events (
  change_id      TEXT        PRIMARY KEY,
  changed_at     TIMESTAMPTZ NOT NULL,
  resource_type  TEXT,
  operation      TEXT,
  changed_fields TEXT,
  old_resource   JSONB,
  new_resource   JSONB,
  campaign_id    TEXT,
  ad_group_id    TEXT,
  client_type    TEXT,
  user_email     TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gads_change_events_at ON gads_change_events (changed_at);
CREATE INDEX IF NOT EXISTS idx_gads_search_terms_term ON gads_search_terms_daily (search_term);
