-- LOREVERSE GAME PLATFORM — Additive Supabase Schema Migration
-- Target Supabase Project: nfacspfctvunwbxtvvyi
-- SAFETY GUARANTEE:
--   1. Does NOT modify, alter, or drop any existing LOREVERSE tables (including marketplace_listings).
--   2. Creates isolated game_* tables linked cleanly to auth.users(id) via UUID.
--   3. Enables Row Level Security (RLS) on every new table using auth.uid().

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger function (scoped name to avoid colliding with existing functions)
CREATE OR REPLACE FUNCTION public.set_loreverse_game_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. GAME PROFILES (One user can create multiple game profiles)
CREATE TABLE IF NOT EXISTS public.game_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 60),
  avatar_url text NOT NULL DEFAULT '',
  game_id text NOT NULL CHECK (char_length(trim(game_id)) BETWEEN 1 AND 60),
  game_name text NOT NULL CHECK (char_length(trim(game_name)) BETWEEN 1 AND 80),
  player_identifier text NOT NULL CHECK (char_length(trim(player_identifier)) BETWEEN 1 AND 80),
  level_rank text NOT NULL DEFAULT '' CHECK (char_length(level_rank) <= 60),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 400),
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_profiles_user_id
  ON public.game_profiles(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_profiles_public_game
  ON public.game_profiles(is_public, game_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_game_profiles_updated_at ON public.game_profiles;
CREATE TRIGGER trg_game_profiles_updated_at
  BEFORE UPDATE ON public.game_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

ALTER TABLE public.game_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_profiles_select_public_or_own" ON public.game_profiles;
CREATE POLICY "game_profiles_select_public_or_own"
  ON public.game_profiles FOR SELECT
  USING (is_public = true OR auth.uid() = user_id);

DROP POLICY IF EXISTS "game_profiles_insert_own" ON public.game_profiles;
CREATE POLICY "game_profiles_insert_own"
  ON public.game_profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "game_profiles_update_own" ON public.game_profiles;
CREATE POLICY "game_profiles_update_own"
  ON public.game_profiles FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "game_profiles_delete_own" ON public.game_profiles;
CREATE POLICY "game_profiles_delete_own"
  ON public.game_profiles FOR DELETE
  USING (auth.uid() = user_id);

-- 2. GAME LIBRARY (Per-user game catalog & platform identifiers)
CREATE TABLE IF NOT EXISTS public.game_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_id text NOT NULL CHECK (char_length(trim(game_id)) BETWEEN 1 AND 60),
  CONSTRAINT game_library_user_id_id_key UNIQUE (user_id, id),
  game_title text NOT NULL CHECK (char_length(trim(game_title)) BETWEEN 1 AND 100),
  genre text NOT NULL CHECK (char_length(trim(genre)) BETWEEN 1 AND 50),
  platform text NOT NULL CHECK (platform IN ('PC', 'Mobile', 'Console', 'Cross-Platform', 'Web')),
  player_identifier text NOT NULL DEFAULT '' CHECK (char_length(player_identifier) <= 80),
  status text NOT NULL DEFAULT 'playing' CHECK (status IN ('playing', 'completed', 'paused', 'wishlist')),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_library_user_created
  ON public.game_library(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_library_user_game
  ON public.game_library(user_id, game_id);

DROP TRIGGER IF EXISTS trg_game_library_updated_at ON public.game_library;
CREATE TRIGGER trg_game_library_updated_at
  BEFORE UPDATE ON public.game_library
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

ALTER TABLE public.game_library ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_library_select_own" ON public.game_library;
CREATE POLICY "game_library_select_own"
  ON public.game_library FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "game_library_insert_own" ON public.game_library;
CREATE POLICY "game_library_insert_own"
  ON public.game_library FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "game_library_update_own" ON public.game_library;
CREATE POLICY "game_library_update_own"
  ON public.game_library FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "game_library_delete_own" ON public.game_library;
CREATE POLICY "game_library_delete_own"
  ON public.game_library FOR DELETE
  USING (auth.uid() = user_id);

-- 3. VERIFIED EXTERNAL GAME LINKS (Optional ownership proof, e.g. Steam OpenID linking)
-- Clients CANNOT insert/update verified links directly; only server-side service_role writes after cryptographic proof.
CREATE TABLE IF NOT EXISTS public.game_external_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('steam')),
  external_id text NOT NULL CHECK (external_id ~ '^[0-9]{17}$'),
  display_name text NOT NULL DEFAULT '' CHECK (char_length(display_name) <= 100),
  verified boolean NOT NULL DEFAULT true,
  verified_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider),
  UNIQUE (provider, external_id)
);

CREATE INDEX IF NOT EXISTS idx_game_external_links_user
  ON public.game_external_links(user_id, provider);

DROP TRIGGER IF EXISTS trg_game_external_links_updated_at ON public.game_external_links;
CREATE TRIGGER trg_game_external_links_updated_at
  BEFORE UPDATE ON public.game_external_links
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

ALTER TABLE public.game_external_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_external_links_select_own" ON public.game_external_links;
CREATE POLICY "game_external_links_select_own"
  ON public.game_external_links FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "game_external_links_delete_own" ON public.game_external_links;
CREATE POLICY "game_external_links_delete_own"
  ON public.game_external_links FOR DELETE
  USING (auth.uid() = user_id);

-- 3b. PERSISTENT SINGLE-USE STEAM LINK NONCES (Multi-instance / restart-safe replay protection)
-- Zero client RLS policies: accessible ONLY via server-side service_role.
CREATE TABLE IF NOT EXISTS public.game_steam_link_nonces (
  nonce text PRIMARY KEY CHECK (char_length(nonce) BETWEEN 16 AND 128),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  origin text NOT NULL CHECK (char_length(origin) BETWEEN 1 AND 300),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_steam_link_nonces_expires
  ON public.game_steam_link_nonces(expires_at);

ALTER TABLE public.game_steam_link_nonces ENABLE ROW LEVEL SECURITY;

-- 4. GAME STATS (Strict separation between official verified API stats and manual user stats)
CREATE TABLE IF NOT EXISTS public.game_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  library_entry_id uuid,
  CONSTRAINT game_stats_library_owner_fk
    FOREIGN KEY (user_id, library_entry_id)
    REFERENCES public.game_library(user_id, id)
    ON DELETE SET NULL (library_entry_id),
  game_id text NOT NULL CHECK (char_length(trim(game_id)) BETWEEN 1 AND 60),
  game_title text NOT NULL CHECK (char_length(trim(game_title)) BETWEEN 1 AND 100),
  source_type text NOT NULL CHECK (source_type IN ('manual', 'steam_api', 'official_api')),
  verified boolean NOT NULL DEFAULT false,
  hours_played numeric(10, 1) CHECK (hours_played IS NULL OR hours_played >= 0),
  matches_played integer CHECK (matches_played IS NULL OR matches_played >= 0),
  wins integer CHECK (wins IS NULL OR wins >= 0),
  CONSTRAINT game_stats_source_verified_check CHECK (
    (source_type = 'manual' AND verified = false)
    OR (source_type IN ('steam_api', 'official_api') AND verified = true)
  ),
  CONSTRAINT game_stats_wins_not_over_matches_check CHECK (
    wins IS NULL OR matches_played IS NULL OR wins <= matches_played
  ),
  rank_label text NOT NULL DEFAULT '' CHECK (char_length(rank_label) <= 60),
  custom_metrics jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(custom_metrics) = 'object' AND pg_column_size(custom_metrics) <= 65536),
  raw_api_snapshot jsonb
    CHECK (raw_api_snapshot IS NULL OR (jsonb_typeof(raw_api_snapshot) = 'object' AND pg_column_size(raw_api_snapshot) <= 262144)),
  synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_stats_user_game
  ON public.game_stats(user_id, game_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_game_stats_updated_at ON public.game_stats;
CREATE TRIGGER trg_game_stats_updated_at
  BEFORE UPDATE ON public.game_stats
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

ALTER TABLE public.game_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_stats_select_own" ON public.game_stats;
CREATE POLICY "game_stats_select_own"
  ON public.game_stats FOR SELECT
  USING (auth.uid() = user_id);

-- Clients can ONLY insert/update manual unverified records; verified=true API records are written server-side only.
DROP POLICY IF EXISTS "game_stats_insert_manual_own" ON public.game_stats;
CREATE POLICY "game_stats_insert_manual_own"
  ON public.game_stats FOR INSERT
  WITH CHECK (auth.uid() = user_id AND source_type = 'manual' AND verified = false);

DROP POLICY IF EXISTS "game_stats_update_manual_own" ON public.game_stats;
CREATE POLICY "game_stats_update_manual_own"
  ON public.game_stats FOR UPDATE
  USING (auth.uid() = user_id AND source_type = 'manual' AND verified = false)
  WITH CHECK (auth.uid() = user_id AND source_type = 'manual' AND verified = false);

DROP POLICY IF EXISTS "game_stats_delete_own" ON public.game_stats;
CREATE POLICY "game_stats_delete_own"
  ON public.game_stats FOR DELETE
  USING (auth.uid() = user_id AND source_type = 'manual' AND verified = false);

-- 5. GAME MARKETPLACE LISTINGS (New isolated table; does NOT touch existing marketplace_listings)
CREATE TABLE IF NOT EXISTS public.game_marketplace_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_id text NOT NULL CHECK (char_length(trim(game_id)) BETWEEN 1 AND 60),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 8 AND 90),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 30 AND 3000),
  price_mnt integer NOT NULL CHECK (price_mnt BETWEEN 1000 AND 500000000),
  account_level text NOT NULL DEFAULT '' CHECK (char_length(account_level) <= 50),
  server_region text NOT NULL DEFAULT '' CHECK (char_length(server_region) <= 80),
  images jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (CASE WHEN jsonb_typeof(images) = 'array' THEN jsonb_array_length(images) <= 10 ELSE false END),
  contact_note text NOT NULL DEFAULT '' CHECK (char_length(contact_note) <= 200),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected', 'removed', 'sold')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text NOT NULL DEFAULT '' CHECK (char_length(rejection_reason) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_mkt_public
  ON public.game_marketplace_listings(status, game_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_mkt_seller
  ON public.game_marketplace_listings(seller_user_id, created_at DESC);

-- Prevent sellers from self-approving/rejecting listings, tampering with moderation fields,
-- and automatically reset any content edit back to pending
CREATE OR REPLACE FUNCTION public.enforce_game_marketplace_seller_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  is_service_role boolean;
  content_changed boolean;
BEGIN
  is_service_role := (
    coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), auth.role(), '') = 'service_role'
    OR current_user IN ('service_role', 'postgres', 'supabase_admin')
  );

  IF NOT is_service_role THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'pending' THEN
        RAISE EXCEPTION 'Only administrators can set non-pending listing status';
      END IF;
      IF NEW.reviewed_by IS NOT NULL
         OR NEW.reviewed_at IS NOT NULL
         OR coalesce(NEW.rejection_reason, '') <> '' THEN
        RAISE EXCEPTION 'Only administrators can modify moderation fields';
      END IF;
      RETURN NEW;
    END IF;

    IF NEW.seller_user_id IS DISTINCT FROM OLD.seller_user_id THEN
      RAISE EXCEPTION 'seller_user_id cannot be changed';
    END IF;

    IF (NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by)
       OR (NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at)
       OR (NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason) THEN
      RAISE EXCEPTION 'Only administrators can modify moderation fields';
    END IF;

    IF NEW.status = 'active' AND OLD.status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION 'Only administrators can approve listings';
    END IF;
    IF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
      RAISE EXCEPTION 'Only administrators can reject listings';
    END IF;
    IF NEW.status = 'sold' AND OLD.status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION 'Only active listings can be marked sold';
    END IF;

    content_changed := (
      NEW.title IS DISTINCT FROM OLD.title OR
      NEW.description IS DISTINCT FROM OLD.description OR
      NEW.price_mnt IS DISTINCT FROM OLD.price_mnt OR
      NEW.game_id IS DISTINCT FROM OLD.game_id OR
      NEW.account_level IS DISTINCT FROM OLD.account_level OR
      NEW.server_region IS DISTINCT FROM OLD.server_region OR
      NEW.contact_note IS DISTINCT FROM OLD.contact_note OR
      NEW.images IS DISTINCT FROM OLD.images
    );

    IF NEW.status = 'sold' AND content_changed THEN
      RAISE EXCEPTION 'Listing content cannot change while marking it sold';
    END IF;

    IF OLD.status = 'sold' AND (
      content_changed OR NEW.status IS DISTINCT FROM OLD.status
    ) THEN
      RAISE EXCEPTION 'Sold listings are immutable';
    END IF;

    IF content_changed AND NEW.status NOT IN ('removed', 'sold') THEN
      NEW.status = 'pending';
      NEW.reviewed_at = NULL;
      NEW.reviewed_by = NULL;
      NEW.rejection_reason = '';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_game_mkt_seller_guard ON public.game_marketplace_listings;
CREATE TRIGGER trg_game_mkt_seller_guard
  BEFORE INSERT OR UPDATE ON public.game_marketplace_listings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_game_marketplace_seller_guard();

DROP TRIGGER IF EXISTS trg_game_mkt_updated_at ON public.game_marketplace_listings;
CREATE TRIGGER trg_game_mkt_updated_at
  BEFORE UPDATE ON public.game_marketplace_listings
  FOR EACH ROW EXECUTE FUNCTION public.set_loreverse_game_updated_at();

ALTER TABLE public.game_marketplace_listings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_mkt_select_active_or_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_select_active_or_own"
  ON public.game_marketplace_listings FOR SELECT
  USING (status = 'active' OR auth.uid() = seller_user_id);

DROP POLICY IF EXISTS "game_mkt_insert_pending_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_insert_pending_own"
  ON public.game_marketplace_listings FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = seller_user_id
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND rejection_reason = ''
  );

DROP POLICY IF EXISTS "game_mkt_update_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_update_own"
  ON public.game_marketplace_listings FOR UPDATE
  TO authenticated
  USING (auth.uid() = seller_user_id)
  WITH CHECK (auth.uid() = seller_user_id AND status IN ('pending', 'removed', 'sold'));

DROP POLICY IF EXISTS "game_mkt_delete_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_delete_own"
  ON public.game_marketplace_listings FOR DELETE
  TO authenticated
  USING (auth.uid() = seller_user_id AND status <> 'sold');

-- 6. GAME MARKETPLACE REPORTS
CREATE TABLE IF NOT EXISTS public.game_marketplace_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.game_marketplace_listings(id) ON DELETE CASCADE,
  reporter_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 5 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_marketplace_reports_one_per_user UNIQUE (listing_id, reporter_user_id)
);

CREATE INDEX IF NOT EXISTS idx_game_mkt_reports_listing
  ON public.game_marketplace_reports(listing_id, created_at DESC);

ALTER TABLE public.game_marketplace_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_mkt_reports_insert_authenticated" ON public.game_marketplace_reports;
CREATE POLICY "game_mkt_reports_insert_authenticated"
  ON public.game_marketplace_reports FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = reporter_user_id);

DROP POLICY IF EXISTS "game_mkt_reports_select_own" ON public.game_marketplace_reports;
CREATE POLICY "game_mkt_reports_select_own"
  ON public.game_marketplace_reports FOR SELECT
  TO authenticated
  USING (auth.uid() = reporter_user_id);

-- 7. SUPABASE STORAGE BUCKET & RLS POLICIES (game-assets)
-- Only creates/maintains the dedicated 'game-assets' bucket; never alters existing buckets or tables.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'game-assets',
  'game-assets',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "game_assets_public_read" ON storage.objects;
CREATE POLICY "game_assets_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'game-assets');

DROP POLICY IF EXISTS "game_assets_owner_insert" ON storage.objects;
CREATE POLICY "game_assets_owner_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'game-assets'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "game_assets_owner_update" ON storage.objects;
CREATE POLICY "game_assets_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'game-assets'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'game-assets'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "game_assets_owner_delete" ON storage.objects;
CREATE POLICY "game_assets_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'game-assets'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
