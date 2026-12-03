import express from "express";
import type { SteamClient } from "../steam.js";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";
import { manualStatsInput, steamSyncInput, SUPPORTED_GAMES, uuidSchema } from "../validation.js";

const STEAM_APP_IDS: Record<string, { appId: number; title: string }> = {
  cs2: { appId: 730, title: "Counter-Strike 2" },
  dota2: { appId: 570, title: "Dota 2" }
};

function mapStat(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id,
    libraryEntryId: row.library_entry_id ?? null,
    gameId: row.game_id,
    gameTitle: row.game_title,
    sourceType: row.source_type,
    verified: Boolean(row.verified),
    hoursPlayed: row.hours_played !== null && row.hours_played !== undefined ? Number(row.hours_played) : null,
    matchesPlayed: row.matches_played !== null && row.matches_played !== undefined ? Number(row.matches_played) : null,
    wins: row.wins !== null && row.wins !== undefined ? Number(row.wins) : null,
    rankLabel: row.rank_label ?? "",
    customMetrics: (row.custom_metrics as Record<string, unknown>) ?? {},
    syncedAt: row.synced_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function createStatsRouter(provider: SupabaseProvider, steamClient: SteamClient) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/catalog", (_req, res) => {
    const steamConfigured = steamClient.isConfigured();
    res.json({
      games: SUPPORTED_GAMES.map(g => ({
        ...g,
        officialApiActive: g.officialApiProvider === "steam" ? steamConfigured : false
      }))
    });
  });

  router.get("/", requireAuth, async (req, res, next) => {
    const gameId = typeof req.query.gameId === "string" ? req.query.gameId.trim() : "";
    try {
      let query = req.userDb!
        .from("game_stats")
        .select("*")
        .eq("user_id", req.authUser!.id)
        .order("updated_at", { ascending: false })
        .limit(200);
      if (gameId) query = query.eq("game_id", gameId);
      const { data, error } = await query;
      if (error) return res.status(400).json({ error: error.message });
      res.json({ stats: (data ?? []).map(mapStat) });
    } catch (e) {
      next(e);
    }
  });

  // Read Steam account overview from the three official Web API interfaces.
  // SteamID is always loaded from the current user's verified link; it is never accepted from the client.
  router.get("/steam/profile", requireAuth, async (req, res, next) => {
    if (!steamClient.isConfigured()) return res.status(503).json({ error: "STEAM_API_KEY серверт тохируулаагүй байна." });
    try {
      const { data: link, error } = await req.userDb!
        .from("game_external_links")
        .select("external_id, verified")
        .eq("user_id", req.authUser!.id)
        .eq("provider", "steam")
        .eq("verified", true)
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      const steamId = String(link?.external_id || "");
      if (!link?.verified || !/^\d{17}$/.test(steamId)) {
        return res.status(403).json({ error: "Эхлээд Steam аккаунтаа баталгаажуулж холбоно уу." });
      }

      const methods = await Promise.allSettled([
        steamClient.get<any>("ISteamUser/GetPlayerSummaries", { steamids: steamId }),
        steamClient.get<any>("ISteamUser/GetPlayerBans", { steamids: steamId }),
        steamClient.get<any>("IPlayerService/GetSteamLevel", { steamid: steamId }),
        steamClient.get<any>("IPlayerService/GetBadges", { steamid: steamId })
      ]);
      const value = (i: number) => methods[i].status === "fulfilled" ? methods[i].value : null;
      const player = value(0)?.response?.players?.[0] ?? null;
      if (!player) return res.status(502).json({ error: "Steam профайлын мэдээлэл авах боломжгүй байна. Privacy тохиргоогоо шалгана уу." });
      const ban = value(1)?.players?.[0] ?? null;
      const badges = value(3)?.response?.badges ?? [];
      return res.json({
        steamId,
        profile: {
          personaName: String(player.personaname || ""),
          avatar: String(player.avatarfull || player.avatarmedium || ""),
          profileUrl: String(player.profileurl || ""),
          visibility: Number(player.communityvisibilitystate || 0),
          lastLogoff: player.lastlogoff ?? null,
          countryCode: player.loccountrycode ?? null
        },
        bans: ban ? {
          communityBanned: Boolean(ban.CommunityBanned),
          vacBanned: Boolean(ban.VACBanned),
          numberOfVacBans: Number(ban.NumberOfVACBans || 0),
          gameBans: Number(ban.NumberOfGameBans || 0),
          daysSinceLastBan: Number(ban.DaysSinceLastBan || 0)
        } : null,
        steamLevel: value(2)?.response?.player_level ?? null,
        badges: {
          count: badges.length,
          totalXp: Number(value(3)?.response?.player_xp || 0),
          playerLevel: Number(value(3)?.response?.player_level || 0),
          items: badges.slice(0, 30).map((b: any) => ({
            badgeId: Number(b.badgeid || 0),
            level: Number(b.level || 0),
            xp: Number(b.xp || 0),
            scarcity: Number(b.scarcity || 0)
          }))
        },
        availability: {
          bans: methods[1].status === "fulfilled",
          level: methods[2].status === "fulfilled",
          badges: methods[3].status === "fulfilled"
        },
        syncedAt: new Date().toISOString()
      });
    } catch (e) { next(e); }
  });

  // Per-game ISteamUserStats data. Availability is game-specific and depends on the game's published stats/privacy.
  router.get("/steam/game", requireAuth, async (req, res, next) => {
    if (!steamClient.isConfigured()) return res.status(503).json({ error: "STEAM_API_KEY серверт тохируулаагүй байна." });
    const appId = Number(req.query.appid);
    if (!Number.isSafeInteger(appId) || appId <= 0 || appId > 2147483647) {
      return res.status(400).json({ error: "Зөв Steam AppID оруулна уу." });
    }
    try {
      const { data: link, error } = await req.userDb!
        .from("game_external_links")
        .select("external_id, verified")
        .eq("user_id", req.authUser!.id)
        .eq("provider", "steam")
        .eq("verified", true)
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      const steamId = String(link?.external_id || "");
      if (!link?.verified || !/^\d{17}$/.test(steamId)) {
        return res.status(403).json({ error: "Эхлээд Steam аккаунтаа баталгаажуулж холбоно уу." });
      }
      const methods = await Promise.allSettled([
        steamClient.get<any>("ISteamUserStats/GetPlayerAchievements", { steamid: steamId, appid: String(appId) }),
        steamClient.get<any>("ISteamUserStats/GetUserStatsForGame", { steamid: steamId, appid: String(appId) }),
        steamClient.get<any>("ISteamUserStats/GetSchemaForGame", { appid: String(appId) }),
        steamClient.get<any>("ISteamUserStats/GetGlobalAchievementPercentagesForApp", { gameid: String(appId) })
      ]);
      const result = (i: number) => methods[i].status === "fulfilled" ? methods[i].value : null;
      const achievements = result(0)?.playerstats?.achievements ?? [];
      const userStats = result(1)?.playerstats?.stats ?? [];
      const schema = result(2)?.game ?? {};
      const global = result(3)?.achievementpercentages?.achievements ?? [];
      return res.json({
        appId,
        gameName: schema.gameName || result(1)?.playerstats?.gameName || "",
        achievements: achievements.map((a: any) => ({
          apiName: String(a.apiname || ""),
          achieved: Number(a.achieved || 0) === 1,
          unlockTime: Number(a.unlocktime || 0) || null,
          globalPercent: Number(global.find((g: any) => g.name === a.apiname)?.percent || 0)
        })),
        stats: userStats.map((s: any) => ({ name: String(s.name || ""), value: s.value ?? null })),
        availability: {
          playerAchievements: methods[0].status === "fulfilled",
          userStats: methods[1].status === "fulfilled",
          schema: methods[2].status === "fulfilled",
          globalAchievementPercentages: methods[3].status === "fulfilled"
        },
        syncedAt: new Date().toISOString()
      });
    } catch (e) { next(e); }
  });

  router.post("/manual", requireAuth, async (req, res, next) => {
    const parsed = manualStatsInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Статистикийн мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const v = parsed.data;
    if (v.wins !== null && v.matchesPlayed !== null && v.wins > v.matchesPlayed) {
      return res.status(400).json({ error: "Хожлын тоо нийт тоглосон тоглолтоос их байж болохгүй" });
    }
    try {
      // Manual self-reported entries are always marked source_type='manual' and verified=false.
      const { data, error } = await req.userDb!
        .from("game_stats")
        .insert({
          user_id: req.authUser!.id,
          library_entry_id: v.libraryEntryId,
          game_id: v.gameId,
          game_title: v.gameTitle,
          source_type: "manual",
          verified: false,
          hours_played: v.hoursPlayed,
          matches_played: v.matchesPlayed,
          wins: v.wins,
          rank_label: v.rankLabel,
          custom_metrics: v.customMetrics
        })
        .select("*")
        .single();
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({ stat: mapStat(data) });
    } catch (e) {
      next(e);
    }
  });

  // Official Steam Web API sync — STRICTLY requires verified Steam ownership in game_external_links!
  // Arbitrary unverified Steam IDs from request body are rejected.
  router.post("/sync/steam", requireAuth, async (req, res, next) => {
    if (!steamClient.isConfigured()) {
      return res.status(503).json({
        error: "Steam Web API түлхүүр (STEAM_API_KEY) серверт тохируулагдаагүй тул албан ёсны API татах боломжгүй. Гараар статистик оруулна уу."
      });
    }
    const adminDb = provider.createAdminClient();
    if (!adminDb) {
      return res.status(503).json({
        error: "Албан ёсны API баталгаажуулалтад SUPABASE_SERVICE_ROLE_KEY серверт шаардлагатай."
      });
    }
    const parsed = steamSyncInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Тоглоом эсвэл хүсэлтийн мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const { gameId, steamId: requestedSteamId, libraryEntryId } = parsed.data;

    try {
      // Verify that the logged-in Supabase user actually owns a verified Steam link
      const { data: linkRow, error: linkErr } = await req.userDb!
        .from("game_external_links")
        .select("external_id, verified")
        .eq("user_id", req.authUser!.id)
        .eq("provider", "steam")
        .eq("verified", true)
        .maybeSingle();

      if (linkErr) return res.status(400).json({ error: linkErr.message });
      if (!linkRow || !linkRow.verified || !linkRow.external_id) {
        return res.status(403).json({
          error: "Эхлээд Steam бүртгэлийн эзэмшлээ баталгаажуулж холбоно уу. Баталгаажаагүй Steam ID-аар статистик татах боломжгүй."
        });
      }

      const verifiedSteamId = String((linkRow as Record<string, unknown>).external_id);
      if (requestedSteamId && requestedSteamId !== verifiedSteamId) {
        return res.status(403).json({
          error: "Та зөвхөн өөрийн баталгаажуулсан Steam ID-ийн статистикийг татах боломжтой."
        });
      }

      const [summaryRes, gamesRes] = await Promise.all([
        steamClient.get<any>("ISteamUser/GetPlayerSummaries", { steamids: verifiedSteamId }),
        steamClient.get<any>("IPlayerService/GetOwnedGames", {
          steamid: verifiedSteamId,
          include_appinfo: "1",
          include_played_free_games: "1"
        })
      ]);
      const player = summaryRes?.response?.players?.[0];
      if (!player) {
        return res.status(404).json({ error: "Steam профайл олдсонгүй." });
      }
      const ownedGames: any[] = gamesRes?.response?.games ?? [];
      if (!ownedGames.length) {
        return res.status(404).json({
          error: "Steam тоглоомын мэдээлэл олдсонгүй (профайлын Game details тохиргоо private байж болзошгүй)."
        });
      }

      let gameTitle = "Steam Library";
      let hoursPlayed = Number((ownedGames.reduce((sum, g) => sum + (g.playtime_forever || 0), 0) / 60).toFixed(1));
      const customMetrics: Record<string, string | number> = {
        steamPersona: String(player.personaname || verifiedSteamId),
        ownedGamesCount: ownedGames.length
      };

      if (gameId !== "steam") {
        const target = STEAM_APP_IDS[gameId];
        const found = ownedGames.find(g => Number(g.appid) === target.appId);
        if (!found) {
          return res.status(404).json({
            error: `${target.title} нь таны баталгаажуулсан Steam бүртгэлийн нийтийн жагсаалтад олдсонгүй.`
          });
        }
        gameTitle = target.title;
        hoursPlayed = Number(((found.playtime_forever || 0) / 60).toFixed(1));
        if (found.playtime_2weeks) {
          customMetrics.recentTwoWeeksHours = Number((found.playtime_2weeks / 60).toFixed(1));
        }
      }

      const syncedAt = new Date().toISOString();
      const { data, error } = await adminDb
        .from("game_stats")
        .insert({
          user_id: req.authUser!.id,
          library_entry_id: libraryEntryId,
          game_id: gameId,
          game_title: gameTitle,
          source_type: "steam_api",
          verified: true,
          hours_played: hoursPlayed,
          matches_played: null,
          wins: null,
          rank_label: "",
          custom_metrics: customMetrics,
          raw_api_snapshot: { steamId: verifiedSteamId, syncedAt, gameCount: ownedGames.length },
          synced_at: syncedAt
        })
        .select("*")
        .single();
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({ stat: mapStat(data) });
    } catch (e) {
      next(e);
    }
  });

  router.delete("/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Статистикийн ID буруу байна" });
    try {
      // First resolve the exact row through the authenticated user's RLS-scoped client.
      // This guarantees the row is visible to this user before the privileged delete.
      const { data: ownedRow, error: lookupError } = await req.userDb!
        .from("game_stats")
        .select("id")
        .eq("id", idCheck.data)
        .eq("user_id", req.authUser!.id)
        .maybeSingle();
      if (lookupError) return res.status(400).json({ error: lookupError.message });
      if (!ownedRow) return res.status(404).json({ error: "Энэ статистик таны бүртгэлээс олдсонгүй. Жагсаалтыг шинэчлээд дахин оролдоно уу." });

      // API-synced rows are protected by client RLS; delete only after ownership was verified above.
      const adminDb = provider.createAdminClient();
      if (!adminDb) return res.status(503).json({ error: "Статистик устгах серверийн тохиргоо бэлэн биш байна." });
      const { data: deletedRow, error: deleteError } = await adminDb
        .from("game_stats")
        .delete()
        .eq("id", ownedRow.id)
        .eq("user_id", req.authUser!.id)
        .select("id")
        .maybeSingle();
      if (deleteError) return res.status(400).json({ error: deleteError.message });
      if (!deletedRow) return res.status(409).json({ error: "Статистик устгагдсангүй. Жагсаалтыг шинэчлээд дахин оролдоно уу." });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
}
