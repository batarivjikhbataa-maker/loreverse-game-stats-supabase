-- LOREVERSE: tighten role targeting for game-platform RLS policies.
-- Public read access is retained only for explicitly public profiles and active listings.
-- Owner-scoped writes and private reads require the authenticated role.
-- No tables or user data are modified.

DROP POLICY IF EXISTS "game_external_links_select_own" ON public.game_external_links;
CREATE POLICY "game_external_links_select_own" ON public.game_external_links FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_external_links_delete_own" ON public.game_external_links;
CREATE POLICY "game_external_links_delete_own" ON public.game_external_links FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "game_library_select_own" ON public.game_library;
CREATE POLICY "game_library_select_own" ON public.game_library FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_library_insert_own" ON public.game_library;
CREATE POLICY "game_library_insert_own" ON public.game_library FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_library_update_own" ON public.game_library;
CREATE POLICY "game_library_update_own" ON public.game_library FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_library_delete_own" ON public.game_library;
CREATE POLICY "game_library_delete_own" ON public.game_library FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "game_profiles_select_public_or_own" ON public.game_profiles;
CREATE POLICY "game_profiles_select_public" ON public.game_profiles FOR SELECT TO anon USING (is_public = true);
CREATE POLICY "game_profiles_select_public_or_own" ON public.game_profiles FOR SELECT TO authenticated USING (is_public = true OR (SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_profiles_insert_own" ON public.game_profiles;
CREATE POLICY "game_profiles_insert_own" ON public.game_profiles FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_profiles_update_own" ON public.game_profiles;
CREATE POLICY "game_profiles_update_own" ON public.game_profiles FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_profiles_delete_own" ON public.game_profiles;
CREATE POLICY "game_profiles_delete_own" ON public.game_profiles FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "game_stats_select_own" ON public.game_stats;
CREATE POLICY "game_stats_select_own" ON public.game_stats FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "game_stats_insert_manual_own" ON public.game_stats;
CREATE POLICY "game_stats_insert_manual_own" ON public.game_stats FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id AND source_type = 'manual' AND verified = false);
DROP POLICY IF EXISTS "game_stats_update_manual_own" ON public.game_stats;
CREATE POLICY "game_stats_update_manual_own" ON public.game_stats FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id AND source_type = 'manual' AND verified = false) WITH CHECK ((SELECT auth.uid()) = user_id AND source_type = 'manual' AND verified = false);
DROP POLICY IF EXISTS "game_stats_delete_own" ON public.game_stats;
CREATE POLICY "game_stats_delete_own" ON public.game_stats FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id AND source_type = 'manual' AND verified = false);

DROP POLICY IF EXISTS "game_mkt_select_active_or_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_select_active_public" ON public.game_marketplace_listings FOR SELECT TO anon USING (status = 'active');
CREATE POLICY "game_mkt_select_active_or_own" ON public.game_marketplace_listings FOR SELECT TO authenticated USING (status = 'active' OR (SELECT auth.uid()) = seller_user_id);
DROP POLICY IF EXISTS "game_mkt_delete_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_delete_own" ON public.game_marketplace_listings FOR DELETE TO authenticated USING ((SELECT auth.uid()) = seller_user_id AND status <> 'sold');
DROP POLICY IF EXISTS "game_mkt_insert_pending_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_insert_pending_own" ON public.game_marketplace_listings FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = seller_user_id AND status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND rejection_reason = '');
DROP POLICY IF EXISTS "game_mkt_update_own" ON public.game_marketplace_listings;
CREATE POLICY "game_mkt_update_own" ON public.game_marketplace_listings FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = seller_user_id) WITH CHECK ((SELECT auth.uid()) = seller_user_id AND status IN ('pending', 'removed', 'sold'));

DROP POLICY IF EXISTS "game_mkt_reports_insert_authenticated" ON public.game_marketplace_reports;
CREATE POLICY "game_mkt_reports_insert_authenticated" ON public.game_marketplace_reports FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = reporter_user_id);
DROP POLICY IF EXISTS "game_mkt_reports_select_own" ON public.game_marketplace_reports;
CREATE POLICY "game_mkt_reports_select_own" ON public.game_marketplace_reports FOR SELECT TO authenticated USING ((SELECT auth.uid()) = reporter_user_id);
