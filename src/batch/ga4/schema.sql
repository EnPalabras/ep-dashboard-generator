-- GA4 (Google Analytics Data API) — esquema
-- Patrón: tablas a nivel cuenta/día, upsert idempotente. No tocan nada de Meta.
-- Refrescar con `bun run db:init` (es CREATE TABLE IF NOT EXISTS).

-- Tráfico por día × canal × source × medium.
-- channel = sessionDefaultChannelGroup de GA4 (Organic Search, Paid Social, Direct, Email, Referral, ...).
-- Sirve para comparar tráfico gratis vs pago y cruzar el "Paid Social" contra lo que reporta Meta.
CREATE TABLE IF NOT EXISTS ga4_traffic_daily (
  date                 DATE        NOT NULL,
  channel              TEXT        NOT NULL,   -- sessionDefaultChannelGroup
  source               TEXT        NOT NULL,   -- sessionSource
  medium               TEXT        NOT NULL,   -- sessionMedium
  sessions             INTEGER     NOT NULL DEFAULT 0,
  total_users          INTEGER     NOT NULL DEFAULT 0,
  new_users            INTEGER     NOT NULL DEFAULT 0,
  engaged_sessions     INTEGER     NOT NULL DEFAULT 0,
  engagement_rate      NUMERIC     NOT NULL DEFAULT 0,  -- 0..1 (proporción de sesiones con engagement)
  avg_session_duration NUMERIC     NOT NULL DEFAULT 0,  -- segundos
  conversions          NUMERIC     NOT NULL DEFAULT 0,  -- key events / conversiones del período
  total_revenue        NUMERIC     NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, channel, source, medium)
);

CREATE INDEX IF NOT EXISTS idx_ga4_traffic_date ON ga4_traffic_daily (date);
CREATE INDEX IF NOT EXISTS idx_ga4_traffic_channel ON ga4_traffic_daily (channel);

-- Eventos (key events / conversiones) por día × nombre de evento.
-- Para ver qué dispara: purchase, add_to_cart, begin_checkout, etc., y cruzarlos con Meta.
CREATE TABLE IF NOT EXISTS ga4_events_daily (
  date        DATE        NOT NULL,
  event_name  TEXT        NOT NULL,
  event_count INTEGER     NOT NULL DEFAULT 0,
  conversions NUMERIC     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, event_name)
);

CREATE INDEX IF NOT EXISTS idx_ga4_events_date ON ga4_events_daily (date);

-- Tráfico y ventas por día × landing page × canal × source × medium.
-- landing_page = landingPage de GA4 (path sin query string). Es lo que traía Windsor para el
-- reporte de landings: sesiones, sesiones con interacción, transacciones e ingresos por compra.
-- transactions es el evento purchase (≠ conversions, que suma todos los key events).
CREATE TABLE IF NOT EXISTS ga4_landing_daily (
  date             DATE        NOT NULL,
  landing_page     TEXT        NOT NULL,
  channel          TEXT        NOT NULL,   -- sessionDefaultChannelGroup
  source           TEXT        NOT NULL,   -- sessionSource
  medium           TEXT        NOT NULL,   -- sessionMedium
  sessions         INTEGER     NOT NULL DEFAULT 0,
  engaged_sessions INTEGER     NOT NULL DEFAULT 0,
  transactions     INTEGER     NOT NULL DEFAULT 0,
  purchase_revenue NUMERIC     NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, landing_page, channel, source, medium)
);

CREATE INDEX IF NOT EXISTS idx_ga4_landing_date ON ga4_landing_daily (date);

-- Totales del sitio por día, sin abrir por fuente: total_users es de-duplicado en el día (sumar
-- ga4_traffic_daily por fuente lo infla ~7%). Es lo que muestra Estadísticas Nube. Sólo en v2.
CREATE TABLE IF NOT EXISTS ga4_site_daily (
  date                 DATE        PRIMARY KEY,
  total_users          INTEGER     NOT NULL DEFAULT 0,
  new_users            INTEGER     NOT NULL DEFAULT 0,
  sessions             INTEGER     NOT NULL DEFAULT 0,
  engaged_sessions     INTEGER     NOT NULL DEFAULT 0,
  page_views           INTEGER     NOT NULL DEFAULT 0,
  avg_session_duration NUMERIC     NOT NULL DEFAULT 0,
  bounce_rate          NUMERIC     NOT NULL DEFAULT 0,
  pages_per_session    NUMERIC     NOT NULL DEFAULT 0,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Por día × dispositivo × país × región (provincia). total_users no se suma entre filas. Sólo en v2.
CREATE TABLE IF NOT EXISTS ga4_device_region_daily (
  date                 DATE        NOT NULL,
  device_category      TEXT        NOT NULL,
  country              TEXT        NOT NULL,
  region               TEXT        NOT NULL,
  total_users          INTEGER     NOT NULL DEFAULT 0,
  sessions             INTEGER     NOT NULL DEFAULT 0,
  engaged_sessions     INTEGER     NOT NULL DEFAULT 0,
  page_views           INTEGER     NOT NULL DEFAULT 0,
  avg_session_duration NUMERIC     NOT NULL DEFAULT 0,
  bounce_rate          NUMERIC     NOT NULL DEFAULT 0,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, device_category, country, region)
);
CREATE INDEX IF NOT EXISTS idx_ga4_device_region_date ON ga4_device_region_daily (date);

-- Una fila por compra (transactionId = número de orden de TN) con la sesión que la trajo. Sólo v2.
CREATE TABLE IF NOT EXISTS ga4_transactions (
  date                     DATE        NOT NULL,
  transaction_id           TEXT        NOT NULL,
  source_medium            TEXT        NOT NULL,
  campaign_name            TEXT        NOT NULL,
  google_ads_campaign_name TEXT        NOT NULL,
  landing_page             TEXT        NOT NULL,
  purchase_revenue         NUMERIC     NOT NULL DEFAULT 0,
  transactions             INTEGER     NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (date, transaction_id, source_medium, campaign_name, google_ads_campaign_name, landing_page)
);

CREATE INDEX IF NOT EXISTS idx_ga4_transactions_id ON ga4_transactions (transaction_id);
