import express from "express";
import type { SteamClient } from "../steam.js";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";

function getRequestOrigin(req: express.Request): string {
  if (process.env.BASE_URL) return new URL(process.env.BASE_URL).origin;
  const host = req.get("x-forwarded-host") || req.get("host") || `localhost:${process.env.PORT || 3000}`;
  const proto = (req.get("x-forwarded-proto") || req.protocol || "http").split(",")[0].trim();
  return `${proto}://${host}`;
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

  // Start optional Steam ownership verification for an already-authenticated Supabase user
  router.post("/steam/start", requireAuth, (req, res) => {
    if (!provider.isAdminConfigured()) {
      return res.status(503).json({
        error: "Steam холболт баталгаажуулахад серверийн SUPABASE_SERVICE_ROLE_KEY тохируулагдсан байх шаардлагатай."
      });
    }
    const origin = getRequestOrigin(req);
    const redirectUrl = steamClient.createLinkRedirectUrl(req.authUser!.id, origin);
    res.json({ redirectUrl });
  });

  // Steam OpenID 2.0 callback — verifies signed HMAC state AND Steam check_authentication before saving link
  router.get("/steam/callback", async (req, res) => {
    const adminDb = provider.createAdminClient();
    if (!adminDb) {
      return res.redirect("/#stats?steam_link_error=server_not_configured");
    }
    const origin = getRequestOrigin(req);
    try {
      const { userId, steamId } = await steamClient.verifyLinkCallback(
        req.query as Record<string, unknown>,
        origin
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

      // Check if this Steam ID is already verified by another LOREVERSE user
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
