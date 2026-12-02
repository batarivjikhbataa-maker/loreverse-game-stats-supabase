import express from "express";

const UPSTREAM = "https://genshin.jmp.blue";
const ALLOWED_TYPES = new Set(["characters", "weapons", "artifacts", "materials", "enemies"]);
const SLUG_PATTERN = /^[a-z0-9-]{1,100}$/;
const CACHE_TTL_MS = 10 * 60 * 1000;
const STALE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const UPSTREAM_TIMEOUT_MS = 20_000;
const UPSTREAM_RETRIES = 1;
const RETRY_DELAY_MS = 500;
type CacheEntry = { expiresAt: number; body: unknown };
const cache = new Map<string, CacheEntry>();

async function fetchJson(path: string): Promise<unknown> {
  const cached = cache.get(path);
  if (cached && cached.expiresAt > Date.now()) return cached.body;

  try {
    let response: Response | undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt <= UPSTREAM_RETRIES; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
      try {
        response = await fetch(new URL(path, UPSTREAM), {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal
        });
        if (response.status === 404) {
          const error = new Error("Genshin мэдээлэл олдсонгүй");
          (error as Error & { status?: number }).status = 404;
          throw error;
        }
        if (!response.ok) {
          const error = new Error("Гадаад мэдээллийн эх сурвалж түр боломжгүй");
          (error as Error & { status?: number }).status = response.status === 429 || response.status >= 500 ? 503 : 502;
          throw error;
        }
        break;
      } catch (error) {
        lastError = error;
        const status = Number((error as { status?: number }).status) || 0;
        if (status === 404 || attempt === UPSTREAM_RETRIES || (status > 0 && status < 500 && status !== 429)) {
          throw error;
        }
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
      } finally {
        clearTimeout(timeout);
      }
    }

    if (!response?.ok) {
      throw lastError instanceof Error ? lastError : new Error("Гадаад мэдээллийн эх сурвалж түр боломжгүй");
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      const error = new Error("Мэдээллийн эх сурвалж JSON буцаасангүй");
      (error as Error & { status?: number }).status = 502;
      throw error;
    }
    const body: unknown = await response.json();
    if (JSON.stringify(body).length > 1_500_000) {
      const error = new Error("Мэдээллийн хэмжээ зөвшөөрөгдсөн хязгаараас их байна");
      (error as Error & { status?: number }).status = 502;
      throw error;
    }
    cache.delete(path);
    cache.set(path, { body, expiresAt: Date.now() + CACHE_TTL_MS });
    while (cache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
    return body;
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 502;
    if (cached && status !== 404 && Date.now() - cached.expiresAt <= STALE_MAX_AGE_MS) {
      return cached.body;
    }
    throw error;
  }
}

export function createGenshinRouter() {
  const router = express.Router();

  router.get("/status", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      gameId: "genshin-impact",
      source: "genshindev/api",
      sourceType: "community",
      official: false,
      livePlayerData: false,
      cacheTtlSeconds: CACHE_TTL_MS / 1000,
      supportedCatalogs: [...ALLOWED_TYPES]
    });
  });

  router.get("/catalog/:type", async (req, res) => {
    const type = req.params.type;
    if (!ALLOWED_TYPES.has(type)) {
      return res.status(400).json({ error: "Дэмжигдээгүй каталогийн төрөл байна" });
    }
    try {
      const data = await fetchJson(`/${type}`);
      if (!Array.isArray(data) || data.length > 5000 || !data.every(item => typeof item === "string" && SLUG_PATTERN.test(item))) {
        return res.status(502).json({ error: "Эх сурвалжийн каталогийн бүтэц буруу байна" });
      }
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.json({
        gameId: "genshin-impact",
        type,
        source: { name: "genshindev/api", url: "https://github.com/genshindev/api", kind: "community", official: false },
        count: data.length,
        items: data
      });
    } catch (error) {
      const status = Number((error as { status?: number }).status) || 502;
      res.status(status).json({ error: error instanceof Error ? error.message : "Мэдээлэл татахад алдаа гарлаа" });
    }
  });

  router.get("/catalog/:type/:slug", async (req, res) => {
    const type = req.params.type;
    const slug = req.params.slug;
    if (!ALLOWED_TYPES.has(type)) return res.status(400).json({ error: "Дэмжигдээгүй каталогийн төрөл байна" });
    if (!SLUG_PATTERN.test(slug)) return res.status(400).json({ error: "Нэршлийн формат буруу байна" });
    try {
      const data = await fetchJson(`/${type}/${slug}?lang=en`);
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return res.status(502).json({ error: "Эх сурвалжийн дэлгэрэнгүй мэдээллийн бүтэц буруу байна" });
      }
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.json({
        gameId: "genshin-impact",
        type,
        slug,
        language: "en",
        source: { name: "genshindev/api", url: "https://github.com/genshindev/api", kind: "community", official: false },
        data
      });
    } catch (error) {
      const status = Number((error as { status?: number }).status) || 502;
      res.status(status).json({ error: error instanceof Error ? error.message : "Мэдээлэл татахад алдаа гарлаа" });
    }
  });

  return router;
}
