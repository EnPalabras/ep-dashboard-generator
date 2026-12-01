-- IG a nivel post (media): una fila por reel/carrusel/imagen. Tabla nuestra.
CREATE TABLE IF NOT EXISTS instagram_posts (
  media_id           TEXT        PRIMARY KEY,
  timestamp          TIMESTAMPTZ,
  date               DATE,
  media_type         TEXT,
  caption            TEXT,
  permalink          TEXT,
  reach              INTEGER     NOT NULL DEFAULT 0,
  views              INTEGER     NOT NULL DEFAULT 0,
  likes              INTEGER     NOT NULL DEFAULT 0,
  comments           INTEGER     NOT NULL DEFAULT 0,
  saved              INTEGER     NOT NULL DEFAULT 0,
  shares             INTEGER     NOT NULL DEFAULT 0,
  total_interactions INTEGER     NOT NULL DEFAULT 0,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_instagram_posts_date ON instagram_posts (date);

-- Acciones del perfil por post. Instagram sólo las da para FEED (imagen y carrusel): en reels quedan null.
ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS media_product_type TEXT;
ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS profile_visits     INTEGER;
ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS follows            INTEGER;
ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS profile_activity   INTEGER;
ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS bio_link_clicks    INTEGER;

-- Historias: una fila por historia. La API sólo las devuelve mientras están vivas (24 h), así que se
-- bajan cada 2 horas y queda el último valor leído antes de que venzan.
CREATE TABLE IF NOT EXISTS instagram_stories (
  media_id          TEXT        PRIMARY KEY,
  timestamp         TIMESTAMPTZ NOT NULL,
  date              DATE        NOT NULL,
  media_type        TEXT,
  permalink         TEXT,
  reach             INTEGER,
  views             INTEGER,
  replies           INTEGER,
  shares            INTEGER,
  total_interactions INTEGER,
  link_clicks       INTEGER,
  profile_visits    INTEGER,
  follows           INTEGER,
  profile_activity  INTEGER,
  bio_link_clicks   INTEGER,
  navigation        INTEGER,
  tap_forward       INTEGER,
  tap_back          INTEGER,
  tap_exit          INTEGER,
  swipe_forward     INTEGER,
  source            TEXT        NOT NULL DEFAULT 'api',
  first_seen_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_instagram_stories_date ON instagram_stories (date);
