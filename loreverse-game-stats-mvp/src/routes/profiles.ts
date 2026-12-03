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
      const appId = gameId === "cs2" ? 730 : 570;
      const optional = async <T>(work: Promise<T>): Promise<T | null> => {
        try { return await work; } catch { return null; }
      };
      const [owned, recent, bans, steamLevel] = await Promise.all([
        optional(steamClient.get<{ response?: { games?: Array<{ appid: number; playtime_forever?: number; playtime_2weeks?: number }> } }>(
          "IPlayerService/GetOwnedGames", { steamid: steamId, include_appinfo: "1", include_played_free_games: "1", appids_filter: String(appId) }
        )),
        optional(steamClient.get<{ response?: { games?: Array<{ appid: number; name?: string; playtime_2weeks?: number; playtime_forever?: number }> } }>(
          "IPlayerService/GetRecentlyPlayedGames", { steamid: steamId, count: "10" }
        )),
        optional(steamClient.get<{ players?: Array<Record<string, unknown>> }>(
          "ISteamUser/GetPlayerBans", { steamids: steamId }
        )),
        optional(steamClient.get<{ response?: { player_level?: number } }>(
          "IPlayerService/GetSteamLevel", { steamid: steamId }
        ))
      ]);
      const playedGame = owned?.response?.games?.find(item => item.appid === appId);
      const recentGames = (recent?.response?.games || []).slice(0, 10).map(g => ({
        appId: g.appid, name: g.name || String(g.appid),
        hoursTotal: Math.round((g.playtime_forever || 0) / 60 * 10) / 10,
        hoursRecent: Math.round((g.playtime_2weeks || 0) / 60 * 10) / 10
      }));
      const ban = bans?.players?.[0] || null;
      let dotaStats: Record<string, unknown> | null = null;
      if (gameId === "dota2") {
        try {
          const accountId = (BigInt(steamId) - 76561197960265728n).toString();
          const base = "https://api.opendota.com/api/players/" + accountId;
          const [odPlayer, wl, heroes, matches] = await Promise.all([
            fetch(base, { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.json() : null),
            fetch(base + "/wl", { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.json() : null),
            fetch(base + "/heroes", { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.json() : null),
            fetch(base + "/recentMatches", { signal: AbortSignal.timeout(10000) }).then(r => r.ok ? r.json() : null)
          ]);
          if (odPlayer) {
            const profile = odPlayer.profile || {};
            dotaStats = {
              rankTier: odPlayer.rank_tier ?? null,
              leaderboardRank: odPlayer.leaderboard_rank ?? null,
              mmrEstimate: odPlayer.mmr_estimate?.estimate ?? null,
              wins: wl?.win ?? null, losses: wl?.lose ?? null,
              topHeroes: Array.isArray(heroes) ? heroes.slice(0, 8).map((x: any) => ({
                heroId: x.hero_id, games: x.games, wins: x.win
              })) : [],
              recentMatches: Array.isArray(matches) ? matches.slice(0, 10).map((x: any) => ({
                matchId: x.match_id, heroId: x.hero_id, kills: x.kills, deaths: x.deaths,
                assists: x.assists, duration: x.duration, win: x.player_slot < 128 ? !!x.radiant_win : !x.radiant_win,
                startTime: x.start_time
              })) : [],
              profileUrl: profile.profileurl || ""
            };
          }
        } catch { /* OpenDota may be unavailable or player data may be private/unparsed. */ }
      }
      const hoursPlayed = playedGame?.playtime_forever == null ? null :
        Math.round(playedGame.playtime_forever / 60 * 10) / 10;
      res.setHeader("Cache-Control", "no-store");
      return res.json({
        profile: {
          displayName: String(player.personaname || ""),
          avatarUrl: typeof player.avatarfull === "string" ? player.avatarfull : "",
          playerIdentifier: steamId,
          levelRank: hoursPlayed === null ? "" : `Steam · ${hoursPlayed} цаг`,
          bio: "",
          gameName: gameId === "cs2" ? "Counter-Strike 2" : "Dota 2",
          gameId, source: "steam_public_profile", verified: false, hoursPlayed
        },
        details: {
          steam: {
            profileUrl: player.profileurl || "",
            visibility: player.communityvisibilitystate ?? null,
            profileCreatedAt: player.timecreated ?? null,
            lastLogoff: player.lastlogoff ?? null,
            countryCode: player.loccountrycode || "",
            steamLevel: steamLevel?.response?.player_level ?? null,
            gameHours: hoursPlayed,
            recentlyPlayedGames: recentGames,
            bans: ban ? {
              vacBanned: !!ban.VACBanned, gameBanned: !!ban.NumberOfGameBans,
              vacBanCount: Number(ban.NumberOfVACBans || 0),
              gameBanCount: Number(ban.NumberOfGameBans || 0),
              economyBan: String(ban.EconomyBan || "unknown")
            } : null
          },
          dota2: dotaStats
        },
        notice: "Нийтэд нээлттэй эх сурвалжаас авсан мэдээлэл. Нууцалсан эсвэл API-аас буцаагаагүй талбарууд хоосон байж болно. UID эзэмшлийг баталгаажуулахгүй."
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
