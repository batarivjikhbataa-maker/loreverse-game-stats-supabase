import express from "express";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";
import {
  buildRiotAuthorizeUrl, createRiotState, decryptRiotToken, encryptRiotToken,
  exchangeRiotCode, getRiotIdentity, getRiotSummoner, riotApiGet,
  riotApiIsConfigured, riotIsConfigured, verifyRiotState
} from "../riot.js";

function callbackUrl(req: express.Request): string {
  const configured = process.env.RIOT_REDIRECT_URI?.trim();
  if (configured) return new URL(configured).origin;
  const host = req.get("x-forwarded-host") || req.get("host") || "";
  const proto = (req.get("x-forwarded-proto") || "https").split(",")[0].trim();
  return `${proto}://${host.split(",")[0].trim()}`;
}
function returnToApp(req: express.Request, result: string): string {
  return `${callbackUrl(req)}/?section=profiles&riot_link=${encodeURIComponent(result)}`;
}

export function createRiotRouter(provider: SupabaseProvider) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/status", requireAuth, async (req, res) => {
    const admin = provider.createAdminClient();
    if (!admin) return res.status(503).json({ error: "Supabase admin client тохируулаагүй байна." });
    const { data, error } = await admin.from("riot_accounts")
      .select("game_name,tag_line,platform_id,verified_at,updated_at")
      .eq("user_id", req.authUser!.id).maybeSingle();
    if (error) return res.status(500).json({ error: "Riot холболтын төлөв уншихад алдаа гарлаа." });
    res.setHeader("Cache-Control", "no-store");
    res.json({ configured: riotIsConfigured(), apiConfigured: riotApiIsConfigured(), linked: Boolean(data), account: data ?? null });
  });

  router.post("/connect", requireAuth, async (req, res) => {
    if (!riotIsConfigured()) return res.status(503).json({ error: "Riot RSO серверийн тохиргоо дутуу байна." });
    const admin = provider.createAdminClient();
    if (!admin) return res.status(503).json({ error: "Supabase admin client тохируулаагүй байна." });
    const state = createRiotState(req.authUser!.id);
    const { error } = await admin.from("riot_oauth_states").insert({
      nonce: state.nonce, user_id: req.authUser!.id, expires_at: state.expiresAt
    });
    if (error) return res.status(500).json({ error: "Riot OAuth state хадгалж чадсангүй." });
    res.json({ authorizeUrl: buildRiotAuthorizeUrl(state.state) });
  });

  router.get("/callback", async (req, res) => {
    const errorCode = typeof req.query.error === "string" ? req.query.error : "";
    if (errorCode) return res.redirect(returnToApp(req, "cancelled"));
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const stateToken = typeof req.query.state === "string" ? req.query.state : "";
    if (!code || !stateToken) return res.redirect(returnToApp(req, "invalid_callback"));
    const admin = provider.createAdminClient();
    if (!admin || !riotIsConfigured()) return res.redirect(returnToApp(req, "server_not_configured"));
    try {
      const state = verifyRiotState(stateToken);
      const now = new Date().toISOString();
      const { data: consumed, error: consumeError } = await admin.from("riot_oauth_states")
        .update({ consumed_at: now }).eq("nonce", state.nonce).eq("user_id", state.userId)
        .is("consumed_at", null).gt("expires_at", now).select("nonce").maybeSingle();
      if (consumeError || !consumed) return res.redirect(returnToApp(req, "state_expired"));
      const tokens = await exchangeRiotCode(code);
      const identity = await getRiotIdentity(tokens.access_token);
      const summoner = await getRiotSummoner(identity.platformId, tokens.access_token);
      if (summoner.puuid !== identity.puuid) return res.redirect(returnToApp(req, "identity_mismatch"));
      const payload = {
        user_id: state.userId, puuid: identity.puuid, game_name: identity.gameName,
        tag_line: identity.tagLine, platform_id: identity.platformId, regional_route: identity.regionalRoute,
        summoner_id: summoner.id, summoner_level: summoner.summonerLevel,
        profile_icon_id: summoner.profileIconId,
        access_token_encrypted: encryptRiotToken(tokens.access_token),
        refresh_token_encrypted: tokens.refresh_token ? encryptRiotToken(tokens.refresh_token) : null,
        token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
        verified_at: now, updated_at: now
      };
      const { error } = await admin.from("riot_accounts").upsert(payload, { onConflict: "user_id" });
      if (error) return res.redirect(returnToApp(req, "save_failed"));
      return res.redirect(returnToApp(req, "connected"));
    } catch {
      return res.redirect(returnToApp(req, "verification_failed"));
    }
  });

  router.delete("/disconnect", requireAuth, async (req, res) => {
    const admin = provider.createAdminClient();
    if (!admin) return res.status(503).json({ error: "Supabase admin client тохируулаагүй байна." });
    const { error } = await admin.from("riot_accounts").delete().eq("user_id", req.authUser!.id);
    if (error) return res.status(500).json({ error: "Riot аккаунт салгахад алдаа гарлаа." });
    res.status(204).end();
  });

  router.get("/ranked", requireAuth, async (req, res) => {
    if (!riotApiIsConfigured()) return res.status(503).json({ error: "RIOT_API_KEY серверт тохируулаагүй байна." });
    const admin = provider.createAdminClient();
    if (!admin) return res.status(503).json({ error: "Supabase admin client тохируулаагүй байна." });
    const { data, error } = await admin.from("riot_accounts").select("summoner_id,platform_id").eq("user_id", req.authUser!.id).maybeSingle();
    if (error || !data) return res.status(404).json({ error: "Riot аккаунт холбоогүй байна." });
    try {
      const entries = await riotApiGet<any[]>(data.platform_id, `/lol/league/v4/entries/by-summoner/${encodeURIComponent(data.summoner_id)}`);
      return res.json({ entries, syncedAt: new Date().toISOString() });
    } catch { return res.status(502).json({ error: "Riot ranked мэдээлэл авахад алдаа гарлаа." }); }
  });

  router.get("/mastery", requireAuth, async (req, res) => {
    if (!riotApiIsConfigured()) return res.status(503).json({ error: "RIOT_API_KEY серверт тохируулаагүй байна." });
    const admin = provider.createAdminClient();
    if (!admin) return res.status(503).json({ error: "Supabase admin client тохируулаагүй байна." });
    const { data, error } = await admin.from("riot_accounts").select("puuid,platform_id").eq("user_id", req.authUser!.id).maybeSingle();
    if (error || !data) return res.status(404).json({ error: "Riot аккаунт холбоогүй байна." });
    try {
      const entries = await riotApiGet<any[]>(data.platform_id, `/lol/champion-mastery/v4/champion-masteries/by-puuid/${encodeURIComponent(data.puuid)}/top?count=10`);
      return res.json({ entries, syncedAt: new Date().toISOString() });
    } catch { return res.status(502).json({ error: "Champion mastery мэдээлэл авахад алдаа гарлаа." }); }
  });

  router.get("/matches", requireAuth, async (req, res) => {
    if (!riotApiIsConfigured()) return res.status(503).json({ error: "RIOT_API_KEY серверт тохируулаагүй байна." });
    const count = Math.min(20, Math.max(1, Number(req.query.count) || 10));
    const admin = provider.createAdminClient();
    if (!admin) return res.status(503).json({ error: "Supabase admin client тохируулаагүй байна." });
    const { data, error } = await admin.from("riot_accounts").select("puuid,regional_route").eq("user_id", req.authUser!.id).maybeSingle();
    if (error || !data) return res.status(404).json({ error: "Riot аккаунт холбоогүй байна." });
    try {
      const ids = await riotApiGet<string[]>(data.regional_route,
        `/lol/match/v5/matches/by-puuid/${encodeURIComponent(data.puuid)}/ids?start=0&count=${count}`);
      return res.json({ matchIds: ids, syncedAt: new Date().toISOString() });
    } catch { return res.status(502).json({ error: "Match history авахад алдаа гарлаа." }); }
  });

  return router;
}
