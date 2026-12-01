import express from "express";
import type { SupabaseProvider } from "../supabase.js";

export function createCommunityRouter(provider: SupabaseProvider) {
  const router = express.Router();

  router.get("/players", async (req, res, next) => {
    if (!provider.isConfigured()) {
      return res.json({ players: [], supabaseConfigured: false });
    }
    const gameId = typeof req.query.gameId === "string" ? req.query.gameId.trim().slice(0, 60) : "";
    const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 60) : "";

    try {
      const anon = provider.createAnonClient();
      let query = anon
        .from("game_profiles")
        .select("id, user_id, display_name, avatar_url, game_id, game_name, player_identifier, level_rank, bio, created_at")
        .eq("is_public", true)
        .order("created_at", { ascending: false })
        .limit(60);

      if (gameId) query = query.eq("game_id", gameId);
      if (search) {
        const sanitized = search.replace(/[,()]/g, " ").trim();
        if (sanitized) {
          query = query.or(
            `display_name.ilike.%${sanitized}%,player_identifier.ilike.%${sanitized}%,game_name.ilike.%${sanitized}%`
          );
        }
      }

      const { data, error } = await query;
      if (error) return res.status(400).json({ error: error.message });
      res.json({
        players: (data ?? []).map((row: Record<string, unknown>) => ({
          id: row.id,
          userId: row.user_id,
          displayName: row.display_name,
          avatarUrl: row.avatar_url ?? "",
          gameId: row.game_id,
          gameName: row.game_name,
          playerIdentifier: row.player_identifier,
          levelRank: row.level_rank ?? "",
          bio: row.bio ?? "",
          createdAt: row.created_at
        }))
      });
    } catch (e) {
      next(e);
    }
  });

  return router;
}
