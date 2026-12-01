import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAiRouter } from "./ai.js";
import { createCommunityRouter } from "./routes/community.js";
import { createLibraryRouter } from "./routes/library.js";
import { createLinksRouter } from "./routes/links.js";
import { createMarketplaceRouter } from "./routes/marketplace.js";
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

  // Public Supabase client configuration (URL + Anon key only; never Service Role key)
  app.get("/api/config", (_req, res) => {
    const cfg = provider.getPublicConfig();
    res.json({
      ...cfg,
      steamStatsApiConfigured: steamClient.isConfigured(),
      aiConfigured: Boolean(process.env.OPENAI_API_KEY)
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "LOREVERSE GAME",
      authProvider: "supabase",
      supabaseProject: SUPABASE_PROJECT_REF,
      supabaseConfigured: provider.isConfigured(),
      adminClientConfigured: provider.isAdminConfigured(),
      steamStatsApiConfigured: steamClient.isConfigured(),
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

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const supabaseUmdPath = path.resolve(__dirname, "../node_modules/@supabase/supabase-js/dist/umd/supabase.js");
  app.get("/vendor/supabase.js", (_req, res) => {
    res.sendFile(supabaseUmdPath);
  });

  app.use(express.static(path.resolve(__dirname, "../public")));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Request failed:", err instanceof Error ? err.message : "unknown error");
    res.status(500).json({ error: "Үйлчилгээний хүсэлтийг боловсруулахад алдаа гарлаа" });
  });

  return app;
}
