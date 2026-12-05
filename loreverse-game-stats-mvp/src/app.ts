import express from "express";
import helmet from "helmet";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAiRouter } from "./ai.js";
import { createCommunityRouter } from "./routes/community.js";
import { createCommunityRoomsRouter } from "./routes/community-rooms.js";
import { createLibraryRouter } from "./routes/library.js";
import { createLinksRouter } from "./routes/links.js";
import { createMarketplaceRouter, isMarketplaceAdminConfigured } from "./routes/marketplace.js";
import { createProfilesRouter } from "./routes/profiles.js";
import { createStatsRouter } from "./routes/stats.js";
import { createGenshinRouter } from "./routes/genshin.js";
import { createRiotRouter } from "./routes/riot.js";
import { createEnvSteamClient, type SteamClient } from "./steam.js";
import { riotIsConfigured, riotApiIsConfigured } from "./riot.js";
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
  app.use(express.json({ limit: "8mb" }));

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
      riotRsoConfigured: riotIsConfigured() && provider.isAdminConfigured(),
      riotApiConfigured: riotApiIsConfigured(),
      aiConfigured: Boolean(process.env.OPENAI_API_KEY)
    });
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
      riotRsoConfigured: riotIsConfigured() && provider.isAdminConfigured(),
      riotApiConfigured: riotApiIsConfigured(),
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

  app.use("/api/profiles", rateLimit(120, 60_000), createProfilesRouter(provider, steamClient));
  app.use("/api/genshin", rateLimit(60, 60_000), createGenshinRouter());
  app.use("/api/library", rateLimit(120, 60_000), createLibraryRouter(provider, steamClient));
  app.use("/api/links", rateLimit(60, 60_000), createLinksRouter(provider, steamClient));
  app.use("/api/stats", rateLimit(90, 60_000), createStatsRouter(provider, steamClient));
  app.use("/api/riot", rateLimit(60, 60_000), createRiotRouter(provider));
  app.use("/api/marketplace", rateLimit(90, 60_000), createMarketplaceRouter(provider));
  app.use("/api/community", rateLimit(120, 60_000), createCommunityRouter(provider));
  app.use("/api/community/rooms", rateLimit(90, 60_000), createCommunityRoomsRouter(provider));
  app.use("/api/ai", createAiRouter(provider));

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const requireFromHere = createRequire(import.meta.url);
  let supabaseUmdPath = path.resolve(__dirname, "../node_modules/@supabase/supabase-js/dist/umd/supabase.js");
  try {
    supabaseUmdPath = requireFromHere.resolve("@supabase/supabase-js/dist/umd/supabase.js");
  } catch {
    // Fallback to package-local node_modules path
  }
  app.get("/vendor/supabase.js", (_req, res) => {
    res.sendFile(supabaseUmdPath, { maxAge: "1h" });
  });

  app.use("/character-calculator", (req, res, next) => {\n    res.removeHeader("X-Frame-Options");\n    res.setHeader("Content-Security-Policy", "frame-ancestors 'self' https://loreversegame.wordpress.com https://*.wordpress.com");\n    next();\n  }, express.static(path.resolve(__dirname, "../public/character-calculator")));\n\n  app.use("/nahida-calculator", (req, res, next) => {
    res.removeHeader("X-Frame-Options");
    res.setHeader("Content-Security-Policy", "frame-ancestors 'self' https://loreversegame.wordpress.com https://*.wordpress.com");
    next();
  }, express.static(path.resolve(__dirname, "../public/nahida-calculator")));

  app.use(express.static(path.resolve(__dirname, "../public")));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Request failed:", err instanceof Error ? err.message : "unknown error");
    res.status(500).json({ error: "Үйлчилгээний хүсэлтийг боловсруулахад алдаа гарлаа" });
  });

  return app;
}
