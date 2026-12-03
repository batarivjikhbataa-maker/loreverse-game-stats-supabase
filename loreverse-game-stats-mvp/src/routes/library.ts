import express from "express";
import type { SteamClient } from "../steam.js";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";
import { gameLibraryInput, gameLibraryUpdateInput, uuidSchema } from "../validation.js";

function mapLibraryRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id,
    gameId: row.game_id,
    gameTitle: row.game_title,
    genre: row.genre,
    platform: row.platform,
    playerIdentifier: row.player_identifier ?? "",
    status: row.status,
    notes: row.notes ?? "",
    steamAppId: row.steam_app_id ?? null,
    playtimeMinutes: Number(row.playtime_minutes ?? 0),
    playtime2WeeksMinutes: Number(row.playtime_2weeks_minutes ?? 0),
    imageUrl: row.image_url ?? "",
    sourceType: row.source_type ?? "manual",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function createLibraryRouter(provider: SupabaseProvider, steamClient: SteamClient) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/", requireAuth, async (req, res, next) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const platform = typeof req.query.platform === "string" ? req.query.platform.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
    try {
      let query = req.userDb!
        .from("game_library")
        .select("*")
        .eq("user_id", req.authUser!.id)
        .order("created_at", { ascending: false })
        .limit(200);

      if (platform) query = query.eq("platform", platform);
      if (status) query = query.eq("status", status);
      if (q) {
        const sanitized = q.replace(/[,()]/g, " ").trim();
        if (sanitized) {
          query = query.or(
            `game_title.ilike.%${sanitized}%,genre.ilike.%${sanitized}%,player_identifier.ilike.%${sanitized}%`
          );
        }
      }

      const { data, error } = await query;
      if (error) return res.status(400).json({ error: error.message });
      res.json({ games: (data ?? []).map(mapLibraryRow) });
    } catch (e) {
      next(e);
    }
  });

  // Import the authenticated user's own Steam library. SteamID is never accepted from the client.
  router.post("/import/steam", requireAuth, async (req, res, next) => {
    if (!steamClient.isConfigured()) {
      return res.status(503).json({ error: "Steam API тохиргоо идэвхгүй байна." });
    }
    const adminDb = provider.createAdminClient();
    if (!adminDb) {
      return res.status(503).json({ error: "Steam импортод серверийн database эрх шаардлагатай." });
    }
    try {
      const { data: link, error: linkError } = await req.userDb!
        .from("game_external_links")
        .select("external_id, verified")
        .eq("user_id", req.authUser!.id)
        .eq("provider", "steam")
        .eq("verified", true)
        .maybeSingle();
      if (linkError) return res.status(400).json({ error: linkError.message });
      if (!link?.verified || !/^\\d{17}$/.test(String(link.external_id || ""))) {
        return res.status(403).json({ error: "Эхлээд Steam аккаунтаа баталгаажуулж холбоно уу." });
      }

      const steamId = String(link.external_id);
      const response = await steamClient.get<any>("IPlayerService/GetOwnedGames", {
        steamid: steamId,
        include_appinfo: "1",
        include_played_free_games: "1"
      });
      const steamResponse = response?.response;
      if (!steamResponse || !Array.isArray(steamResponse.games)) {
        return res.status(403).json({
          error: "Steam тоглоомын жагсаалт харагдахгүй байна. Steam Profile болон Game details privacy тохиргоогоо Public болгоод дахин оролдоно уу."
        });
      }

      const games = steamResponse.games
        .filter((g: any) => Number.isSafeInteger(Number(g.appid)) && Number(g.appid) > 0)
        .map((g: any) => {
          const appId = Number(g.appid);
          const title = String(g.name || `Steam App ${appId}`).trim().slice(0, 100);
          const playtime = Math.max(0, Math.min(2147483647, Math.trunc(Number(g.playtime_forever) || 0)));
          const recent = Math.max(0, Math.min(2147483647, Math.trunc(Number(g.playtime_2weeks) || 0)));
          return {
            user_id: req.authUser!.id,
            game_id: `steam:${appId}`,
            game_title: title,
            genre: "Steam Library",
            platform: "PC",
            player_identifier: steamId,
            status: "paused",
            notes: "Steam-ээс автоматаар импортолсон",
            steam_app_id: appId,
            playtime_minutes: playtime,
            playtime_2weeks_minutes: recent,
            image_url: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
            source_type: "steam"
          };
        });

      if (!games.length) {
        return res.json({ imported: 0, total: 0, message: "Steam-ийн нийтийн тоглоомын жагсаалт хоосон байна." });
      }
      const { data, error } = await adminDb
        .from("game_library")
        .upsert(games, { onConflict: "user_id,steam_app_id" })
        .select("id,steam_app_id");
      if (error) {
        console.error("Steam library import failed:", error.message);
        return res.status(500).json({ error: "Steam тоглоомын санг хадгалахад алдаа гарлаа." });
      }
      return res.json({
        imported: data?.length ?? games.length,
        total: games.length,
        steamId,
        syncedAt: new Date().toISOString()
      });
    } catch (e) {
      next(e);
    }
  });

  router.post("/", requireAuth, async (req, res, next) => {
    const parsed = gameLibraryInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Тоглоомын сангийн мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const v = parsed.data;
    try {
      const { data, error } = await req.userDb!
        .from("game_library")
        .insert({
          user_id: req.authUser!.id,
          game_id: v.gameId,
          game_title: v.gameTitle,
          genre: v.genre,
          platform: v.platform,
          player_identifier: v.playerIdentifier,
          status: v.status,
          notes: v.notes
        })
        .select("*")
        .single();
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({ game: mapLibraryRow(data) });
    } catch (e) {
      next(e);
    }
  });

  router.patch("/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Тоглоомын бүртгэлийн ID буруу байна" });
    const parsed = gameLibraryUpdateInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Шинэчлэх мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const v = parsed.data;
    const patch: Record<string, unknown> = {};
    if (v.gameId !== undefined) patch.game_id = v.gameId;
    if (v.gameTitle !== undefined) patch.game_title = v.gameTitle;
    if (v.genre !== undefined) patch.genre = v.genre;
    if (v.platform !== undefined) patch.platform = v.platform;
    if (v.playerIdentifier !== undefined) patch.player_identifier = v.playerIdentifier;
    if (v.status !== undefined) patch.status = v.status;
    if (v.notes !== undefined) patch.notes = v.notes;

    try {
      const { data, error } = await req.userDb!
        .from("game_library")
        .update(patch)
        .eq("id", idCheck.data)
        .eq("user_id", req.authUser!.id)
        .select("*")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Тоглоом олдсонгүй эсвэл эрх хүрэхгүй байна" });
      res.json({ game: mapLibraryRow(data) });
    } catch (e) {
      next(e);
    }
  });

  router.delete("/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Тоглоомын бүртгэлийн ID буруу байна" });
    try {
      const { data, error } = await req.userDb!
        .from("game_library")
        .delete()
        .eq("id", idCheck.data)
        .eq("user_id", req.authUser!.id)
        .select("id")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Тоглоом олдсонгүй эсвэл устгах эрхгүй байна" });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
}
