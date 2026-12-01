import express from "express";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";
import { gameProfileInput, gameProfileUpdateInput, isOwnedGameAssetUrl, uuidSchema } from "../validation.js";

function mapProfile(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url ?? "",
    gameId: row.game_id,
    gameName: row.game_name,
    playerIdentifier: row.player_identifier,
    levelRank: row.level_rank ?? "",
    bio: row.bio ?? "",
    isPublic: Boolean(row.is_public),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function createProfilesRouter(provider: SupabaseProvider) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/", requireAuth, async (req, res, next) => {
    try {
      const { data, error } = await req.userDb!
        .from("game_profiles")
        .select("*")
        .eq("user_id", req.authUser!.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) return res.status(400).json({ error: error.message });
      res.json({ profiles: (data ?? []).map(mapProfile) });
    } catch (e) {
      next(e);
    }
  });

  router.post("/", requireAuth, async (req, res, next) => {
    const parsed = gameProfileInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Тоглоомын профайлын мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const v = parsed.data;
    const supabaseUrl = provider.getPublicConfig().supabaseUrl;
    if (v.avatarUrl && !isOwnedGameAssetUrl(v.avatarUrl, req.authUser!.id, supabaseUrl)) {
      return res.status(403).json({ error: "Зөвхөн өөрийн байршуулсан зургийн файлыг ашиглах боломжтой." });
    }
    try {
      const { data, error } = await req.userDb!
        .from("game_profiles")
        .insert({
          user_id: req.authUser!.id,
          display_name: v.displayName,
          avatar_url: v.avatarUrl,
          game_id: v.gameId,
          game_name: v.gameName,
          player_identifier: v.playerIdentifier,
          level_rank: v.levelRank,
          bio: v.bio,
          is_public: v.isPublic
        })
        .select("*")
        .single();
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({ profile: mapProfile(data) });
    } catch (e) {
      next(e);
    }
  });

  router.patch("/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Профайлын ID буруу байна" });
    const parsed = gameProfileUpdateInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Шинэчлэх мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const v = parsed.data;
    const supabaseUrl = provider.getPublicConfig().supabaseUrl;
    if (v.avatarUrl && !isOwnedGameAssetUrl(v.avatarUrl, req.authUser!.id, supabaseUrl)) {
      return res.status(403).json({ error: "Зөвхөн өөрийн байршуулсан зургийн файлыг ашиглах боломжтой." });
    }
    const patch: Record<string, unknown> = {};
    if (v.displayName !== undefined) patch.display_name = v.displayName;
    if (v.avatarUrl !== undefined) patch.avatar_url = v.avatarUrl;
    if (v.gameId !== undefined) patch.game_id = v.gameId;
    if (v.gameName !== undefined) patch.game_name = v.gameName;
    if (v.playerIdentifier !== undefined) patch.player_identifier = v.playerIdentifier;
    if (v.levelRank !== undefined) patch.level_rank = v.levelRank;
    if (v.bio !== undefined) patch.bio = v.bio;
    if (v.isPublic !== undefined) patch.is_public = v.isPublic;

    try {
      const { data, error } = await req.userDb!
        .from("game_profiles")
        .update(patch)
        .eq("id", idCheck.data)
        .eq("user_id", req.authUser!.id)
        .select("*")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Профайл олдсонгүй эсвэл эрх хүрэхгүй байна" });
      res.json({ profile: mapProfile(data) });
    } catch (e) {
      next(e);
    }
  });

  router.delete("/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Профайлын ID буруу байна" });
    try {
      const { data, error } = await req.userDb!
        .from("game_profiles")
        .delete()
        .eq("id", idCheck.data)
        .eq("user_id", req.authUser!.id)
        .select("id")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Профайл олдсонгүй эсвэл устгах эрхгүй байна" });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
}
