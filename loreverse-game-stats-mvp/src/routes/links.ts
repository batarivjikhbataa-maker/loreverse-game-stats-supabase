import express from "express";
import type { SteamClient } from "../steam.js";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";

function getRequestOrigin(req: express.Request): string {
  // Steam OpenID callback must return to this Render app, never the Supabase project URL.
  const forwardedHost = req.get("x-forwarded-host") || req.get("host");
  if (forwardedHost) {
    const proto = (req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0].trim();
    return `${proto}://${forwardedHost.split(",")[0].trim()}`;
  }
  const configuredBase = process.env.BASE_URL?.trim();
  if (configuredBase) {
    const parsed = new URL(configuredBase);
    if (!parsed.hostname.endsWith(".supabase.co")) return parsed.origin;
  }
  return `http://localhost:${process.env.PORT || 3000}`;
}

export function createLinksRouter(provider: SupabaseProvider, steamClient: SteamClient) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/", requireAuth, async (req, res, next) => {
    try {
      const { data, error } = await req.userDb!
        .from("game_external_links")
        .select("id, provider, external_id, display_name, verified, verified_at")
        .eq("user_id", req.authUser!.id);
      if (error) return res.status(400).json({ error: error.message });
      res.json({
        links: (data ?? []).map((row: Record<string, unknown>) => ({
          id: row.id,
          provider: row.provider,
          externalId: row.external_id,
          displayName: row.display_name ?? "",
          verified: Boolean(row.verified),
          verifiedAt: row.verified_at
        }))
      });
    } catch (e) {
      next(e);
    }
  });

  // Start optional Steam ownership verification — requires STEAM_LINK_STATE_SECRET and persistent Supabase nonce storage
  router.post("/steam/start", requireAuth, async (req, res, next) => {
    if (!steamClient.isLinkSecretConfigured()) {
      return res.status(503).json({
        error: "STEAM_LINK_STATE_SECRET тохируулагдаагүй тул Steam холболтыг эхлүүлэх боломжгүй."
      });
    }
    const adminDb = provider.createAdminClient();
    if (!adminDb) {
      return res.status(503).json({
        error: "Steam холболт баталгаажуулахад серверийн SUPABASE_SERVICE_ROLE_KEY тохируулагдсан байх шаардлагатай."
      });
    }

    const origin = getRequestOrigin(req);
    try {
      const { redirectUrl, nonce, expiresAt } = steamClient.createLinkRedirectUrl(req.authUser!.id, origin);
      const nowIso = new Date().toISOString();

      // Best-effort cleanup of expired nonces, then persist single-use nonce in Supabase
      await adminDb.from("game_steam_link_nonces").delete().lt("expires_at", nowIso);

      const { error } = await adminDb.from("game_steam_link_nonces").insert({
        nonce,
        user_id: req.authUser!.id,
        origin,
        expires_at: expiresAt
      });
      if (error) {
        return res.status(500).json({ error: "Steam баталгаажуулалтын төлөв хадгалахад алдаа гарлаа" });
      }

      res.json({ redirectUrl });
    } catch (e) {
      next(e);
    }
  });

  // Steam OpenID 2.0 callback — verifies signed state, atomic single-use Supabase nonce, return_to, claimed_id, and check_authentication
  router.get("/steam/callback", async (req, res) => {
    if (!steamClient.isLinkSecretConfigured()) {
      return res.redirect("/#stats?steam_link_error=server_not_configured");
    }
    const adminDb = provider.createAdminClient();
    if (!adminDb) {
      return res.redirect("/#stats?steam_link_error=server_not_configured");
    }
    const origin = getRequestOrigin(req);

    try {
      const { userId, steamId } = await steamClient.verifyLinkCallback(
        req.query as Record<string, unknown>,
        origin,
        async ({ nonce, userId: expectedUserId, origin: expectedOrigin }) => {
          const nowIso = new Date().toISOString();
          const { data: consumedRow, error: consumeErr } = await adminDb
            .from("game_steam_link_nonces")
            .update({ consumed_at: nowIso })
            .eq("nonce", nonce)
            .eq("user_id", expectedUserId)
            .eq("origin", expectedOrigin)
            .is("consumed_at", null)
            .gt("expires_at", nowIso)
            .select("nonce")
            .maybeSingle();

          if (consumeErr || !consumedRow) return false;
          return true;
        }
      );

      let displayName = "";
      if (steamClient.isConfigured()) {
        try {
          const summary = await steamClient.get<any>("ISteamUser/GetPlayerSummaries", {
            steamids: steamId
          });
          displayName = String(summary?.response?.players?.[0]?.personaname || "").slice(0, 100);
        } catch {
          // Optional persona name lookup; Steam ID ownership is already OpenID-verified
        }
      }

      const { data: existingOwner } = await adminDb
        .from("game_external_links")
        .select("user_id")
        .eq("provider", "steam")
        .eq("external_id", steamId)
        .maybeSingle();

      if (existingOwner && String((existingOwner as Record<string, unknown>).user_id) !== userId) {
        return res.redirect("/#stats?steam_link_error=steam_already_linked");
      }

      const { data: ownExisting } = await adminDb
        .from("game_external_links")
        .select("id")
        .eq("user_id", userId)
        .eq("provider", "steam")
        .maybeSingle();

      const payload = {
        user_id: userId,
        provider: "steam",
        external_id: steamId,
        display_name: displayName,
        verified: true,
        verified_at: new Date().toISOString()
      };

      const { error } = ownExisting
        ? await adminDb
            .from("game_external_links")
            .update(payload)
            .eq("id", (ownExisting as Record<string, unknown>).id)
        : await adminDb.from("game_external_links").insert(payload);

      if (error) {
        return res.redirect("/#stats?steam_link_error=save_failed");
      }
      return res.redirect("/#stats?steam_linked=1");
    } catch {
      return res.redirect("/#stats?steam_link_error=verification_failed");
    }
  });

  router.delete("/steam", requireAuth, async (req, res, next) => {
    try {
      const { error } = await req.userDb!
        .from("game_external_links")
        .delete()
        .eq("user_id", req.authUser!.id)
        .eq("provider", "steam");
      if (error) return res.status(400).json({ error: error.message });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
}
