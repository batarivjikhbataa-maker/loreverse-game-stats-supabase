import express from "express";
import { fileURLToPath } from "node:url";
import helmet from "helmet";
import { createAiRouter } from "./ai.js";
import { createCommunityRouter } from "./routes/community.js";
import { createLibraryRouter } from "./routes/library.js";
import { createLinksRouter } from "./routes/links.js";
import { createMarketplaceRouter, isMarketplaceAdminConfigured } from "./routes/marketplace.js";
import { createProfilesRouter } from "./routes/profiles.js";
import { createStatsRouter } from "./routes/stats.js";
import { createEnvSteamClient, type SteamClient } from "./steam.js";
import {
  createEnvSupabaseProvider,
  makeRequireSupabaseAuth,
  SUPABASE_PROJECT_REF,
  type SupabaseProvider
} from "./supabase.js";

export interface AppDeps {
  supabaseProvider?: SupabaseProvider;
  steamClient?: SteamClient;
}

export function createApp(deps: AppDeps = {}) {
  const provider = deps.supabaseProvider ?? createEnvSupabaseProvider();
  const steamClient = deps.steamClient ?? createEnvSteamClient();
  const requireAuth = makeRequireSupabaseAuth(provider);
  const production = process.env.NODE_ENV === "production";

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json({ limit: "64kb" }));

  const buckets = new Map<string, { count: number; resetAt: number }>();
  let lastBucketSweep = 0;
  const rateLimit = (limit: number, windowMs: number): express.RequestHandler => (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    if (now - lastBucketSweep > 60_000) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      lastBucketSweep = now;
    }
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count++;
    if (bucket.count > limit) {
      return res.status(429).json({ error: "Хэт олон хүсэлт илгээлээ. Дараа дахин оролдоно уу." });
    }
    next();
  };

  // Public Supabase client configuration (URL + Publishable/Anon key only; never Service Role or state secrets)
  app.get("/api/config", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const cfg = provider.getPublicConfig();
    const diag = provider.getDiagnostics?.();
    res.json({
      projectRef: cfg.projectRef,
      supabaseUrl: cfg.supabaseUrl,
      supabaseAnonKey: cfg.supabaseAnonKey,
      supabaseConfigured: cfg.supabaseConfigured,
      publicKeySource: cfg.publicKeySource ?? diag?.publicKeySource ?? null,
      missingEnvVars: cfg.missingEnvVars ?? diag?.missingEnvVars ?? [],
      invalidEnvVars: cfg.invalidEnvVars ?? diag?.invalidEnvVars ?? [],
      configIssue: cfg.configIssue ?? diag?.configIssue ?? null,
      steamStatsApiConfigured: steamClient.isConfigured(),
      steamLinkConfigured: steamClient.isLinkSecretConfigured() && provider.isAdminConfigured(),
      aiConfigured: Boolean(process.env.OPENAI_API_KEY)
    });
  });

  app.get("/api/public/overview", async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    const admin = provider.createAdminClient();
    if (!admin) return res.status(503).json({ error: "Public overview is temporarily unavailable" });
    try {
      const [profiles, library, players, verified] = await Promise.all([
        admin.from("game_profiles").select("id", { count: "exact", head: true }),
        admin.from("game_library").select("id", { count: "exact", head: true }),
        admin.from("game_profiles").select("id", { count: "exact", head: true }).not("player_identifier", "is", null).neq("player_identifier", ""),
        admin.from("game_stats").select("id", { count: "exact", head: true }).eq("verified", true)
      ]);
      const error = profiles.error || library.error || players.error || verified.error;
      if (error) return res.status(503).json({ error: "Overview data unavailable" });
      res.json({
        profiles: profiles.count ?? 0,
        library: library.count ?? 0,
        players: players.count ?? 0,
        verifiedStats: verified.count ?? 0,
        updatedAt: new Date().toISOString()
      });
    } catch {
      res.status(503).json({ error: "Overview data unavailable" });
    }
  });

  app.get("/public/overview-widget", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.type("html").send(`<!doctype html>
<html lang="mn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,sans-serif;background:transparent;color:#f7f7ff}
.wrap{max-width:1080px;margin:0 auto;padding:26px 18px;border-radius:22px;background:radial-gradient(circle at 90% 0%,#493b83 0,transparent 38%),linear-gradient(135deg,#0b1020,#171333 58%,#101d32);overflow:hidden}
.head{text-align:center;margin:0 0 22px}.tag{font-size:10px;font-weight:800;letter-spacing:.2em;color:#b9a8ff}.head h2{margin:8px 0;color:#fff;font-size:clamp(23px,4vw,34px);line-height:1.2}.head p{margin:0;color:#c0c8df;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.card{min-width:0;padding:18px 15px;border:1px solid #ffffff24;border-radius:16px;background:#ffffff0d;box-shadow:0 8px 28px #0002}
.icon{display:grid;place-items:center;width:36px;height:36px;margin-bottom:13px;border-radius:11px;background:#977bff2b;color:#d3c9ff;font-size:19px}.value{font-size:clamp(27px,4vw,36px);font-weight:850;letter-spacing:-.04em;color:white;line-height:1.1}.label{margin-top:7px;font-size:12px;color:#d0d5e6;line-height:1.4}.foot{margin-top:11px;font-size:10px;color:#9ba6c2}.status{text-align:center;color:#9ba6c2;font-size:10px;margin:15px 0 0}
@media(max-width:700px){.wrap{padding:23px 13px;border-radius:16px}.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.card{padding:14px 12px}.icon{margin-bottom:10px}}
</style></head><body><section class="wrap"><header class="head"><div class="tag">LOREVERSE PLATFORM DATA</div><h2>Ерөнхий үзүүлэлт</h2><p>LOREVERSE тоглоомын платформын бодит бүртгэл</p></header>
<div class="grid">
<div class="card"><div class="icon">◈</div><div class="value" id="profiles">—</div><div class="label">Нийт тоглоомын профайл</div><div class="foot">Бүртгэгдсэн профайлууд</div></div>
<div class="card"><div class="icon">▦</div><div class="value" id="library">—</div><div class="label">Тоглоомын сан</div><div class="foot">Сангийн бүртгэл</div></div>
<div class="card"><div class="icon">♙</div><div class="value" id="players">—</div><div class="label">Тоглогчийн мэдээлэл</div><div class="foot">Тоглогчийн ID бүртгэлтэй</div></div>
<div class="card"><div class="icon">✓</div><div class="value" id="verifiedStats">—</div><div class="label">Баталгаажсан статистик</div><div class="foot">Албан ёсны API эх сурвалжтай</div></div>
</div><p class="status" id="status">Мэдээлэл ачаалж байна…</p></section>
<script>
(async()=>{const status=document.getElementById('status');try{const r=await fetch('/api/public/overview',{cache:'no-store'});if(!r.ok)throw Error('not available');const d=await r.json();for(const k of ['profiles','library','players','verifiedStats'])document.getElementById(k).textContent=Number(d[k]||0).toLocaleString('mn-MN');status.textContent='Сүүлд шинэчилсэн: '+new Date(d.updatedAt).toLocaleString('mn-MN')}catch(e){status.textContent='Үзүүлэлтийг түр ачаалж чадсангүй.'}})();
</script></body></html>`);
  });

  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const diag = provider.getDiagnostics?.();
    const marketplaceAdminConfigured = isMarketplaceAdminConfigured();
    const serverMissingVars: string[] = [];
    if (!provider.isAdminConfigured()) serverMissingVars.push("SUPABASE_SERVICE_ROLE_KEY");
    if (!marketplaceAdminConfigured) serverMissingVars.push("MARKETPLACE_ADMIN_USER_ID");
    if (!steamClient.isLinkSecretConfigured()) serverMissingVars.push("STEAM_LINK_STATE_SECRET");

    res.json({
      ok: true,
      service: "LOREVERSE GAME",
      authProvider: "supabase",
      supabaseProject: SUPABASE_PROJECT_REF,
      supabaseConfigured: provider.isConfigured(),
      publicKeySource: diag?.publicKeySource ?? null,
      missingEnvVars: diag?.missingEnvVars ?? [],
      invalidEnvVars: diag?.invalidEnvVars ?? [],
      configIssue: diag?.configIssue ?? null,
      adminClientConfigured: provider.isAdminConfigured(),
      marketplaceAdminConfigured,
      serverMissingVars,
      steamStatsApiConfigured: steamClient.isConfigured(),
      steamLinkConfigured: steamClient.isLinkSecretConfigured() && provider.isAdminConfigured(),
      aiConfigured: Boolean(process.env.OPENAI_API_KEY),
      environment: production ? "production" : "development"
    });
  });

  // Verified Supabase Auth identity endpoint
  app.get("/api/me", requireAuth, (req, res) => {
    res.json({
      user: {
        id: req.authUser!.id,
        email: req.authUser!.email ?? null,
        userMetadata: req.authUser!.user_metadata ?? {}
      }
    });
  });

  app.use("/api/profiles", rateLimit(120, 60_000), createProfilesRouter(provider));
  app.use("/api/library", rateLimit(120, 60_000), createLibraryRouter(provider));
  app.use("/api/links", rateLimit(60, 60_000), createLinksRouter(provider, steamClient));
  app.use("/api/stats", rateLimit(90, 60_000), createStatsRouter(provider, steamClient));
  app.use("/api/marketplace", rateLimit(90, 60_000), createMarketplaceRouter(provider));
  app.use("/api/community", rateLimit(120, 60_000), createCommunityRouter(provider));
  app.use("/api/ai", createAiRouter(provider));

  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Request failed:", err instanceof Error ? err.message : "unknown error");
    res.status(500).json({ error: "Үйлчилгээний хүсэлтийг боловсруулахад алдаа гарлаа" });
  });

  return app;
}
