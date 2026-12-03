import express from "express";
import type { SupabaseProvider } from "../supabase.js";
import type { SteamClient } from "../steam.js";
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

export function createProfilesRouter(provider: SupabaseProvider, steamClient: SteamClient) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  // Public Steam profile lookup for CS2 / Dota 2. This does not verify ownership.
  router.post("/lookup", requireAuth, async (req, res) => {
    const gameId = typeof req.body?.gameId === "string" ? req.body.gameId : "";
    const steamId = typeof req.body?.playerIdentifier === "string" ? req.body.playerIdentifier.trim() : "";
    if (!["cs2", "dota2"].includes(gameId)) {
      return res.status(400).json({ error: "Автоматик хайлт одоогоор зөвхөн CS2 болон Dota 2 (Steam) дээр боломжтой." });
    }
    if (!/^\d{17}$/.test(steamId)) {
      return res.status(400).json({ error: "SteamID64 нь 17 оронтой тоо байх ёстой." });
    }
    if (!steamClient.isConfigured()) {
      return res.status(503).json({ error: "Steam API тохируулаагүй байна. Одоогоор гараар профайл үүсгэж болно." });
    }
    try {
      const summaries = await steamClient.get<{ response?: { players?: Array<Record<string, unknown>> } }>(
        "ISteamUser/GetPlayerSummaries", { steamids: steamId }
      );
      const player = summaries.response?.players?.[0];
      if (!player) return res.status(404).json({ error: "Steam профайл олдсонгүй. SteamID64 зөв эсэхийг шалгана уу." });
      let hoursPlayed: number | null = null;
      try {
        const owned = await steamClient.get<{ response?: { games?: Array<{ appid: number; playtime_forever?: number }> } }>(
          "IPlayerService/GetOwnedGames", { steamid: steamId, include_appinfo: "0", include_played_free_games: "1" }
        );
        const appId = gameId === "cs2" ? 730 : 570;
        const game = owned.response?.games?.find(item => item.appid === appId);
        if (game && Number.isFinite(game.playtime_forever)) hoursPlayed = Math.round((game.playtime_forever || 0) / 60 * 10) / 10;
      } catch {
        // A private game library must not block returning a public Steam profile.
      }
      res.setHeader("Cache-Control", "no-store");
      return res.json({
        profile: {
          displayName: String(player.personaname || ""),
          avatarUrl: typeof player.avatarfull === "string" ? player.avatarfull : "",
          playerIdentifier: steamId,
          levelRank: hoursPlayed === null ? "" : `Steam · ${hoursPlayed} цаг`,
          bio: "",
          gameName: gameId === "cs2" ? "Counter-Strike 2" : "Dota 2",
          gameId,
          source: "steam_public_profile",
          verified: false,
          hoursPlayed
        },
        notice: hoursPlayed === null
          ? "Steam профайлын нэр, зургийг татлаа. Тоглосон цаг харагдахгүй байна (library private эсвэл тухайн тоглоомын мэдээлэл байхгүй)."
          : "Steam-ийн нийтийн профайлаас мэдээлэл татлаа. Энэ нь тухайн UID-ийн эзэмшлийг баталгаажуулахгүй."
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Steam API хүсэлт амжилтгүй.";
      return res.status(502).json({ error: message });
    }
  });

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
