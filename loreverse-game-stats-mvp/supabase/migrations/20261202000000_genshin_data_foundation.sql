-- LOREVERSE Genshin data foundation
-- Additive migration only. Review and apply in Supabase SQL Editor after approval.
-- Community API: genshin.dev / genshindev/api (fan-made static data, OSL-3.0 project license).
-- IMPORTANT: OSL-3.0 for the API project does not automatically license HoYoverse game assets.
-- Do not ingest or redistribute images/text unless the relevant rights are confirmed.

CREATE TABLE IF NOT EXISTS public.game_data_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id text NOT NULL CHECK (char_length(trim(game_id)) BETWEEN 1 AND 60),
  source_key text NOT NULL CHECK (source_key ~ '^[a-z0-9_-]{2,60}$'),
  source_name text NOT NULL CHECK (char_length(trim(source_name)) BETWEEN 2 AND 120),
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  source_type text NOT NULL CHECK (source_type IN ('official', 'community', 'loreverse')),
  license_url text NOT NULL DEFAULT '',
  permission_status text NOT NULL DEFAULT 'review_required'
    CHECK (permission_status IN ('approved', 'attribution_required', 'review_required', 'prohibited')),
  attribution_text text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT false,
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, source_key)
);

CREATE TABLE IF NOT EXISTS public.game_catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id text NOT NULL CHECK (char_length(trim(game_id)) BETWEEN 1 AND 60),
  entity_type text NOT NULL CHECK (entity_type IN ('characters', 'weapons', 'artifacts', 'materials', 'enemies')),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9-]{1,100}$'),
  source_id uuid NOT NULL REFERENCES public.game_data_sources(id) ON DELETE RESTRICT,
  source_item_id text NOT NULL CHECK (char_length(trim(source_item_id)) BETWEEN 1 AND 160),
  language text NOT NULL DEFAULT 'en' CHECK (language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 180),
  summary text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 12000),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(payload) = 'object' AND pg_column_size(payload) <= 262144),
  image_url text NOT NULL DEFAULT '',
  image_permission_status text NOT NULL DEFAULT 'not_cleared'
    CHECK (image_permission_status IN ('approved', 'attribution_required', 'not_cleared', 'prohibited')),
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'archived')),
  source_url text NOT NULL DEFAULT '',
  source_updated_at timestamptz,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  content_hash text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, entity_type, slug, language, source_id)
);

CREATE INDEX IF NOT EXISTS idx_game_catalog_public_lookup
  ON public.game_catalog_items(game_id, entity_type, language, name)
  WHERE publication_status = 'published';
CREATE INDEX IF NOT EXISTS idx_game_catalog_source_sync
  ON public.game_catalog_items(source_id, fetched_at DESC);

CREATE TABLE IF NOT EXISTS public.game_news_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id text NOT NULL CHECK (char_length(trim(game_id)) BETWEEN 1 AND 60),
  source_id uuid NOT NULL REFERENCES public.game_data_sources(id) ON DELETE RESTRICT,
  external_id text NOT NULL CHECK (char_length(trim(external_id)) BETWEEN 1 AND 180),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  category text NOT NULL DEFAULT 'announcement',
  published_at timestamptz,
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  summary_mn text NOT NULL DEFAULT '' CHECK (char_length(summary_mn) <= 5000),
  body_republication_status text NOT NULL DEFAULT 'link_only'
    CHECK (body_republication_status IN ('link_only', 'licensed', 'prohibited')),
  image_url text NOT NULL DEFAULT '',
  image_permission_status text NOT NULL DEFAULT 'not_cleared'
    CHECK (image_permission_status IN ('approved', 'attribution_required', 'not_cleared', 'prohibited')),
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'archived')),
  fetched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_game_news_public
  ON public.game_news_items(game_id, published_at DESC)
  WHERE publication_status = 'published';

CREATE TABLE IF NOT EXISTS public.game_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.game_data_sources(id) ON DELETE RESTRICT,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'succeeded', 'partial', 'failed')),
  records_seen integer NOT NULL DEFAULT 0 CHECK (records_seen >= 0),
  records_changed integer NOT NULL DEFAULT 0 CHECK (records_changed >= 0),
  error_code text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Keep public access read-only and limited to approved/published records.
ALTER TABLE public.game_data_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_news_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sync_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_data_sources_public_enabled" ON public.game_data_sources;
CREATE POLICY "game_data_sources_public_enabled"
  ON public.game_data_sources FOR SELECT TO anon, authenticated
  USING (enabled = true AND permission_status IN ('approved', 'attribution_required'));

DROP POLICY IF EXISTS "game_catalog_public_published" ON public.game_catalog_items;
CREATE POLICY "game_catalog_public_published"
  ON public.game_catalog_items FOR SELECT TO anon, authenticated
  USING (
    publication_status = 'published'
    AND EXISTS (
      SELECT 1 FROM public.game_data_sources s
      WHERE s.id = source_id
        AND s.enabled = true
        AND s.permission_status IN ('approved', 'attribution_required')
    )
  );

DROP POLICY IF EXISTS "game_news_public_published" ON public.game_news_items;
CREATE POLICY "game_news_public_published"
  ON public.game_news_items FOR SELECT TO anon, authenticated
  USING (
    publication_status = 'published'
    AND EXISTS (
      SELECT 1 FROM public.game_data_sources s
      WHERE s.id = source_id
        AND s.enabled = true
        AND s.permission_status IN ('approved', 'attribution_required')
    )
  );

-- Sync logs are server/admin-only: no client-facing SELECT policy.
-- No client INSERT/UPDATE/DELETE policies are created on any of these tables.
-- Service-role writes bypass RLS and must remain server-side only.

DROP TRIGGER IF EXISTS trg_game_data_sources_updated_at ON public.game_data_sources;
CREATE TRIGGER trg_game_data_sources_updated_at
  BEFORE UPDATE ON public.game_data_sources
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

DROP TRIGGER IF EXISTS trg_game_catalog_items_updated_at ON public.game_catalog_items;
CREATE TRIGGER trg_game_catalog_items_updated_at
  BEFORE UPDATE ON public.game_catalog_items
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

DROP TRIGGER IF EXISTS trg_game_news_items_updated_at ON public.game_news_items;
CREATE TRIGGER trg_game_news_items_updated_at
  BEFORE UPDATE ON public.game_news_items
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

-- Seed source metadata only. Disabled until production license/asset review is complete.
INSERT INTO public.game_data_sources
  (game_id, source_key, source_name, source_url, source_type, license_url, permission_status, attribution_text, enabled)
VALUES
  ('genshin-impact', 'genshindev-api', 'genshindev/api (fan-made static data)',
   'https://github.com/genshindev/api', 'community',
   'https://github.com/genshindev/api/blob/master/LICENSE',
   'review_required',
   'Fan-made Genshin Impact static data API; not affiliated with or endorsed by HoYoverse.',
   false),
  ('genshin-impact', 'hoyoverse-news', 'HoYoverse official news',
   'https://genshin.hoyoverse.com/en/news/', 'official',
   'https://genshin.hoyoverse.com/en-us/company/terms',
   'review_required',
   'Official source link only. Do not copy full articles or artwork without permission.',
   false)
ON CONFLICT (game_id, source_key) DO NOTHING;
