-- LOREVERSE presence status for account profiles
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS presence_status text NOT NULL DEFAULT 'auto'
    CHECK (presence_status IN ('auto','online','away','dnd','playing','invisible')),
  ADD COLUMN IF NOT EXISTS playing_game_id text NOT NULL DEFAULT '' CHECK (char_length(playing_game_id) <= 60),
  ADD COLUMN IF NOT EXISTS playing_game_name text NOT NULL DEFAULT '' CHECK (char_length(playing_game_name) <= 80);
