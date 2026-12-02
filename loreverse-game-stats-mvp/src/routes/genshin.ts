import express from "express";

const UPSTREAM = "https://genshin.jmp.blue";
const GITHUB_API = "https://api.github.com";
const GITHUB_RAW = "https://raw.githubusercontent.com";
const GITHUB_REPO = "genshindev/api";
const GITHUB_BRANCH = "mistress";

async function fetchGithubFallback(path: string): Promise<unknown> {
  const cleanPath = path.split("?")[0].replace(/^\//, "");
  const parts = cleanPath.split("/");
  if (parts.length === 1 && ALLOWED_TYPES.has(parts[0])) {
    const response = await fetch(`${GITHUB_API}/repos/${GITHUB_REPO}/contents/assets/data/${parts[0]}?ref=${GITHUB_BRANCH}`, {
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      signal: AbortSignal.timeout(12_000)
    });
    if (!response.ok) throw new Error(`GitHub fallback HTTP ${response.status}`);
    const entries: unknown = await response.json();
    if (!Array.isArray(entries)) throw new Error("GitHub fallback каталогийн бүтэц буруу байна");
    return entries
      .filter((entry): entry is { name: string; type: string } =>
        !!entry && typeof entry === "object" &&
        typeof (entry as { name?: unknown }).name === "string" &&
        (entry as { type?: unknown }).type === "dir")
      .map(entry => entry.name)
      .filter(name => SLUG_PATTERN.test(name))
      .sort();
  }

  if (parts.length === 2 && ALLOWED_TYPES.has(parts[0]) && SLUG_PATTERN.test(parts[1])) {
    const response = await fetch(`${GITHUB_RAW}/${GITHUB_REPO}/${GITHUB_BRANCH}/assets/data/${parts[0]}/${parts[1]}/en.json`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12_000)
    });
    if (!response.ok) {
      const error = new Error(response.status === 404 ? "Genshin мэдээлэл олдсонгүй" : `GitHub fallback HTTP ${response.status}`);
      (error as Error & { status?: number }).status = response.status === 404 ? 404 : 503;
      throw error;
    }
    return response.json();
  }
  throw new Error("GitHub fallback энэ хүсэлтийг дэмжихгүй байна");
}

async function fetchGenshinDbFallback(path: string): Promise<unknown> {
  const [rawPath, rawQuery = ""] = path.split("?");
  const parts = rawPath.split("/").filter(Boolean);
  if (parts.length < 1 || parts.length > 2 || !ALLOWED_TYPES.has(parts[0])) {
    throw new Error("genshin-db fallback энэ хүсэлтийг дэмжихгүй байна");
  }

  const baseUrl = `https://genshin-db-api.vercel.app/api/v5/${encodeURIComponent(parts[0])}`;
  const headers = { Accept: "application/json", "User-Agent": "LOREVERSE-Game-Stats/1.0" };
  const request = async (params: URLSearchParams): Promise<unknown> => {
    const response = await fetch(`${baseUrl}?${params.toString()}`, {
      headers,
      signal: AbortSignal.timeout(12_000)
    });
    if (!response.ok) {
      const error = new Error(`genshin-db fallback HTTP ${response.status}`);
      (error as Error & { status?: number }).status = response.status === 404 ? 404 : 503;
      throw error;
    }
    return response.json();
  };

  const params = new URLSearchParams(rawQuery);
  params.set("queryLanguages", "english");
  params.set("resultLanguage", "english");

  if (parts.length === 1) {
    params.set("query", "names");
    params.set("matchCategories", "true");
    const body = await request(params);
    if (!Array.isArray(body)) throw new Error("genshin-db каталогийн бүтэц буруу байна");
    return body;
  }

  // Resolve the URL slug against the provider's canonical display-name list.
  // This preserves punctuation such as apostrophes (e.g. Gladiator's Finale)
  // instead of searching the provider with a lossy URL slug.
  const namesParams = new URLSearchParams({
    query: "names",
    matchCategories: "true",
    queryLanguages: "english",
    resultLanguage: "english"
  });
  const names = await request(namesParams);
  if (!Array.isArray(names)) throw new Error("genshin-db нэрийн жагсаалтын бүтэц буруу байна");
  const slugify = (value: string) => value.trim().toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const canonicalName = names.find((name): name is string =>
    typeof name === "string" && slugify(name) === parts[1]
  );
  if (!canonicalName) {
    const error = new Error("Каталогт тохирох нэр олдсонгүй");
    (error as Error & { status?: number }).status = 404;
    throw error;
  }

  const detailParams = new URLSearchParams({
    query: canonicalName,
    dumpResult: "true",
    queryLanguages: "english",
    resultLanguage: "english"
  });
  const body = await request(detailParams);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("genshin-db дэлгэрэнгүй мэдээллийн бүтэц буруу байна");
  }
  const result = (body as { result?: unknown }).result;
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new Error("genshin-db хайлтаар дэлгэрэнгүй мэдээлэл олдсонгүй");
  }
  return result;
}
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
  } catch (primaryError) {
    try {
      const fallbackBody = await fetchGithubFallback(path);
      cache.delete(path);
      cache.set(path, { body: fallbackBody, expiresAt: Date.now() + CACHE_TTL_MS });
      while (cache.size > MAX_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey === undefined) break;
        cache.delete(oldestKey);
      }
      return fallbackBody;
    } catch (githubFallbackError) {
      try {
        const dbBody = await fetchGenshinDbFallback(path);
        cache.delete(path);
        cache.set(path, { body: dbBody, expiresAt: Date.now() + CACHE_TTL_MS });
        while (cache.size > MAX_CACHE_ENTRIES) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey === undefined) break;
          cache.delete(oldestKey);
        }
        return dbBody;
      } catch (dbFallbackError) {
        const status = Number((primaryError as { status?: number }).status) ||
          Number((githubFallbackError as { status?: number }).status) ||
          Number((dbFallbackError as { status?: number }).status) || 502;
        if (cached && status !== 404 && Date.now() - cached.expiresAt <= STALE_MAX_AGE_MS) {
          return cached.body;
        }
        throw dbFallbackError instanceof Error ? dbFallbackError : githubFallbackError instanceof Error ? githubFallbackError : primaryError;
      }
    }
  }
}

export function createGenshinRouter() {
  const router = express.Router();

  // Public Genshin showcase lookup. Fetch only the UID explicitly submitted by the visitor.
  const showcaseCache = new Map<string, { expiresAt: number; body: unknown }>();
  router.get("/showcase/:uid", async (req, res) => {
    const uid = String(req.params.uid || "");
    if (!/^\d{9,10}$/.test(uid)) return res.status(400).json({ error: "UID нь 9–10 оронтой тоо байх ёстой." });
    const cached = showcaseCache.get(uid);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("Cache-Control", "private, max-age=60");
      return res.json(cached.body);
    }
    try {
      const upstream = await fetch("https://enka.network/api/uid/" + encodeURIComponent(uid) + "/", {
        headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game-Stats/1.0 (Genshin showcase lookup)" },
        signal: AbortSignal.timeout(12_000)
      });
      if (!upstream.ok) {
        const status = upstream.status === 400 ? 400 : upstream.status === 404 ? 404 :
          upstream.status === 429 ? 429 : upstream.status === 424 ? 503 : 502;
        const message = upstream.status === 404
          ? "UID олдсонгүй эсвэл Character Showcase нээлттэй биш байна."
          : upstream.status === 429 ? "Enka.Network хүсэлтийн хязгаарт хүрсэн. Дараа дахин оролдоно уу."
          : upstream.status === 424 ? "Genshin Impact шинэчлэл/засварын улмаас өгөгдөл түр боломжгүй байна."
          : "Enka.Network-ээс мэдээлэл татаж чадсангүй.";
        return res.status(status).json({ error: message });
      }
      const body: unknown = await upstream.json();
      if (!body || typeof body !== "object" || Array.isArray(body)) return res.status(502).json({ error: "Showcase өгөгдлийн бүтэц буруу байна." });
      const ttl = Math.max(60, Math.min(Number((body as { ttl?: number }).ttl) || 300, 3600));
      showcaseCache.set(uid, { body, expiresAt: Date.now() + ttl * 1000 });
      while (showcaseCache.size > 100) showcaseCache.delete(showcaseCache.keys().next().value!);
      res.setHeader("Cache-Control", "private, max-age=60");
      return res.json(body);
    } catch {
      return res.status(502).json({ error: "Showcase үйлчилгээтэй холбогдож чадсангүй. Дараа дахин оролдоно уу." });
    }
  });

  // Resolve numeric Enka avatar IDs to the actual UI asset identifiers.
  let characterAssetsCache: { expiresAt: number; body: Record<string, { iconName?: string; sideIconName?: string }> } | null = null;
  router.get("/character-assets", async (req, res) => {
    const ids = String(req.query.ids || "").split(",").map(value => value.trim())
      .filter(value => /^\d{5,12}$/.test(value)).slice(0, 8);
    if (!ids.length) return res.status(400).json({ error: "Дүрийн ID шаардлагатай." });
    try {
      if (!characterAssetsCache || characterAssetsCache.expiresAt <= Date.now()) {
        const response = await fetch("https://raw.githubusercontent.com/sirilerklab/EnkaNetwork.py/master/enkanetwork/assets/data/characters.json", {
          headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) throw new Error("Enka дүрийн asset сан түр боломжгүй байна.");
        const body: unknown = await response.json();
        if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Дүрийн asset сангийн бүтэц буруу байна.");
        const map: Record<string, { iconName?: string; sideIconName?: string }> = {};
        for (const [id, value] of Object.entries(body as Record<string, unknown>)) {
          if (!value || typeof value !== "object") continue;
          const item = value as { iconName?: unknown; sideIconName?: unknown };
          const iconName = typeof item.iconName === "string" ? item.iconName : undefined;
          const sideIconName = typeof item.sideIconName === "string" ? item.sideIconName : undefined;
          if (iconName || sideIconName) map[id] = { iconName, sideIconName };
        }
        characterAssetsCache = { body: map, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
      }
      const assets: Record<string, { iconName: string; sideIconName: string }> = {};
      for (const id of ids) {
        // Manekin (10000117) uses the Miliastra mannequin asset family, not the standard character catalog key.
        if (id === "10000117") {
          assets[id] = {
            iconName: "UI_AvatarIcon_MannequinBoy",
            sideIconName: "UI_AvatarIcon_MannequinBoy"
          };
          continue;
        }
        const base = characterAssetsCache.body[id];
        const variants = Object.keys(characterAssetsCache.body).filter(key => key.startsWith(id + "-"));
        const variant = characterAssetsCache.body[id + "-501"] || characterAssetsCache.body[id + "-701"] ||
          variants.map(key => characterAssetsCache!.body[key]).find(value => value.iconName || value.sideIconName);
        const asset = base || variant;
        if (asset) assets[id] = {
          iconName: asset.iconName || asset.sideIconName || "",
          sideIconName: asset.sideIconName || asset.iconName || ""
        };
      }
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=21600");
      return res.json({ assets });
    } catch {
      return res.status(503).json({ error: "Дүрийн зургийн мэдээллийг түр татаж чадсангүй." });
    }
  });

  router.get("/status", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      gameId: "genshin-impact",
      source: "community-fallback-chain",
      sourceType: "community",
      sourceCandidates: ["genshindev/api", "genshin-db-api"],
      official: false,
      livePlayerData: false,
      cacheTtlSeconds: CACHE_TTL_MS / 1000,
      supportedCatalogs: [...ALLOWED_TYPES]
    });
  });

  // Same-origin image proxy: avoids mobile browser/CDN cross-origin and hotlink failures.
  router.get("/image/:type/:slug/:imageType", async (req, res) => {
    const { type, slug, imageType } = req.params;
    const allowedImageTypes = new Set(["card", "portrait", "portraitf", "portraitm", "icon", "icon-big", "icon-big-aether", "icon-big-lumine", "icon-side", "icon-side-aether", "icon-side-lumine", "gacha-card", "gacha-splash", "flower", "plume", "sands", "goblet", "circlet"]);
    if (!ALLOWED_TYPES.has(type) || !SLUG_PATTERN.test(slug) || !allowedImageTypes.has(imageType)) {
      return res.status(400).json({ error: "Зургийн хүсэлтийн формат буруу байна" });
    }

    // Discover the actual image variants available for each entity instead of guessing.
    const aliases: Record<string, string[]> = {
      "raiden-shogun": ["raiden"], "sangonomiya-kokomi": ["kokomi"],
      "kaedehara-kazuha": ["kazuha"], "kamisato-ayaka": ["ayaka"],
      "kamisato-ayato": ["ayato"], "kujou-sara": ["sara"],
      "aether": ["traveler-anemo"], "lumine": ["traveler-anemo"],
      "manekin": ["traveler-anemo"], "manekina": ["traveler-anemo"]
    };
    const entityIds = [...new Set([slug, ...(type === "characters" ? (aliases[slug] || []) : [])])];
    const preferred = [imageType, "portrait", "icon-big", "icon", "card", "gacha-card", "gacha-splash"];
    for (const entityId of entityIds) {
      let variants = preferred;
      try {
        const listResponse = await fetch(UPSTREAM + "/" + type + "/" + entityId + "/list", {
          headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000)
        });
        if (listResponse.ok) {
          const list: unknown = await listResponse.json();
          if (Array.isArray(list) && list.every(item => typeof item === "string")) {
            variants = [...new Set([...preferred.filter(item => list.includes(item)), ...list])];
          }
        }
      } catch { /* Use fallback variants if the list endpoint is unavailable. */ }
      for (const variant of variants) {
        const sources: Array<[string, boolean]> = [
          [GITHUB_RAW + "/" + GITHUB_REPO + "/" + GITHUB_BRANCH + "/assets/images/" + type + "/" + entityId + "/" + variant, true],
          [UPSTREAM + "/" + type + "/" + entityId + "/" + variant, false]
        ];
        for (const [source, isGithub] of sources) {
          try {
            const upstream = await fetch(source, {
              headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
              signal: AbortSignal.timeout(10000)
            });
            if (!upstream.ok) continue;
            const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();
            if (!(upstreamType.startsWith("image/") || (isGithub && upstreamType.includes("application/octet-stream")))) continue;
            const bytes = await upstream.arrayBuffer();
            if (bytes.byteLength < 8 || bytes.byteLength > 8000000) continue;
            const view = new Uint8Array(bytes.slice(0, 12));
            const png = view.length >= 8 && view[0] === 137 && view[1] === 80 && view[2] === 78 && view[3] === 71 && view[4] === 13 && view[5] === 10 && view[6] === 26 && view[7] === 10;
            const jpeg = view.length >= 3 && view[0] === 255 && view[1] === 216 && view[2] === 255;
            const webp = view.length >= 12 && String.fromCharCode(...view.slice(0, 4)) === "RIFF" && String.fromCharCode(...view.slice(8, 12)) === "WEBP";
            const gif = view.length >= 6 && ["GIF87a", "GIF89a"].includes(String.fromCharCode(...view.slice(0, 6)));
            const detected = png ? "image/png" : jpeg ? "image/jpeg" : webp ? "image/webp" : gif ? "image/gif" : "";
            const contentType = upstreamType.startsWith("image/") ? upstreamType : detected;
            if (!contentType) continue;
            res.setHeader("Content-Type", contentType);
            res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=2592000");
            res.setHeader("X-Content-Type-Options", "nosniff");
            return res.status(200).send(Buffer.from(bytes));
          } catch { /* Try the next discovered variant and source. */ }
        }
      }
    }
    // Secondary image provider: genshin.dev does not always have artwork for
    // the newest/less common characters. Resolve its canonical image URLs from
    // the maintained community API before showing an empty card.
    if (type === "weapons") {
      try {
        const detailsResponse = await fetch("https://genshin-api.deve.sh/weapons/" + encodeURIComponent(slug), {
          headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game-Stats/1.0" },
          signal: AbortSignal.timeout(8000)
        });
        if (detailsResponse.ok) {
          const details: unknown = await detailsResponse.json();
          const imageData = details && typeof details === "object"
            ? (details as { img?: unknown }).img : null;
          if (imageData && typeof imageData === "object") {
            const imageRecord = imageData as Record<string, unknown>;
            for (const key of ["icon", "icon-awaken", "wish", "full"]) {
              const imageUrl = imageRecord[key];
              if (typeof imageUrl !== "string" || !/^https:\/\//i.test(imageUrl)) continue;
              try {
                const upstream = await fetch(imageUrl, {
                  headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
                  signal: AbortSignal.timeout(8000)
                });
                if (!upstream.ok) continue;
                const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();
                if (!upstreamType.startsWith("image/")) continue;
                const bytes = await upstream.arrayBuffer();
                if (bytes.byteLength < 8 || bytes.byteLength > 8000000) continue;
                res.setHeader("Content-Type", upstreamType);
                res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=2592000");
                res.setHeader("X-Content-Type-Options", "nosniff");
                return res.status(200).send(Buffer.from(bytes));
              } catch { /* Try the next weapon artwork variant. */ }
            }
          }
        }
      } catch { /* Keep the normal 404 response if the secondary provider is unavailable. */ }
    }
    if (type === "characters") {
      try {
        const detailsResponse = await fetch("https://genshin-api.deve.sh/characters/" + encodeURIComponent(slug), {
          headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game-Stats/1.0" },
          signal: AbortSignal.timeout(8000)
        });
        if (detailsResponse.ok) {
          const details: unknown = await detailsResponse.json();
          const imageData = details && typeof details === "object"
            ? (details as { img?: unknown }).img : null;
          if (imageData && typeof imageData === "object") {
            const imageRecord = imageData as Record<string, unknown>;
            const imageKeys = ["portrait", "icon-big", "card", "icon", "banner"];
            for (const key of imageKeys) {
              const imageUrl = imageRecord[key];
              if (typeof imageUrl !== "string" || !/^https:\/\//i.test(imageUrl)) continue;
              try {
                const upstream = await fetch(imageUrl, {
                  headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
                  signal: AbortSignal.timeout(8000)
                });
                if (!upstream.ok) continue;
                const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();
                if (!upstreamType.startsWith("image/")) continue;
                const bytes = await upstream.arrayBuffer();
                if (bytes.byteLength < 8 || bytes.byteLength > 8000000) continue;
                res.setHeader("Content-Type", upstreamType);
                res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=2592000");
                res.setHeader("X-Content-Type-Options", "nosniff");
                return res.status(200).send(Buffer.from(bytes));
              } catch { /* Try the next image variant. */ }
            }
          }
        }
      } catch { /* Preserve the normal not-found response if the fallback is down. */ }
    }
    // Secondary provider fallback for weapon artwork missing from the genshin.dev image tree.
    if (type === "weapons") {
      try {
        const detailsResponse = await fetch("https://genshin-api.deve.sh/weapons/" + encodeURIComponent(slug), {
          headers: { Accept: "application/json", "User-Agent": "LOREVERSE-Game-Stats/1.0" },
          signal: AbortSignal.timeout(8000)
        });
        if (detailsResponse.ok) {
          const details: unknown = await detailsResponse.json();
          const imageData = details && typeof details === "object" ? (details as { img?: unknown }).img : null;
          if (imageData && typeof imageData === "object") {
            const imageRecord = imageData as Record<string, unknown>;
            const imageKeys = ["icon", "icon-awaken", "full", "wish"];
            for (const key of imageKeys) {
              const imageUrl = imageRecord[key];
              if (typeof imageUrl !== "string" || !/^https:\/\//i.test(imageUrl)) continue;
              try {
                const upstream = await fetch(imageUrl, {
                  headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
                  signal: AbortSignal.timeout(8000)
                });
                if (!upstream.ok) continue;
                const upstreamType = (upstream.headers.get("content-type") || "").toLowerCase();
                if (!upstreamType.startsWith("image/")) continue;
                const bytes = await upstream.arrayBuffer();
                if (bytes.byteLength < 8 || bytes.byteLength > 8000000) continue;
                res.setHeader("Content-Type", upstreamType);
                res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=2592000");
                res.setHeader("X-Content-Type-Options", "nosniff");
                return res.status(200).send(Buffer.from(bytes));
              } catch { /* Try the next image variant. */ }
            }
          }
        }
      } catch { /* Preserve the normal not-found response if the fallback is down. */ }
    }
    return res.status(404).json({ error: "Энэ дүрийн эх сурвалжид тохирох зураг олдсонгүй" });
  });

  router.get("/catalog/:type", async (req, res) => {
    const type = req.params.type;
    if (!ALLOWED_TYPES.has(type)) {
      return res.status(400).json({ error: "Дэмжигдээгүй каталогийн төрөл байна" });
    }
    try {
      const data = await fetchJson(`/${type}`);
      if (!Array.isArray(data) || data.length > 5000 || !data.every(item => typeof item === "string" && item.trim().length > 0)) {
        return res.status(502).json({ error: "Эх сурвалжийн каталогийн бүтэц буруу байна" });
      }
      // genshin-db returns display names (for example, "Arataki Itto"),
      // while LOREVERSE catalog routes use URL-safe slugs.
      const items = [...new Set(data.map(item =>
        item.trim().toLowerCase()
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
      ).filter(item => SLUG_PATTERN.test(item)))].sort();
      if (items.length === 0) {
        return res.status(502).json({ error: "Эх сурвалжаас ашиглах боломжтой каталогийн нэр олдсонгүй" });
      }
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.json({
        gameId: "genshin-impact",
        type,
        source: { name: "genshindev/api + genshin-db fallback", urls: ["https://github.com/genshindev/api", "https://github.com/theBowja/genshin-db-api"], kind: "community", official: false },
        count: items.length,
        items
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
        source: { name: "community fallback chain", urls: ["https://github.com/genshindev/api", "https://github.com/theBowja/genshin-db-api"], kind: "community", official: false },
        data
      });
    } catch (error) {
      const status = Number((error as { status?: number }).status) || 502;
      res.status(status).json({ error: error instanceof Error ? error.message : "Мэдээлэл татахад алдаа гарлаа" });
    }
  });

  return router;
}
