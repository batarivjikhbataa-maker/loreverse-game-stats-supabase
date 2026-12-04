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

  // Main account profile sync for public player discovery and friend requests.
  router.put("/social-profile", requireAuth, async (req, res, next) => {
    const body = req.body ?? {};
    const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 60) : "";
    const avatarUrl = typeof body.avatarUrl === "string" ? body.avatarUrl.trim().slice(0, 1000) : "";
    const bio = typeof body.bio === "string" ? body.bio.trim().slice(0, 400) : "";
    const country = typeof body.country === "string" ? body.country.trim().slice(0, 80) : "";
    const isPublic = body.isPublic === true;
    const hasPresenceUpdate = Object.prototype.hasOwnProperty.call(body, "presenceStatus");
    const presenceStatus = ["auto", "online", "away", "dnd", "playing", "invisible"].includes(body.presenceStatus) ? body.presenceStatus : null;
    const playingGameId = typeof body.playingGameId === "string" ? body.playingGameId.trim().slice(0, 60) : "";
    const playingGameName = typeof body.playingGameName === "string" ? body.playingGameName.trim().slice(0, 80) : "";
    if (hasPresenceUpdate && !presenceStatus) return res.status(400).json({ error: "Онлайн төлөв буруу байна." });
    if (presenceStatus === "playing" && (!playingGameId || !playingGameName)) return res.status(400).json({ error: "Тоглож буй тоглоомоо сонгоно уу." });
    if (displayName.length < 2) return res.status(400).json({ error: "Тоглогчийн нэр дор хаяж 2 тэмдэгт байна." });
    if (avatarUrl && !isOwnedGameAssetUrl(avatarUrl, req.authUser!.id, provider.getPublicConfig().supabaseUrl)) {
      return res.status(400).json({ error: "Аватар зургийн холбоос зөвшөөрөгдөхгүй байна." });
    }
    try {
      const profilePatch: Record<string, unknown> = {
        user_id: req.authUser!.id, display_name: displayName, avatar_url: avatarUrl,
        bio, country, is_public: isPublic, updated_at: new Date().toISOString()
      };
      if (hasPresenceUpdate) {
        profilePatch.presence_status = presenceStatus;
        profilePatch.playing_game_id = playingGameId;
        profilePatch.playing_game_name = playingGameName;
      }
      const { data, error } = await req.userDb!.from("user_profiles").upsert(profilePatch, { onConflict: "user_id" })
        .select("user_id,display_name,avatar_url,bio,country,is_public,presence_status,playing_game_id,playing_game_name").single();
      if (error) return res.status(400).json({ error: error.message });
      res.json({ profile: data });
    } catch (e) { next(e); }
  });

  // Search public player profiles. Never returns email addresses or private profiles.
  router.get("/friends/search", requireAuth, async (req, res, next) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 60) : "";
    if (q.length < 2) return res.json({ users: [] });
    try {
      const safe = q.replace(/[,%()]/g, " ").trim();
      const { data, error } = await req.userDb!.from("user_profiles")
        .select("user_id,username,display_name,avatar_url,bio,country")
        .eq("is_public", true)
        .neq("user_id", req.authUser!.id)
        .or(`display_name.ilike.%${safe}%,username.ilike.%${safe}%`)
        .order("display_name", { ascending: true }).limit(20);
      if (error) return res.status(400).json({ error: error.message });
      const ids = (data ?? []).map((row: any) => row.user_id);
      const { data: requests, error: requestError } = ids.length
        ? await req.userDb!.from("friend_requests").select("id,requester_id,addressee_id,status")
            .or(`requester_id.in.(${ids.join(",")}),addressee_id.in.(${ids.join(",")})`)
        : { data: [], error: null };
      if (requestError) return res.status(400).json({ error: requestError.message });
      res.json({ users: (data ?? []).map((row: any) => {
        const relation = (requests ?? []).find((r: any) =>
          (r.requester_id === req.authUser!.id && r.addressee_id === row.user_id) ||
          (r.addressee_id === req.authUser!.id && r.requester_id === row.user_id));
        return { userId: row.user_id, username: row.username, displayName: row.display_name,
          avatarUrl: row.avatar_url, bio: row.bio, country: row.country,
          requestId: relation?.id ?? null, requestStatus: relation?.status ?? null,
          direction: relation ? (relation.requester_id === req.authUser!.id ? "outgoing" : "incoming") : null };
      }) });
    } catch (e) { next(e); }
  });

  router.get("/friends/requests", requireAuth, async (req, res, next) => {
    try {
      const uid = req.authUser!.id;
      const { data, error } = await req.userDb!.from("friend_requests")
        .select("id,requester_id,addressee_id,status,created_at")
        .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`)
        .order("created_at", { ascending: false }).limit(100);
      if (error) return res.status(400).json({ error: error.message });
      const ids = [...new Set((data ?? []).flatMap((r: any) => [r.requester_id, r.addressee_id]).filter((id: string) => id !== uid))];
      const { data: profiles, error: profileError } = ids.length
        ? await req.userDb!.from("user_profiles").select("user_id,username,display_name,avatar_url,bio,country").in("user_id", ids)
        : { data: [], error: null };
      if (profileError) return res.status(400).json({ error: profileError.message });
      const byId = new Map((profiles ?? []).map((p: any) => [p.user_id, p]));
      res.json({ requests: (data ?? []).map((r: any) => ({
        id: r.id, status: r.status, createdAt: r.created_at,
        direction: r.requester_id === uid ? "outgoing" : "incoming",
        user: byId.get(r.requester_id === uid ? r.addressee_id : r.requester_id) ?? null
      })) });
    } catch (e) { next(e); }
  });

  router.post("/friends/requests", requireAuth, async (req, res, next) => {
    const targetId = typeof req.body?.targetUserId === "string" ? req.body.targetUserId : "";
    const parsed = uuidSchema.safeParse(targetId);
    if (!parsed.success || targetId === req.authUser!.id) return res.status(400).json({ error: "Найз болох хэрэглэгчийн ID буруу байна." });
    try {
      const { data: target, error: targetError } = await req.userDb!.from("user_profiles")
        .select("user_id").eq("user_id", targetId).eq("is_public", true).maybeSingle();
      if (targetError) return res.status(400).json({ error: targetError.message });
      if (!target) return res.status(404).json({ error: "Нийтийн профайл олдсонгүй." });
      const { data: existing, error: existingError } = await req.userDb!.from("friend_requests")
        .select("id,status,requester_id,addressee_id")
        .or(`and(requester_id.eq.${req.authUser!.id},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${req.authUser!.id})`)
        .limit(1).maybeSingle();
      if (existingError) return res.status(400).json({ error: existingError.message });
      if (existing?.status === "accepted") return res.status(409).json({ error: "Та хоёр аль хэдийн найзууд байна." });
      if (existing?.status === "pending") return res.status(409).json({ error: existing.requester_id === req.authUser!.id ? "Найзын хүсэлт аль хэдийн илгээгдсэн." : "Танд ирсэн хүсэлтийг хүлээн авна уу." });
      const { data, error } = await req.userDb!.from("friend_requests")
        .insert({ requester_id: req.authUser!.id, addressee_id: targetId, status: "pending" })
        .select("id,status,requester_id,addressee_id,created_at").single();
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({ request: data });
    } catch (e) { next(e); }
  });

  router.patch("/friends/requests/:requestId", requireAuth, async (req, res, next) => {
    const parsedId = uuidSchema.safeParse(req.params.requestId);
    const status = req.body?.status;
    if (!parsedId.success || !["accepted", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Хүсэлтийн ID эсвэл төлөв буруу байна." });
    }
    try {
      const { data, error } = await req.userDb!.from("friend_requests")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", req.params.requestId).eq("addressee_id", req.authUser!.id).eq("status", "pending")
        .select("id,status").maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Хүлээн авах хүсэлт олдсонгүй." });
      res.json({ request: data });
    } catch (e) { next(e); }
  });

  router.delete("/friends/requests/:requestId", requireAuth, async (req, res, next) => {
    const parsedId = uuidSchema.safeParse(req.params.requestId);
    if (!parsedId.success) return res.status(400).json({ error: "Хүсэлтийн ID буруу байна." });
    try {
      const { data, error } = await req.userDb!.from("friend_requests")
        .delete()
        .eq("id", req.params.requestId)
        .eq("requester_id", req.authUser!.id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Буцаах боломжтой илгээсэн хүсэлт олдсонгүй." });
      res.json({ success: true, requestId: data.id });
    } catch (e) { next(e); }
  });

  // Public Genshin UID showcase lookup via Enka.Network. Only fetch the UID explicitly entered by the visitor.
  const genshinUidCache = new Map<string, { expiresAt: number; payload: unknown }>();
  router.get("/genshin-uid/:uid", async (req, res) => {
    const uid = String(req.params.uid || "").trim();
    if (!/^\d{9,10}$/.test(uid)) return res.status(400).json({ error: "Genshin UID нь 9–10 оронтой тоо байх ёстой." });
    const cached = genshinUidCache.get(uid);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("Cache-Control", "public, max-age=60");
      return res.json(cached.payload);
    }
    try {
      const response = await fetch(`https://enka.network/api/uid/${uid}/`, {
        headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game/1.0 (Genshin UID showcase)" },
        signal: AbortSignal.timeout(12000)
      });
      if (response.status === 404) return res.status(404).json({ error: "UID олдсонгүй, эсвэл тоглогчийн showcase нээлттэй биш байна." });
      if (response.status === 429) return res.status(429).json({ error: "Enka.Network хүсэлтийн хязгаарт хүрсэн байна. Түр хүлээгээд дахин оролдоно уу." });
      if (!response.ok) return res.status(502).json({ error: "Genshin мэдээллийн эх сурвалж түр боломжгүй байна." });
      const data = await response.json() as Record<string, any>;
      if (!data.avatarInfoList?.length) return res.status(404).json({ error: "Энэ UID дээр Character Showcase хоосон эсвэл Show Character Details унтраалттай байна." });
      const payload = {
        uid,
        playerInfo: data.playerInfo || {},
        avatarInfoList: data.avatarInfoList,
        ttl: Number(data.ttl || 60),
        source: "Enka.Network"
      };
      const ttl = Math.max(60, Math.min(Number(data.ttl || 300), 3600));
      genshinUidCache.set(uid, { expiresAt: Date.now() + ttl * 1000, payload });
      res.setHeader("Cache-Control", `public, max-age=${Math.min(ttl, 300)}`);
      return res.json(payload);
    } catch {
      return res.status(502).json({ error: "UID мэдээлэл татаж чадсангүй. Дахин оролдоно уу." });
    }
  });

  // Genshin reference catalogue. Uses the MIT-licensed genshin-db API data,
  // originally compiled from community wiki and game-data sources; no Fandom scraping.
  router.get("/genshin-catalog/:folder", async (req, res) => {
    const allowed = new Set(["characters", "weapons", "artifacts", "materials", "talents", "constellations", "domains"]);
    const folder = String(req.params.folder || "").toLowerCase();
    const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    if (!allowed.has(folder)) return res.status(400).json({ error: "Каталогын төрөл буруу байна." });
    try {
      const url = new URL(`https://genshin-db-api.vercel.app/api/v5/${folder}`);
      url.searchParams.set("query", query || "names");
      url.searchParams.set("matchCategories", "true");
      url.searchParams.set("verboseCategories", "true");
      url.searchParams.set("dumpResult", "true");
      url.searchParams.set("resultLanguage", "English");
      url.searchParams.set("queryLanguages", "English");
      const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game/1.0" }, signal: AbortSignal.timeout(10000) });
      if (response.status === 429) return res.status(429).json({ error: "Каталогын хүсэлтийн хязгаарт хүрлээ. Түр хүлээнэ үү." });
      if (!response.ok) return res.status(502).json({ error: "Genshin каталогын эх сурвалж түр ажиллахгүй байна." });
      const payload = await response.json() as Record<string, any>;
      const result = payload?.result ?? payload;
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.json({ folder, query, result, source: "genshin-db", license: "MIT" });
    } catch {
      return res.status(502).json({ error: "Genshin каталогын мэдээлэл татаж чадсангүй." });
    }
  });

  // Character and weapon base-stat progression by level (including ascension breakpoints).
  router.get("/genshin-stats", async (req, res) => {
    const folder = typeof req.query.folder === "string" ? req.query.folder : "characters";
    const name = typeof req.query.name === "string" ? req.query.name.trim().slice(0, 80) : "";
    if (!["characters", "weapons"].includes(folder) || !name) {
      return res.status(400).json({ error: "Дүр эсвэл зэвсгийн нэр шаардлагатай." });
    }
    try {
      const url = new URL("https://genshin-db-api.vercel.app/api/v5/stats");
      url.searchParams.set("folder", folder);
      url.searchParams.set("query", name);
      url.searchParams.set("dumpResult", "true");
      url.searchParams.set("queryLanguages", "English");
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game/1.0" },
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) return res.status(502).json({ error: "Genshin түвшний үзүүлэлтийн сан түр боломжгүй байна." });
      const payload = await response.json() as Record<string, any>;
      const result = payload?.result ?? payload;
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.json({ folder, name, result, source: "genshin-db" });
    } catch {
      return res.status(502).json({ error: "Түвшин тус бүрийн үзүүлэлт татаж чадсангүй." });
    }
  });

  // Best-effort English-to-Mongolian translation for Genshin reference text.
  const genshinTranslationCache = new Map<string, string>();
  router.get("/genshin-translate", async (req, res) => {
    const sourceText = typeof req.query.text === "string" ? req.query.text.trim().slice(0, 1200) : "";
    if (!sourceText) return res.status(400).json({ error: "Орчуулах текст хоосон байна." });
    const cached = genshinTranslationCache.get(sourceText);
    if (cached) return res.json({ translatedText: cached, sourceLanguage: "en", targetLanguage: "mn" });
    try {
      const url = new URL("https://translate.googleapis.com/translate_a/single");
      url.searchParams.set("client", "gtx"); url.searchParams.set("sl", "auto");
      url.searchParams.set("tl", "mn"); url.searchParams.set("dt", "t"); url.searchParams.set("q", sourceText);
      const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game/1.0" }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) return res.status(502).json({ error: "Орчуулгын үйлчилгээ түр боломжгүй байна." });
      const payload = await response.json() as any;
      const translatedText = Array.isArray(payload?.[0]) ? payload[0].map((part: any) => Array.isArray(part) ? part[0] : "").join("") : "";
      if (!translatedText) return res.status(502).json({ error: "Орчуулга буцаасангүй." });
      if (genshinTranslationCache.size >= 500) genshinTranslationCache.clear();
      genshinTranslationCache.set(sourceText, translatedText);
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.json({ translatedText, sourceLanguage: "en", targetLanguage: "mn" });
    } catch { return res.status(502).json({ error: "Орчуулгын үйлчилгээтэй холбогдож чадсангүй." }); }
  });

  // Resolve Genshin catalogue artwork from the community Fandom image library.
  // Return the real MediaWiki image URL instead of guessing CDN paths.
  router.get("/genshin-image", async (req, res) => {
    const name = typeof req.query.name === "string" ? req.query.name.trim().slice(0, 100) : "";
    const folder = typeof req.query.folder === "string" ? req.query.folder.toLowerCase() : "characters";
    const prefixes: Record<string, string> = {
      characters: "Character",
      weapons: "Weapon",
      artifacts: "Artifact",
      materials: "Item",
      talents: "Talent",
      constellations: "Constellation",
      domains: "Domain"
    };
    if (!name || !prefixes[folder]) return res.status(400).json({ error: "Зургийн хайлтын мэдээлэл дутуу байна." });
    try {
      const apiUrl = new URL("https://genshin-impact.fandom.com/api.php");
      apiUrl.searchParams.set("action", "query");
      apiUrl.searchParams.set("format", "json");
      apiUrl.searchParams.set("formatversion", "2");
      apiUrl.searchParams.set("list", "search");
      apiUrl.searchParams.set("srnamespace", "6");
      apiUrl.searchParams.set("srlimit", "10");
      apiUrl.searchParams.set("srsearch", `"${prefixes[folder]} ${name}"`);
      const searchResponse = await fetch(apiUrl, {
        headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game/1.0 (Genshin catalogue image lookup)" },
        signal: AbortSignal.timeout(10000)
      });
      if (!searchResponse.ok) return res.status(502).json({ error: "Fandom зургийн сан түр ажиллахгүй байна." });
      const searchData = await searchResponse.json() as any;
      const hits = Array.isArray(searchData?.query?.search) ? searchData.query.search : [];
      if (!hits.length) return res.status(404).json({ error: "Fandom дээр тохирох зураг олдсонгүй." });
      const normalized = name.toLowerCase().replace(/[^a-z0-9]/g, "");
      const ranked = hits.map((hit: any) => {
        const title = String(hit.title || "").replace(/^File:/i, "");
        const compact = title.toLowerCase().replace(/[^a-z0-9]/g, "");
        const exact = compact.includes(normalized) ? 2 : 0;
        const icon = /icon|portrait|thumb/i.test(title) ? 1 : 0;
        return { hit, score: exact + icon };
      }).sort((x: any, y: any) => y.score - x.score);
      const pageId = ranked[0]?.hit?.pageid;
      if (!pageId) return res.status(404).json({ error: "Fandom зураг олдсонгүй." });
      const imageUrl = new URL("https://genshin-impact.fandom.com/api.php");
      imageUrl.searchParams.set("action", "query");
      imageUrl.searchParams.set("format", "json");
      imageUrl.searchParams.set("formatversion", "2");
      imageUrl.searchParams.set("pageids", String(pageId));
      imageUrl.searchParams.set("prop", "imageinfo");
      imageUrl.searchParams.set("iiprop", "url|extmetadata");
      imageUrl.searchParams.set("iiurlwidth", "320");
      const imageResponse = await fetch(imageUrl, {
        headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game/1.0 (Genshin catalogue image lookup)" },
        signal: AbortSignal.timeout(10000)
      });
      if (!imageResponse.ok) return res.status(502).json({ error: "Fandom зургийн мэдээлэл авч чадсангүй." });
      const imageData = await imageResponse.json() as any;
      const page = imageData?.query?.pages?.[0];
      const info = page?.imageinfo?.[0];
      if (!info?.thumburl && !info?.url) return res.status(404).json({ error: "Зургийн URL олдсонгүй." });
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.json({
        title: page.title,
        url: info.thumburl || info.url,
        originalUrl: info.url,
        descriptionUrl: info.descriptionurl,
        license: info.extmetadata?.LicenseShortName?.value || "Лицензийг эх хуудсаас шалгана уу",
        attribution: info.extmetadata?.Artist?.value || ""
      });
    } catch {
      return res.status(502).json({ error: "Fandom зургийн сангаас зураг хайхад алдаа гарлаа." });
    }
  });

  // Public Steam profile lookup for CS2 / Dota 2. This does not verify ownership.
  // Cached Enka game-data dictionaries resolve numeric text hashes into readable names.
  type GenshinReferenceData = { locs: Record<string, any>; avatars: Record<string, any>; weapons: Record<string, any>; relics: Record<string, any> };
  let genshinReferenceCache: { expiresAt: number; data: GenshinReferenceData } | null = null;
  const getGenshinReferenceData = async (): Promise<GenshinReferenceData> => {
    if (genshinReferenceCache && genshinReferenceCache.expiresAt > Date.now()) return genshinReferenceCache.data;
    const base = "https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/gi/";
    const fetchJson = async (url: string) => {
      const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("Genshin reference data unavailable");
      return response.json();
    };
    const [locs, avatars, weapons, relics] = await Promise.all([
      fetchJson(base + "locs.json"), fetchJson(base + "avatars.json"),
      fetchJson(base + "weapons.json"), fetchJson(base + "relics.json")
    ]);
    const data = { locs: (locs as any).en || {}, avatars: avatars as Record<string, any>,
      weapons: weapons as Record<string, any>, relics: relics as Record<string, any> };
    genshinReferenceCache = { data, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
    return data;
  };
  const localizeGenshinHash = (locs: Record<string, any>, hash: unknown): string | null =>
    hash == null ? null : (locs[String(hash)] == null ? null : String(locs[String(hash)]));

  router.post("/lookup", requireAuth, async (req, res) => {
    const gameId = typeof req.body?.gameId === "string" ? req.body.gameId : "";
    const steamId = typeof req.body?.playerIdentifier === "string" ? req.body.playerIdentifier.trim() : "";

    if (gameId === "genshin_impact") {
      const uid = steamId;
      if (!/^\d{8,10}$/.test(uid)) {
        return res.status(400).json({ error: "Genshin Impact UID нь 8–10 оронтой тоо байх ёстой." });
      }
      try {
        const response = await fetch(`https://enka.network/api/uid/${encodeURIComponent(uid)}/`, {
          headers: { "User-Agent": "LOREVERSE-Game/1.0 (public player profile lookup)", Accept: "application/json" },
          signal: AbortSignal.timeout(12000)
        });
        if (response.status === 404) return res.status(404).json({ error: "Genshin профайл олдсонгүй эсвэл Showcase нээлттэй биш байна." });
        if (response.status === 429) return res.status(429).json({ error: "Enka.Network хүсэлтийн хязгаарт хүрлээ. Түр хүлээгээд дахин оролдоно уу." });
        if (!response.ok) return res.status(502).json({ error: `Genshin мэдээллийн эх сурвалж алдаа буцаалаа (${response.status}).` });
        const data = await response.json() as Record<string, any>;
        const player = data.playerInfo || {};
        const reference = await getGenshinReferenceData().catch(() => null);
        const locs = reference?.locs || {};
        const avatarCatalog = reference?.avatars || {};
        const weaponCatalog = reference?.weapons || {};
        const relicCatalog = reference?.relics || {};
        const characters = Array.isArray(data.avatarInfoList) ? data.avatarInfoList.slice(0, 12).map((c: any) => {
          const props = c.fightPropMap || {};
          const weapon = (c.equipList || []).find((e: any) => e.weapon);
          const artifacts = (c.equipList || []).filter((e: any) => e.reliquary);
          const avatarMeta = avatarCatalog[String(c.avatarID ?? c.avatarId)] || {};
          const valueOf = (item: any) => item?.propValue ?? item?.statValue ?? null;
          const affixValues = weapon?.weapon?.affixMap ? Object.values(weapon.weapon.affixMap) : [];
          const levelValue = c.propMap?.["4001"]?.val ?? c.propMap?.["4001"]?.ival ?? c.level ?? null;
          const weaponMeta = weapon ? weaponCatalog[String(weapon.itemId)] || {} : {};
          const weaponName = weapon ? (localizeGenshinHash(locs, weapon.flat?.nameTextHashMap) ||
            localizeGenshinHash(locs, weaponMeta.NameTextMapHash)) : null;
          const talents = (Array.isArray(avatarMeta.SkillOrder) ? avatarMeta.SkillOrder : Object.keys(c.skillLevelMap || {}).map(Number))
            .map((skillId: number, index: number) => ({
              id: String(skillId),
              name: ["Энгийн довтолгоо", "Элемент ур чадвар", "Элемент тэсрэлт"][index] || ("Нэмэлт чадвар " + (index + 1)),
              level: c.skillLevelMap?.[String(skillId)] ?? c.skillLevelMap?.[skillId] ?? null,
              icon: avatarMeta.Skills?.[String(skillId)] || null
            })).filter((talent: any) => talent.level != null);
          return {
            avatarId: c.avatarID ?? c.avatarId ?? null,
            name: Number(c.avatarID ?? c.avatarId) === 10000005 ? "Аялагч (Эрэгтэй)" :
              Number(c.avatarID ?? c.avatarId) === 10000007 ? "Аялагч (Эмэгтэй)" :
              localizeGenshinHash(locs, avatarMeta.NameTextMapHash) ||
              String(avatarMeta.SideIconName || "").replace(/^.*Side_/, "").replace(/\.png$/, ""),
            element: avatarMeta.Element && avatarMeta.Element !== "None" ? avatarMeta.Element :
              ({504:"Wind",704:"Rock",804:"Electric",904:"Grass",1004:"Water",1104:"Fire"} as Record<number,string>)[Number(c.skillDepotId)] ?? null,
            weaponType: avatarMeta.WeaponType || ({1:"WEAPON_SWORD_ONE_HAND",2:"WEAPON_CLAYMORE",3:"WEAPON_POLE",4:"WEAPON_BOW",5:"WEAPON_CATALYST"} as Record<number,string>)[Number(weaponCatalog[String(weapon?.itemId)]?.WeaponType)] || null,
            rarity: avatarMeta.QualityType === "QUALITY_ORANGE" ? 5 : avatarMeta.QualityType === "QUALITY_PURPLE" ? 4 : null,
            level: levelValue == null ? null : Number(levelValue),
            ascension: c.propMap?.["1002"]?.val ?? c.propMap?.["1002"]?.ival ?? null,
            constellation: Array.isArray(c.talentIdList) ? c.talentIdList.length : 0,
            friendship: c.fetterInfo?.expLevel ?? null,
            talentLevels: c.skillLevelMap || {},
            talents,
            stats: {
              hp: props["2"] ?? null, baseHp: props["1"] ?? null,
              atk: props["5"] ?? null, baseAtk: props["4"] ?? null,
              def: props["8"] ?? null, baseDef: props["7"] ?? null,
              critRate: props["20"] ?? null, critDmg: props["22"] ?? null,
              energyRecharge: props["23"] ?? null, elementalMastery: props["28"] ?? null,
              healingBonus: props["26"] ?? null, incomingHealingBonus: props["27"] ?? null,
              physicalResistance: props["29"] ?? null,
              physicalDamage: props["30"] ?? null,
              pyroDamage: props["40"] ?? null, electroDamage: props["41"] ?? null,
              hydroDamage: props["42"] ?? null, dendroDamage: props["43"] ?? null,
              anemoDamage: props["44"] ?? null, geoDamage: props["45"] ?? null,
              cryoDamage: props["46"] ?? null,
              pyroResistance: props["50"] ?? null, electroResistance: props["51"] ?? null,
              hydroResistance: props["52"] ?? null, dendroResistance: props["53"] ?? null,
              anemoResistance: props["54"] ?? null, geoResistance: props["55"] ?? null,
              cryoResistance: props["56"] ?? null, shieldStrength: props["81"] ?? null
            },
            weapon: weapon ? {
              id: weapon.itemId, name: weaponName, level: weapon.weapon?.level ?? null,
              ascension: weapon.weapon?.promoteLevel ?? null,
              refinement: affixValues.length ? Number(affixValues[0]) + 1 : null,
              rarity: weapon.flat?.rankLevel ?? weaponMeta.Rarity ?? null,
              icon: weapon.flat?.icon ?? weaponMeta.Icon?.replace(/^\/ui\//, "").replace(/\.png$/, "") ?? null,
              stats: Array.isArray(weapon.flat?.weaponStats) ? weapon.flat.weaponStats.map((item: any) => ({
                propId: item.appendPropId ?? item.propId ?? null, value: valueOf(item)
              })) : [],
              baseAttack: weaponMeta.BaseProps?.["4"] ?? null
            } : null,
            artifacts: artifacts.map((a: any) => {
              const relicMeta = relicCatalog.Items?.[String(a.itemId)] || {};
              const setMeta = relicCatalog.Sets?.[String(relicMeta.SetId)] || {};
              return {
                id: a.itemId, name: localizeGenshinHash(locs, a.flat?.nameTextHashMap),
                level: a.reliquary?.level ?? null,
                rarity: a.flat?.rankLevel ?? relicMeta.Rarity ?? null,
                setId: relicMeta.SetId ?? null,
                setName: localizeGenshinHash(locs, setMeta.Name) || localizeGenshinHash(locs, a.flat?.setNameTextHashMap),
                icon: a.flat?.icon ?? null, slot: a.flat?.equipType ?? null,
                mainStat: a.flat?.reliquaryMainstat ? {
                  propId: a.flat.reliquaryMainstat.mainPropId ?? null,
                  value: valueOf(a.flat.reliquaryMainstat)
                } : null,
                substats: (a.flat?.reliquarySubstats || []).map((item: any) => ({
                  propId: item.appendPropId ?? item.propId ?? null, value: valueOf(item)
                }))
              };
            })
          };
        }) : [];
        const showList = Array.isArray(player.showAvatarInfoList) ? player.showAvatarInfoList : [];
        res.setHeader("Cache-Control", "public, max-age=300");
        return res.json({
          profile: {
            displayName: String(player.nickname || `Genshin ${uid}`),
            avatarUrl: "",
            playerIdentifier: uid,
            levelRank: `AR ${player.level ?? "—"} · WL ${player.worldLevel ?? "—"}`,
            bio: String(player.signature || ""),
            gameName: "Genshin Impact",
            gameId, source: "enka_network_public_showcase", verified: false
          },
          details: {
            genshin: {
              uid, nickname: player.nickname || null, signature: player.signature || "",
              adventureRank: player.level ?? null, worldLevel: player.worldLevel ?? null,
              achievements: player.finishAchievementNum ?? null,
              abyssFloor: player.towerFloorIndex ?? null, abyssChamber: player.towerLevelIndex ?? null,
              namecardId: player.namecardId ?? null, profilePictureAvatarId: player.profilePicture?.avatarId ?? null,
              showcasedCharacters: showList.map((c: any) => ({ avatarId: c.avatarId, level: c.level, costumeId: c.costumeId ?? null })),
              characters, showcaseCount: characters.length, ttl: data.ttl ?? null,
              showcasePublic: characters.length > 0
            }
          },
          notice: "Enka.Network-ээс татсан нийтийн Showcase мэдээлэл. Зөвхөн тоглогчийн Showcase-д тавьсан дүрүүд харагдана. Нууцалсан мэдээлэл, бүх дүрийн жагсаалт болон эзэмшлийг баталгаажуулахгүй."
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Genshin UID хайлт амжилтгүй.";
        return res.status(502).json({ error: message });
      }
    }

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
        .limit(200);
      if (error) return res.status(400).json({ error: error.message });

      // Show one profile per game + player identifier. Newest record wins.
      const seen = new Set<string>();
      const uniqueRows = (data ?? []).filter((row: any) => {
        const gameKey = String(row.game_id ?? "").trim().toLowerCase();
        const playerKey = String(row.player_identifier ?? "").trim().toLowerCase();
        const key = gameKey && playerKey ? gameKey + "::" + playerKey : String(row.id);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      res.json({ profiles: uniqueRows.map(mapProfile) });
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
      // Prevent adding the same game profile for the same player identifier twice.
      const { data: existing, error: existingError } = await req.userDb!
        .from("game_profiles")
        .select("*")
        .eq("user_id", req.authUser!.id)
        .eq("game_id", v.gameId)
        .eq("player_identifier", v.playerIdentifier)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existingError) return res.status(400).json({ error: existingError.message });
      if (existing) {
        return res.status(409).json({
          error: "Энэ тоглоомын профайл аль хэдийн бүртгэгдсэн байна.",
          profile: mapProfile(existing)
        });
      }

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
