import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { randomUUID } from "node:crypto";
import { createApp } from "../dist/app.js";
import {
  buildSteamOpenIdLinkUrl,
  createSteamLinkState,
  isSteamLinkStateSecretConfigured,
  validateOpenIdCallbackParams,
  verifySteamLinkStateSignature
} from "../dist/steam.js";
import { createEnvSupabaseProvider, diagnoseSupabaseEnv, isSecretSupabaseKey } from "../dist/supabase.js";
import { GAME_ASSETS_BUCKET, isOwnedGameAssetUrl } from "../dist/validation.js";
import "../public/auth-helper.js";
import "../public/storage-helper.js";
import "../public/ui-helper.js";

// In-memory Supabase RLS simulator verifying auth.uid() enforcement, persistent nonces, CRUD, and admin moderation
function createTestSupabaseProvider() {
  const tables = {
    game_profiles: [],
    game_library: [],
    game_external_links: [],
    game_steam_link_nonces: [],
    game_stats: [],
    game_marketplace_listings: [],
    game_marketplace_reports: []
  };

  const users = new Map([
    ["token-user-a", { id: "11111111-1111-4111-8111-111111111111", email: "usera@loreverse.mn" }],
    ["token-user-b", { id: "22222222-2222-4222-8222-222222222222", email: "userb@loreverse.mn" }]
  ]);

  function makeClient(role, uid) {
    return {
      from(tableName) {
        const filters = [];
        const ors = [];
        let op = "select";
        let payload = null;
        let singleMode = null;

        const builder = {
          select() {
            return builder;
          },
          insert(row) {
            op = "insert";
            payload = row;
            return builder;
          },
          update(patch) {
            op = "update";
            payload = patch;
            return builder;
          },
          delete() {
            op = "delete";
            return builder;
          },
          eq(col, val) {
            filters.push(r => r[col] === val);
            return builder;
          },
          is(col, val) {
            filters.push(r => (r[col] ?? null) === val);
            return builder;
          },
          gt(col, val) {
            filters.push(r => String(r[col]) > String(val));
            return builder;
          },
          lt(col, val) {
            filters.push(r => String(r[col]) < String(val));
            return builder;
          },
          gte(col, val) {
            filters.push(r => Number(r[col]) >= Number(val));
            return builder;
          },
          lte(col, val) {
            filters.push(r => Number(r[col]) <= Number(val));
            return builder;
          },
          in(col, vals) {
            filters.push(r => vals.includes(r[col]));
            return builder;
          },
          or(expr) {
            ors.push(expr);
            return builder;
          },
          order() {
            return builder;
          },
          limit() {
            return builder;
          },
          range() {
            return builder;
          },
          single() {
            singleMode = "single";
            return builder;
          },
          maybeSingle() {
            singleMode = "maybe";
            return builder;
          },
          then(resolve) {
            const rows = tables[tableName];
            const now = new Date().toISOString();

            const canRead = row => {
              if (role === "service_role") return true;
              if (tableName === "game_steam_link_nonces") return false;
              if (tableName === "game_profiles") return row.is_public === true || row.user_id === uid;
              if (
                tableName === "game_library" ||
                tableName === "game_stats" ||
                tableName === "game_external_links"
              ) {
                return row.user_id === uid;
              }
              if (tableName === "game_marketplace_listings") {
                return row.status === "active" || row.seller_user_id === uid;
              }
              if (tableName === "game_marketplace_reports") return row.reporter_user_id === uid;
              return false;
            };

            const canMutate = row => {
              if (role === "service_role") return true;
              if (!uid) return false;
              if (tableName === "game_steam_link_nonces") return false;
              if (tableName === "game_marketplace_listings") return row.seller_user_id === uid;
              return row.user_id === uid;
            };

            if (op === "insert") {
              if (role !== "service_role") {
                if (tableName === "game_external_links" || tableName === "game_steam_link_nonces") {
                  return resolve({ data: null, error: { message: `RLS violation on ${tableName}` } });
                }
                if (tableName === "game_stats" && (payload.verified !== false || payload.source_type !== "manual")) {
                  return resolve({ data: null, error: { message: "RLS violation on game_stats" } });
                }
                if (tableName === "game_marketplace_listings") {
                  if (payload.status !== "pending") {
                    return resolve({ data: null, error: { message: "Only administrators can set non-pending listing status" } });
                  }
                  if (
                    (payload.reviewed_by !== undefined && payload.reviewed_by !== null) ||
                    (payload.reviewed_at !== undefined && payload.reviewed_at !== null) ||
                    (payload.rejection_reason !== undefined && String(payload.rejection_reason) !== "")
                  ) {
                    return resolve({ data: null, error: { message: "Only administrators can modify moderation fields" } });
                  }
                }
              }
              if (tableName === "game_external_links") {
                const dup = rows.find(
                  r => r.provider === payload.provider && r.external_id === payload.external_id
                );
                if (dup) {
                  return resolve({ data: null, error: { message: "Duplicate external link" } });
                }
              }
              const defaults =
                tableName === "game_marketplace_listings"
                  ? { reviewed_by: null, reviewed_at: null, rejection_reason: "" }
                  : {};
              const row = { id: randomUUID(), created_at: now, updated_at: now, ...defaults, ...payload };
              rows.push(row);
              return resolve({ data: singleMode ? row : [row], error: null });
            }

            if (op === "update") {
              const matched = rows.filter(r => canMutate(r) && filters.every(fn => fn(r)));
              if (!matched.length) {
                return resolve({ data: singleMode ? null : [], error: null });
              }
              for (const row of matched) {
                if (role !== "service_role" && tableName === "game_marketplace_listings") {
                  if ("seller_user_id" in payload && payload.seller_user_id !== row.seller_user_id) {
                    return resolve({ data: null, error: { message: "seller_user_id cannot be changed" } });
                  }
                  if (
                    ("reviewed_by" in payload && payload.reviewed_by !== row.reviewed_by) ||
                    ("reviewed_at" in payload && payload.reviewed_at !== row.reviewed_at) ||
                    ("rejection_reason" in payload && payload.rejection_reason !== row.rejection_reason)
                  ) {
                    return resolve({ data: null, error: { message: "Only administrators can modify moderation fields" } });
                  }
                  if (payload.status === "active" && row.status !== "active") {
                    return resolve({ data: null, error: { message: "Only administrators can approve listings" } });
                  }
                  if (payload.status === "rejected" && row.status !== "rejected") {
                    return resolve({ data: null, error: { message: "Only administrators can reject listings" } });
                  }
                  if (payload.status === "sold" && row.status !== "active") {
                    return resolve({ data: null, error: { message: "Only active listings can be marked sold" } });
                  }
                }
                const contentChanged =
                  tableName === "game_marketplace_listings" &&
                  ["title", "description", "price_mnt", "game_id", "account_level", "server_region", "contact_note", "images"].some(
                    col => col in payload && JSON.stringify(payload[col]) !== JSON.stringify(row[col])
                  );
                Object.assign(row, payload, { updated_at: now });
                if (
                  role !== "service_role" &&
                  tableName === "game_marketplace_listings" &&
                  contentChanged &&
                  row.status !== "removed" &&
                  row.status !== "sold"
                ) {
                  row.status = "pending";
                  row.reviewed_at = null;
                  row.reviewed_by = null;
                  row.rejection_reason = "";
                }
              }
              return resolve({ data: singleMode ? matched[0] : matched, error: null });
            }

            if (op === "delete") {
              const kept = [];
              const deleted = [];
              for (const row of rows) {
                if (canMutate(row) && filters.every(fn => fn(row))) {
                  deleted.push(row);
                } else {
                  kept.push(row);
                }
              }
              tables[tableName] = kept;
              return resolve({ data: singleMode ? deleted[0] ?? null : deleted, error: null });
            }

            let out = rows.filter(r => canRead(r) && filters.every(fn => fn(r)));
            if (ors.length) {
              const expr = ors[0];
              const m = expr.match(/ilike\.%([^%]+)%/i);
              if (m) {
                const needle = m[1].toLowerCase();
                out = out.filter(r =>
                  Object.values(r).some(v => typeof v === "string" && v.toLowerCase().includes(needle))
                );
              }
            }
            if (singleMode === "single" || singleMode === "maybe") {
              return resolve({ data: out[0] ?? null, error: null });
            }
            return resolve({ data: out, count: out.length, error: null });
          }
        };
        return builder;
      },
      storage: {
        from(bucketId) {
          const checkStorageWrite = (objPath, file) => {
            if (bucketId !== "game-assets") return { message: "Bucket not found", statusCode: "404" };
            if (role !== "authenticated" || !uid) return { message: "new row violates row-level security policy", statusCode: "403" };
            const firstFolder = String(objPath || "").split("/")[0];
            if (!objPath.includes("/") || firstFolder !== uid) {
              return { message: "new row violates row-level security policy", statusCode: "403" };
            }
            if (file) {
              const allowed = ["image/jpeg", "image/png", "image/webp"];
              if (!allowed.includes(String(file.type || "").toLowerCase())) {
                return { message: "mime type not supported", statusCode: "415" };
              }
              if (Number(file.size || 0) > 5242880) {
                return { message: "The object exceeded the maximum allowed size", statusCode: "413" };
              }
            }
            return null;
          };
          return {
            async upload(objPath, file) {
              const err = checkStorageWrite(objPath, file);
              return err ? { data: null, error: err } : { data: { path: objPath }, error: null };
            },
            async update(objPath, file) {
              const err = checkStorageWrite(objPath, file);
              return err ? { data: null, error: err } : { data: { path: objPath }, error: null };
            },
            async remove(paths) {
              for (const p of paths) {
                const err = checkStorageWrite(p, null);
                if (err) return { data: null, error: err };
              }
              return { data: paths, error: null };
            },
            getPublicUrl(objPath) {
              return {
                data: {
                  publicUrl: `https://nfacspfctvunwbxtvvyi.supabase.co/storage/v1/object/public/${bucketId}/${objPath}`
                }
              };
            }
          };
        }
      }
    };
  }

  return {
    isConfigured: () => true,
    isAdminConfigured: () => true,
    getPublicConfig: () => ({
      projectRef: "nfacspfctvunwbxtvvyi",
      supabaseUrl: "https://nfacspfctvunwbxtvvyi.supabase.co",
      supabaseAnonKey: "test-anon-key",
      supabaseConfigured: true
    }),
    async verifyAccessToken(token) {
      return users.get(token) ?? null;
    },
    createAnonClient: () => makeClient("anon", null),
    createUserClient: token => makeClient("authenticated", users.get(token)?.id ?? null),
    createAdminClient: () => makeClient("service_role", null)
  };
}

async function startTestServer({
  steamConfigured = true,
  linkSecret = "steam-link-state-secret-test-32-chars-min!",
  marketplaceAdminUserId = "22222222-2222-4222-8222-222222222222"
} = {}) {
  delete process.env.MARKETPLACE_ADMIN_TOKEN;
  if (marketplaceAdminUserId) process.env.MARKETPLACE_ADMIN_USER_ID = marketplaceAdminUserId;
  else delete process.env.MARKETPLACE_ADMIN_USER_ID;
  if (linkSecret) process.env.STEAM_LINK_STATE_SECRET = linkSecret;
  else delete process.env.STEAM_LINK_STATE_SECRET;

  const steamClient = {
    isConfigured: () => steamConfigured,
    isLinkSecretConfigured: () => isSteamLinkStateSecretConfigured(),
    async get(method) {
      if (method === "ISteamUser/GetPlayerSummaries") {
        return { response: { players: [{ personaname: "VerifiedSteamPlayer" }] } };
      }
      return {
        response: {
          games: [{ appid: 730, name: "Counter-Strike 2", playtime_forever: 600, playtime_2weeks: 120 }]
        }
      };
    },
    createLinkRedirectUrl: (userId, origin) => {
      const { stateToken, nonce, expiresAt } = createSteamLinkState(userId, origin);
      return {
        redirectUrl: buildSteamOpenIdLinkUrl(origin, stateToken),
        nonce,
        expiresAt
      };
    },
    async verifyLinkCallback(query, expectedOrigin, consumeNonce) {
      const { state, steamId } = validateOpenIdCallbackParams(query, expectedOrigin);
      const ok = await consumeNonce({ nonce: state.nonce, userId: state.userId, origin: expectedOrigin });
      if (!ok) throw new Error("Nonce replay or expired");
      return { userId: state.userId, steamId };
    }
  };
  const app = createApp({ supabaseProvider: createTestSupabaseProvider(), steamClient });
  const server = await new Promise(resolve => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address();
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

function buildValidOpenIdQuery(origin, stateToken, steamId) {
  return new URLSearchParams({
    state: stateToken,
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "id_res",
    "openid.op_endpoint": "https://steamcommunity.com/openid/login",
    "openid.claimed_id": `https://steamcommunity.com/openid/id/${steamId}`,
    "openid.identity": `https://steamcommunity.com/openid/id/${steamId}`,
    "openid.return_to": `${origin}/api/links/steam/callback?state=${encodeURIComponent(stateToken)}`
  }).toString();
}

test("SQL migration is additive, protects game_external_links & nonces, and leaves marketplace_listings untouched", () => {
  const sql = fs.readFileSync(
    path.resolve("supabase/migrations/20261201000000_loreverse_game_platform.sql"),
    "utf8"
  );
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_profiles/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_library/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_external_links/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_steam_link_nonces/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_stats/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_marketplace_listings/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_marketplace_reports/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /'game-assets'/);
  assert.match(sql, /5242880/);
  assert.match(sql, /ARRAY\['image\/jpeg', 'image\/png', 'image\/webp'\]/);
  assert.match(sql, /ON CONFLICT \(id\) DO UPDATE SET/);
  assert.match(sql, /file_size_limit = EXCLUDED\.file_size_limit/);
  assert.match(sql, /allowed_mime_types = EXCLUDED\.allowed_mime_types/);
  assert.match(sql, /CREATE POLICY "game_assets_public_read"/);
  assert.match(sql, /TO authenticated/);
  assert.match(sql, /\(storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/);
  assert.match(sql, /BEFORE INSERT OR UPDATE ON public\.game_marketplace_listings/);
  assert.match(sql, /NEW\.reviewed_by IS DISTINCT FROM OLD\.reviewed_by/);
  assert.match(sql, /NEW\.reviewed_at IS DISTINCT FROM OLD\.reviewed_at/);
  assert.match(sql, /NEW\.rejection_reason IS DISTINCT FROM OLD\.rejection_reason/);
  assert.match(sql, /NEW\.status = 'rejected' AND OLD\.status IS DISTINCT FROM 'rejected'/);
  assert.match(sql, /NEW\.contact_note IS DISTINCT FROM OLD\.contact_note/);
  assert.equal(/\bmarketplace_listings\b/i.test(sql.replace(/game_marketplace_listings/g, "").replace(/--.*$/gm, "")), false);
});

test("render.yaml targets existing loreverse-game-stats-api-mf0x service with correct rootDir and commands", () => {
  const yaml = fs.readFileSync(path.resolve("../render.yaml"), "utf8");
  assert.match(yaml, /name:\s*loreverse-game-stats-api-mf0x/);
  assert.match(yaml, /rootDir:\s*loreverse-game-stats-mvp/);
  assert.match(yaml, /buildCommand:\s*npm install --include=dev && npm run build/);
  assert.match(yaml, /startCommand:\s*npm start/);
  assert.match(yaml, /STEAM_LINK_STATE_SECRET/);
});

test("Blocks Steam linking when STEAM_LINK_STATE_SECRET is unset (no random runtime fallback)", async () => {
  const srv = await startTestServer({ steamConfigured: true, linkSecret: "" });
  try {
    assert.throws(() => createSteamLinkState("u1", "http://127.0.0.1:3000"), /STEAM_LINK_STATE_SECRET/);
    const startRes = await fetch(`${srv.baseUrl}/api/links/steam/start`, {
      method: "POST",
      headers: { Authorization: "Bearer token-user-a" }
    });
    assert.equal(startRes.status, 503);
    const cfg = await (await fetch(`${srv.baseUrl}/api/config`)).json();
    assert.equal(cfg.steamLinkConfigured, false);
  } finally {
    await srv.close();
  }
});

test("Steam OpenID callback validation blocks tampered origin, return_to, state, and claimed_id", () => {
  process.env.STEAM_LINK_STATE_SECRET = "steam-link-state-secret-test-32-chars-min!";
  const origin = "http://127.0.0.1:3000";
  const { stateToken } = createSteamLinkState("11111111-1111-4111-8111-111111111111", origin);
  assert.equal(verifySteamLinkStateSignature(stateToken).origin, origin);
  assert.throws(() => verifySteamLinkStateSignature(stateToken + "x"), /гарын үсэг хүчингүй/);

  const baseQuery = Object.fromEntries(new URLSearchParams(buildValidOpenIdQuery(origin, stateToken, "76561198000000000")));
  assert.equal(validateOpenIdCallbackParams(baseQuery, origin).steamId, "76561198000000000");
  assert.throws(() => validateOpenIdCallbackParams(baseQuery, "https://evil.example"), /Origin тохирохгүй/);
  assert.throws(
    () =>
      validateOpenIdCallbackParams(
        { ...baseQuery, "openid.return_to": `${origin}/evil?state=${encodeURIComponent(stateToken)}` },
        origin
      ),
    /return_to/
  );
  assert.throws(
    () =>
      validateOpenIdCallbackParams(
        { ...baseQuery, "openid.claimed_id": "https://steamcommunity.com/openid/id/76561198000000001" },
        origin
      ),
    /claimed_id/
  );
});

test("Persistent Supabase nonce blocks replay and arbitrary Steam ID spoofing on /api/stats/sync/steam", async () => {
  const srv = await startTestServer({ steamConfigured: true });
  const authA = { "Content-Type": "application/json", Authorization: "Bearer token-user-a" };
  const authB = { "Content-Type": "application/json", Authorization: "Bearer token-user-b" };

  try {
    // 1. Unlinked user CANNOT sync Steam stats
    const spoofAttempt = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2", steamId: "76561198000000000" })
    });
    assert.equal(spoofAttempt.status, 403);

    // 2. Start linking -> stores nonce in Supabase game_steam_link_nonces
    const startRes = await fetch(`${srv.baseUrl}/api/links/steam/start`, { method: "POST", headers: authA });
    assert.equal(startRes.status, 200);
    const { redirectUrl } = await startRes.json();
    const state = new URL(new URL(redirectUrl).searchParams.get("openid.return_to")).searchParams.get("state");

    // 3. Complete valid OpenID callback
    const validQs = buildValidOpenIdQuery(srv.baseUrl, state, "76561198000000000");
    const cbRes = await fetch(`${srv.baseUrl}/api/links/steam/callback?${validQs}`, { redirect: "manual" });
    assert.equal(cbRes.status, 302);
    assert.match(cbRes.headers.get("location") || "", /steam_linked=1/);

    // 4. Replaying the EXACT same callback state/nonce MUST fail
    const replayRes = await fetch(`${srv.baseUrl}/api/links/steam/callback?${validQs}`, { redirect: "manual" });
    assert.match(replayRes.headers.get("location") || "", /verification_failed/);

    // 5. User B cannot claim the same Steam ID
    const startB = await fetch(`${srv.baseUrl}/api/links/steam/start`, { method: "POST", headers: authB });
    const stateB = new URL(new URL((await startB.json()).redirectUrl).searchParams.get("openid.return_to")).searchParams.get("state");
    const qsB = buildValidOpenIdQuery(srv.baseUrl, stateB, "76561198000000000");
    const cbDup = await fetch(`${srv.baseUrl}/api/links/steam/callback?${qsB}`, { redirect: "manual" });
    assert.match(cbDup.headers.get("location") || "", /steam_already_linked/);

    // 6. User A cannot sync a DIFFERENT Steam ID than the verified linked one
    const mismatch = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2", steamId: "76561198999999999" })
    });
    assert.equal(mismatch.status, 403);

    // 7. User A syncs verified linked Steam ID cleanly
    const verifiedSync = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2" })
    });
    assert.equal(verifiedSync.status, 201);
    const { stat } = await verifiedSync.json();
    assert.equal(stat.verified, true);
    assert.equal(stat.hoursPlayed, 10);
  } finally {
    await srv.close();
  }
});

test("Public config never leaks secrets, supports SUPABASE_PUBLISHABLE_KEY, and diagnoses missing/invalid env vars", async () => {
  const srv = await startTestServer();
  try {
    const cfgRes = await fetch(`${srv.baseUrl}/api/config`);
    assert.match(cfgRes.headers.get("cache-control") || "", /no-store/);
    const cfg = await cfgRes.json();
    assert.equal("serviceRoleKey" in cfg, false);
    assert.equal("adminToken" in cfg, false);
    assert.equal("adminUserId" in cfg, false);
    assert.equal("marketplaceAdminUserId" in cfg, false);
    assert.equal("steamLinkStateSecret" in cfg, false);
    assert.equal(cfg.steamLinkConfigured, true);
    assert.equal(JSON.stringify(cfg).includes("22222222-2222-4222-8222-222222222222"), false);

    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.match(healthRes.headers.get("cache-control") || "", /no-store/);
    const health = await healthRes.json();
    assert.equal("supabaseAnonKey" in health, false);
    assert.equal("marketplaceAdminUserId" in health, false);
    assert.equal(health.marketplaceAdminConfigured, true);
    assert.equal(JSON.stringify(health).includes("22222222-2222-4222-8222-222222222222"), false);

    // Invalid or unset MARKETPLACE_ADMIN_USER_ID sets marketplaceAdminConfigured to false without leaking value
    process.env.MARKETPLACE_ADMIN_USER_ID = "not-a-valid-uuid";
    const healthBadAdmin = await (await fetch(`${srv.baseUrl}/api/health`)).json();
    assert.equal(healthBadAdmin.marketplaceAdminConfigured, false);
    assert.ok(healthBadAdmin.serverMissingVars.includes("MARKETPLACE_ADMIN_USER_ID"));
    assert.equal(JSON.stringify(healthBadAdmin).includes("not-a-valid-uuid"), false);
    process.env.MARKETPLACE_ADMIN_USER_ID = "22222222-2222-4222-8222-222222222222";

    assert.equal(isSecretSupabaseKey("sb_secret_example"), true);

    // 1. Secret key in SUPABASE_ANON_KEY is blocked and flagged in invalidEnvVars without leaking value
    const secretDiag = diagnoseSupabaseEnv({
      SUPABASE_URL: "https://nfacspfctvunwbxtvvyi.supabase.co",
      SUPABASE_ANON_KEY: "sb_secret_should_never_leak"
    });
    assert.equal(secretDiag.configured, false);
    assert.deepEqual(secretDiag.invalidEnvVars, ["SUPABASE_ANON_KEY"]);
    assert.equal((secretDiag.configIssue || "").includes("sb_secret_should_never_leak"), false);

    // 2. Missing key reports exact missing var name
    const missingDiag = diagnoseSupabaseEnv({});
    assert.equal(missingDiag.configured, false);
    assert.deepEqual(missingDiag.missingEnvVars, ["SUPABASE_ANON_KEY"]);

    // 3. SUPABASE_PUBLISHABLE_KEY fallback works when SUPABASE_ANON_KEY is empty
    const pubDiag = diagnoseSupabaseEnv({
      SUPABASE_URL: "https://nfacspfctvunwbxtvvyi.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key_value"
    });
    assert.equal(pubDiag.configured, true);
    assert.equal(pubDiag.publicKeySource, "SUPABASE_PUBLISHABLE_KEY");

    // 4. Invalid SUPABASE_URL is flagged
    const badUrlDiag = diagnoseSupabaseEnv({
      SUPABASE_URL: "not-a-valid-url",
      SUPABASE_ANON_KEY: "sb_publishable_test_key_value"
    });
    assert.equal(badUrlDiag.configured, false);
    assert.deepEqual(badUrlDiag.invalidEnvVars, ["SUPABASE_URL"]);

    // 5. Runtime provider blocks secret key dynamically
    const prev = process.env.SUPABASE_ANON_KEY;
    const prevPub = process.env.SUPABASE_PUBLISHABLE_KEY;
    process.env.SUPABASE_ANON_KEY = "sb_secret_should_never_leak";
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
    try {
      const prov = createEnvSupabaseProvider();
      assert.equal(prov.isConfigured(), false);
      assert.equal(prov.getPublicConfig().supabaseAnonKey, "");
      assert.deepEqual(prov.getPublicConfig().invalidEnvVars, ["SUPABASE_ANON_KEY"]);
    } finally {
      if (prev === undefined) delete process.env.SUPABASE_ANON_KEY;
      else process.env.SUPABASE_ANON_KEY = prev;
      if (prevPub !== undefined) process.env.SUPABASE_PUBLISHABLE_KEY = prevPub;
    }
  } finally {
    await srv.close();
  }
});

test("CRUD, ownership isolation (RLS), manual stats, and marketplace edit resets to pending", async () => {
  const srv = await startTestServer();
  const authA = { "Content-Type": "application/json", Authorization: "Bearer token-user-a" };
  const authB = { "Content-Type": "application/json", Authorization: "Bearer token-user-b" };

  try {
    const p1 = await fetch(`${srv.baseUrl}/api/profiles`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        displayName: "BataaCS",
        gameId: "cs2",
        gameName: "Counter-Strike 2",
        playerIdentifier: "76561198000000000",
        levelRank: "Global Elite",
        isPublic: true
      })
    });
    assert.equal(p1.status, 201);
    const { profile: profile1 } = await p1.json();

    const delByB = await fetch(`${srv.baseUrl}/api/profiles/${profile1.id}`, {
      method: "DELETE",
      headers: authB
    });
    assert.equal(delByB.status, 404);

    const manRes = await fetch(`${srv.baseUrl}/api/stats/manual`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        gameId: "valorant",
        gameTitle: "VALORANT",
        hoursPlayed: 55.5,
        matchesPlayed: 80,
        wins: 45,
        rankLabel: "Diamond I"
      })
    });
    assert.equal(manRes.status, 201);
    const { stat: manStat } = await manRes.json();
    assert.equal(manStat.verified, false);

    const mktCreate = await fetch(`${srv.baseUrl}/api/marketplace/listings`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        gameId: "valorant",
        title: "VALORANT аккаунт — Diamond II rank",
        description: "Бүх мэдээлэл цэвэр, олон skin-тэй аккаунтыг шилжүүлнэ.",
        priceMnt: 220000,
        accountLevel: "Diamond II",
        serverRegion: "AP"
      })
    });
    assert.equal(mktCreate.status, 201);
    const { listing } = await mktCreate.json();
    assert.equal(listing.status, "pending");

    const approve = await fetch(`${srv.baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: authB,
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(approve.status, 200);

    const editActive = await fetch(`${srv.baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ contactNote: "New handle" })
    });
    assert.equal(editActive.status, 200);
    const { listing: editedListing } = await editActive.json();
    assert.equal(editedListing.status, "pending");
    assert.equal(editedListing.reviewedAt, null);

    const pubListAfterEdit = await (await fetch(`${srv.baseUrl}/api/marketplace/listings`)).json();
    assert.equal(pubListAfterEdit.listings.length, 0);
  } finally {
    await srv.close();
  }
});

test("Storage bucket 'game-assets' alignment, friendly Bucket-not-found error, and owner-only asset rules", async () => {
  const storageHelper = globalThis.LoreverseStorage;
  assert.equal(storageHelper.GAME_ASSETS_BUCKET, GAME_ASSETS_BUCKET);
  assert.equal(GAME_ASSETS_BUCKET, "game-assets");

  // 1. Friendly Mongolian error when bucket is missing
  const bucketErrMsg = storageHelper.mapStorageUploadError({ message: "Bucket not found", statusCode: "404" });
  assert.match(bucketErrMsg, /game-assets/);
  assert.match(bucketErrMsg, /HTTPS/);

  // 2. Path validation enforces user UUID prefix and blocks unsupported files/oversized uploads
  const uidA = "11111111-1111-4111-8111-111111111111";
  const uidB = "22222222-2222-4222-8222-222222222222";
  const assetPath = storageHelper.validateAndBuildAssetPath(uidA, "avatars", {
    type: "image/png",
    size: 1024
  });
  assert.ok(assetPath.startsWith(`${uidA}/avatars/`));
  assert.throws(
    () => storageHelper.validateAndBuildAssetPath(uidA, "avatars", { type: "image/gif", size: 1024 }),
    /PNG, JPG, WEBP/
  );
  assert.throws(
    () => storageHelper.validateAndBuildAssetPath(uidA, "avatars", { type: "image/png", size: 6 * 1024 * 1024 }),
    /5MB/
  );

  // 3. Successful upload uses 'game-assets' bucket and user-scoped folder
  let uploadedBucket = null;
  let uploadedPath = null;
  const fakeSupabase = {
    storage: {
      from(bucket) {
        uploadedBucket = bucket;
        return {
          async upload(objPath) {
            uploadedPath = objPath;
            return { error: null };
          },
          getPublicUrl(objPath) {
            return {
              data: {
                publicUrl: `https://nfacspfctvunwbxtvvyi.supabase.co/storage/v1/object/public/${bucket}/${objPath}`
              }
            };
          }
        };
      }
    }
  };
  const publicUrl = await storageHelper.uploadAssetToStorage(fakeSupabase, uidA, "avatars", {
    type: "image/webp",
    size: 2048
  });
  assert.equal(uploadedBucket, "game-assets");
  assert.ok(uploadedPath.startsWith(`${uidA}/avatars/`));
  assert.equal(
    isOwnedGameAssetUrl(publicUrl, uidA, "https://nfacspfctvunwbxtvvyi.supabase.co"),
    true
  );
  assert.equal(
    isOwnedGameAssetUrl(publicUrl, uidB, "https://nfacspfctvunwbxtvvyi.supabase.co"),
    false
  );

  // 4. API routes allow saving profile without an image and block attaching another user's game-assets file
  const srv = await startTestServer();
  const authA = { "Content-Type": "application/json", Authorization: "Bearer token-user-a" };
  const authB = { "Content-Type": "application/json", Authorization: "Bearer token-user-b" };
  try {
    const noImgProfile = await fetch(`${srv.baseUrl}/api/profiles`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        displayName: "NoAvatarPlayer",
        gameId: "cs2",
        gameName: "Counter-Strike 2",
        playerIdentifier: "player-1",
        avatarUrl: ""
      })
    });
    assert.equal(noImgProfile.status, 201);

    const stolenAvatarRes = await fetch(`${srv.baseUrl}/api/profiles`, {
      method: "POST",
      headers: authB,
      body: JSON.stringify({
        displayName: "UserBTriesStealing",
        gameId: "cs2",
        gameName: "Counter-Strike 2",
        playerIdentifier: "player-2",
        avatarUrl: publicUrl
      })
    });
    assert.equal(stolenAvatarRes.status, 403);

    const stolenListingRes = await fetch(`${srv.baseUrl}/api/marketplace/listings`, {
      method: "POST",
      headers: authB,
      body: JSON.stringify({
        gameId: "cs2",
        title: "CS2 аккаунт хуурамч зурагтай",
        description: "Хэрэглэгч Б нь өөр хэрэглэгчийн storage файлыг ашиглах гэж оролдлоо.",
        priceMnt: 50000,
        images: [publicUrl]
      })
    });
    assert.equal(stolenListingRes.status, 403);
  } finally {
    await srv.close();
  }
});

test("Marketplace moderation guard, seller isolation, UID-based admin approve/reject, and Storage UUID isolation", async () => {
  const provider = createTestSupabaseProvider();
  const steamClient = {
    isConfigured: () => false,
    isLinkSecretConfigured: () => false,
    async get() { return {}; },
    createLinkRedirectUrl() { throw new Error("not configured"); },
    async verifyLinkCallback() { throw new Error("not configured"); }
  };
  const uidA = "11111111-1111-4111-8111-111111111111";
  const uidB = "22222222-2222-4222-8222-222222222222";
  const prevAdminUid = process.env.MARKETPLACE_ADMIN_USER_ID;
  const prevLegacyAdminToken = process.env.MARKETPLACE_ADMIN_TOKEN;
  delete process.env.MARKETPLACE_ADMIN_USER_ID;
  delete process.env.MARKETPLACE_ADMIN_TOKEN;

  const app = createApp({ supabaseProvider: provider, steamClient });
  const server = await new Promise(resolve => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const authA = { "Content-Type": "application/json", Authorization: "Bearer token-user-a" };
  const authB = { "Content-Type": "application/json", Authorization: "Bearer token-user-b" };

  try {
    // 0. When MARKETPLACE_ADMIN_USER_ID is unset, admin endpoints return 503 without leaking any secret
    const unconfiguredGet = await fetch(`${baseUrl}/api/marketplace/admin/listings`, { headers: authB });
    assert.equal(unconfiguredGet.status, 503);
    const unconfiguredPatch = await fetch(`${baseUrl}/api/marketplace/admin/listings/00000000-0000-4000-8000-000000000001`, {
      method: "PATCH",
      headers: authB,
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(unconfiguredPatch.status, 503);

    process.env.MARKETPLACE_ADMIN_USER_ID = uidB;
    // 1. User A cannot create a listing with status='active' or forged moderation fields via API
    const selfApproveCreate = await fetch(`${baseUrl}/api/marketplace/listings`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        gameId: "cs2",
        title: "CS2 аккаунт шууд батлах оролдлого",
        description: "Хэрэглэгч өөрийн зарыг шууд active болгох гэж оролдсон байна.",
        priceMnt: 120000,
        status: "active"
      })
    });
    assert.equal(selfApproveCreate.status, 403);

    const forgedModCreate = await fetch(`${baseUrl}/api/marketplace/listings`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        gameId: "cs2",
        title: "CS2 аккаунт moderation талбар хуурамчаар",
        description: "Хэрэглэгч reviewed_by болон reviewed_at талбаруудыг хуурамчаар илгээв.",
        priceMnt: 120000,
        reviewedAt: new Date().toISOString(),
        reviewedBy: "11111111-1111-4111-8111-111111111111",
        rejectionReason: "Fake"
      })
    });
    assert.equal(forgedModCreate.status, 403);

    // 2. Direct Supabase client insert/update trying to forge status or moderation fields is blocked by RLS/trigger
    const userADb = provider.createUserClient("token-user-a");

    const directForgeInsert = await userADb.from("game_marketplace_listings").insert({
      seller_user_id: uidA,
      game_id: "cs2",
      title: "Direct client insert attempt",
      description: "Trying to bypass API and insert reviewed_at directly.",
      price_mnt: 100000,
      status: "pending",
      reviewed_at: new Date().toISOString()
    });
    assert.ok(directForgeInsert.error);

    // 3. Valid pending listing creation
    const createRes = await fetch(`${baseUrl}/api/marketplace/listings`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        gameId: "cs2",
        title: "CS2 Prime аккаунт — 1200 цагтай",
        description: "Бүрэн баталгаатай CS2 Prime аккаунт, skin болон медаль тайлбар.",
        priceMnt: 180000
      })
    });
    assert.equal(createRes.status, 201);
    const { listing } = await createRes.json();
    assert.equal(listing.status, "pending");

    // 4. Seller A cannot self-approve, reject, or tamper with moderation fields via API or direct userDb
    const selfApprovePatch = await fetch(`${baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(selfApprovePatch.status, 403);

    const selfRejectPatch = await fetch(`${baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ status: "rejected", rejectionReason: "self" })
    });
    assert.equal(selfRejectPatch.status, 403);

    const forgeModPatch = await fetch(`${baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ reviewedBy: uidA, reviewedAt: new Date().toISOString() })
    });
    assert.equal(forgeModPatch.status, 403);

    const directApprove = await userADb
      .from("game_marketplace_listings")
      .update({ status: "active" })
      .eq("id", listing.id);
    assert.ok(directApprove.error);

    const directModField = await userADb
      .from("game_marketplace_listings")
      .update({ rejection_reason: "forged reason", reviewed_at: new Date().toISOString(), reviewed_by: uidA })
      .eq("id", listing.id);
    assert.ok(directModField.error);

    // 5. User B cannot edit or delete User A's listing
    const otherEdit = await fetch(`${baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "PATCH",
      headers: authB,
      body: JSON.stringify({ title: "User B hijacked listing title" })
    });
    assert.equal(otherEdit.status, 404);

    const otherDelete = await fetch(`${baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "DELETE",
      headers: authB
    });
    assert.equal(otherDelete.status, 404);

    // 6. Strict admin JWT + MARKETPLACE_ADMIN_USER_ID checks (401 missing/invalid/legacy token, 403 wrong UID, 200 matching UID)
    // 6a. Missing Authorization Bearer header -> 401
    const noJwtGet = await fetch(`${baseUrl}/api/marketplace/admin/listings`);
    assert.equal(noJwtGet.status, 401);
    const noJwtPatch = await fetch(`${baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(noJwtPatch.status, 401);

    // 6b. Legacy x-marketplace-admin-token header alone (even with MARKETPLACE_ADMIN_TOKEN in env) -> 401
    process.env.MARKETPLACE_ADMIN_TOKEN = "legacy-admin-token-should-never-work";
    try {
      const legacyHeader = {
        "Content-Type": "application/json",
        "x-marketplace-admin-token": "legacy-admin-token-should-never-work"
      };
      const legacyGet = await fetch(`${baseUrl}/api/marketplace/admin/listings`, { headers: legacyHeader });
      assert.equal(legacyGet.status, 401);
      const legacyPatch = await fetch(`${baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
        method: "PATCH",
        headers: legacyHeader,
        body: JSON.stringify({ status: "active" })
      });
      assert.equal(legacyPatch.status, 401);
    } finally {
      delete process.env.MARKETPLACE_ADMIN_TOKEN;
    }

    // 6c. Invalid JWT -> 401
    const invalidJwtHeaders = { "Content-Type": "application/json", Authorization: "Bearer invalid-jwt-token" };
    const invalidJwtGet = await fetch(`${baseUrl}/api/marketplace/admin/listings`, { headers: invalidJwtHeaders });
    assert.equal(invalidJwtGet.status, 401);
    const invalidJwtPatch = await fetch(`${baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: invalidJwtHeaders,
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(invalidJwtPatch.status, 401);

    // 6d. Valid JWT for a non-admin UID (User A) -> 403
    const wrongUidGet = await fetch(`${baseUrl}/api/marketplace/admin/listings`, { headers: authA });
    assert.equal(wrongUidGet.status, 403);
    const wrongUidPatch = await fetch(`${baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(wrongUidPatch.status, 403);

    // 6e. Valid JWT matching MARKETPLACE_ADMIN_USER_ID (User B) -> 200 on list & approve, reviewedBy strictly equals uidB
    const adminListRes = await fetch(`${baseUrl}/api/marketplace/admin/listings?status=pending`, { headers: authB });
    assert.equal(adminListRes.status, 200);
    const adminListBody = await adminListRes.json();
    assert.ok(adminListBody.listings.some(item => item.id === listing.id));

    const approveRes = await fetch(`${baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: authB,
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(approveRes.status, 200);
    const approved = (await approveRes.json()).listing;
    assert.equal(approved.status, "active");
    assert.equal(approved.reviewedBy, uidB);
    assert.ok(approved.reviewedAt);

    // Editing active listing resets back to pending and clears moderation metadata (including reviewedBy) via trigger
    const editedRes = await fetch(`${baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ priceMnt: 195000 })
    });
    assert.equal(editedRes.status, 200);
    const edited = (await editedRes.json()).listing;
    assert.equal(edited.status, "pending");
    assert.equal(edited.reviewedBy, null);
    assert.equal(edited.reviewedAt, null);
    assert.equal(edited.rejectionReason, "");

    // Admin rejects pending listing with reason; reviewedBy strictly equals MARKETPLACE_ADMIN_USER_ID
    const rejectRes = await fetch(`${baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: authB,
      body: JSON.stringify({ status: "rejected", rejectionReason: "Зургийн чанар хангалтгүй байна" })
    });
    assert.equal(rejectRes.status, 200);
    const rejected = (await rejectRes.json()).listing;
    assert.equal(rejected.status, "rejected");
    assert.equal(rejected.reviewedBy, uidB);
    assert.ok(rejected.reviewedAt);
    assert.equal(rejected.rejectionReason, "Зургийн чанар хангалтгүй байна");

    // 7. Storage RLS prevents uploading/updating/deleting into another user's UUID folder & enforces 5MB/MIME
    const otherBucketUpload = await userADb.storage
      .from("game-assets")
      .upload(`${uidB}/listings/stolen.png`, { type: "image/png", size: 1024 });
    assert.ok(otherBucketUpload.error);

    const otherBucketUpdate = await userADb.storage
      .from("game-assets")
      .update(`${uidB}/listings/stolen.png`, { type: "image/png", size: 1024 });
    assert.ok(otherBucketUpdate.error);

    const otherBucketDelete = await userADb.storage
      .from("game-assets")
      .remove([`${uidB}/listings/stolen.png`]);
    assert.ok(otherBucketDelete.error);

    const oversizedUpload = await userADb.storage
      .from("game-assets")
      .upload(`${uidA}/listings/big.png`, { type: "image/png", size: 6 * 1024 * 1024 });
    assert.ok(oversizedUpload.error);

    const ownUpload = await userADb.storage
      .from("game-assets")
      .upload(`${uidA}/listings/valid.webp`, { type: "image/webp", size: 2048 });
    assert.equal(ownUpload.error, null);
  } finally {
    if (prevAdminUid === undefined) delete process.env.MARKETPLACE_ADMIN_USER_ID;
    else process.env.MARKETPLACE_ADMIN_USER_ID = prevAdminUid;
    if (prevLegacyAdminToken === undefined) delete process.env.MARKETPLACE_ADMIN_TOKEN;
    else process.env.MARKETPLACE_ADMIN_TOKEN = prevLegacyAdminToken;
    await new Promise(resolve => server.close(resolve));
  }
});

test("Auth helper validates mobile inputs, falls back safely when localStorage is blocked, translates errors, and verifies /api/me", async () => {
  const authHelper = globalThis.LoreverseAuth;
  assert.ok(authHelper);

  // 1. Mobile Chrome autofill trailing whitespace & mode-aware password validation
  const okSignin = authHelper.validateAuthInputs({ mode: "signin", email: "  player@gmail.com  ", password: "abc" });
  assert.equal(okSignin.ok, true);
  assert.equal(okSignin.email, "player@gmail.com");

  const badEmail = authHelper.validateAuthInputs({ mode: "signin", email: "not-an-email", password: "password123" });
  assert.equal(badEmail.ok, false);

  const shortSignup = authHelper.validateAuthInputs({ mode: "signup", email: "player@gmail.com", password: "123" });
  assert.equal(shortSignup.ok, false);
  assert.match(shortSignup.error, /6 тэмдэгттэй/);

  const okMagic = authHelper.validateAuthInputs({ mode: "magic", email: " player@gmail.com ", password: "" });
  assert.equal(okMagic.ok, true);

  // 2. Resilient storage: localStorage -> sessionStorage -> memory fallback without throwing
  const makeThrowingStorage = () => ({
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("QuotaExceededError"); },
    removeItem() { throw new Error("SecurityError"); }
  });
  const makeWorkingStorage = () => {
    const m = new Map();
    return {
      getItem: k => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: k => m.delete(k)
    };
  };

  const fullEnv = { localStorage: makeWorkingStorage(), sessionStorage: makeWorkingStorage() };
  const s1 = authHelper.createResilientStorage(fullEnv);
  assert.equal(s1.mode, "localStorage");
  s1.adapter.setItem("k", "v1");
  assert.equal(s1.adapter.getItem("k"), "v1");

  const sessionOnlyEnv = { localStorage: makeThrowingStorage(), sessionStorage: makeWorkingStorage() };
  const s2 = authHelper.createResilientStorage(sessionOnlyEnv);
  assert.equal(s2.mode, "sessionStorage");
  s2.adapter.setItem("k", "v2");
  assert.equal(s2.adapter.getItem("k"), "v2");

  const strictIncognitoEnv = { localStorage: makeThrowingStorage(), sessionStorage: makeThrowingStorage() };
  const s3 = authHelper.createResilientStorage(strictIncognitoEnv);
  assert.equal(s3.mode, "memory");
  s3.adapter.setItem("k", "v3");
  assert.equal(s3.adapter.getItem("k"), "v3");

  // 3. createSupabaseAuthClient uses PKCE when localStorage works, implicit when memory-only
  let capturedOpts = null;
  const mockLib = {
    createClient(_url, _key, opts) {
      capturedOpts = opts;
      return { auth: {} };
    }
  };
  const c1 = authHelper.createSupabaseAuthClient(mockLib, "https://nfacspfctvunwbxtvvyi.supabase.co", "pk", fullEnv);
  assert.equal(c1.flowType, "pkce");
  assert.equal(capturedOpts.auth.persistSession, true);
  assert.equal(capturedOpts.auth.detectSessionInUrl, true);
  assert.equal(capturedOpts.auth.storageKey, "sb-nfacspfctvunwbxtvvyi-auth-token");

  const c2 = authHelper.createSupabaseAuthClient(mockLib, "https://nfacspfctvunwbxtvvyi.supabase.co", "pk", strictIncognitoEnv);
  assert.equal(c2.flowType, "implicit");

  // 4. Error translation & OAuth callback URL parsing
  assert.match(authHelper.translateAuthError({ message: "Invalid login credentials" }), /Google/);
  assert.match(authHelper.translateAuthError({ message: "Email not confirmed" }), /баталгаажаагүй/);
  assert.match(authHelper.translateAuthError({ message: "Failed to fetch" }), /Сүлжээний/);

  const cbCode = authHelper.readAuthCallbackUrlParams("https://example.com/?code=abc123#dashboard");
  assert.equal(cbCode.hasAuthCallback, true);
  assert.equal(cbCode.hasCode, true);

  const cbErr = authHelper.readAuthCallbackUrlParams("https://example.com/#error=access_denied&error_description=User+cancelled");
  assert.equal(cbErr.hasAuthCallback, true);
  assert.equal(cbErr.errorMessage, "User cancelled");

  // 5. Public HTML/JS/CSS checks: novalidate, Google OAuth UI, mobile user badge visibility, zero secrets
  const publicFiles = ["index.html", "marketplace.html", "marketplace-admin.html", "app.js", "auth-helper.js", "styles.css"];
  for (const fname of publicFiles) {
    const content = fs.readFileSync(path.resolve("public", fname), "utf8");
    assert.equal(/sb_secret_|SUPABASE_SERVICE_ROLE_KEY/i.test(content), false, `Secret pattern found in ${fname}`);
  }
  const indexHtml = fs.readFileSync(path.resolve("public/index.html"), "utf8");
  const marketHtml = fs.readFileSync(path.resolve("public/marketplace.html"), "utf8");
  const adminHtml = fs.readFileSync(path.resolve("public/marketplace-admin.html"), "utf8");
  assert.match(indexHtml, /id="auth-form"\s+novalidate\s+onsubmit="return false;"/);
  assert.match(marketHtml, /id="auth-form"\s+novalidate\s+onsubmit="return false;"/);
  assert.match(adminHtml, /id="auth-form"\s+novalidate\s+onsubmit="return false;"/);
  assert.match(indexHtml, /id="auth-google-btn"/);
  assert.match(marketHtml, /id="auth-google-btn"/);
  assert.match(indexHtml, /id="hero-auth-badge"/);

  for (const [name, html] of [
    ["marketplace.html", marketHtml],
    ["marketplace-admin.html", adminHtml]
  ]) {
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    scripts.forEach((m, i) => {
      new vm.Script(m[1], { filename: `${name}#${i}` });
    });
  }

  // 6. /api/me verifies Bearer JWT and rejects missing/invalid tokens
  const srv = await startTestServer();
  try {
    const noAuthMe = await fetch(`${srv.baseUrl}/api/me`);
    assert.equal(noAuthMe.status, 401);
    const badAuthMe = await fetch(`${srv.baseUrl}/api/me`, {
      headers: { Authorization: "Bearer invalid-token" }
    });
    assert.equal(badAuthMe.status, 401);
    const okMe = await fetch(`${srv.baseUrl}/api/me`, {
      headers: { Authorization: "Bearer token-user-a" }
    });
    assert.equal(okMe.status, 200);
    const meData = await okMe.json();
    assert.equal(meData.user.id, "11111111-1111-4111-8111-111111111111");
    assert.equal(meData.user.email, "usera@loreverse.mn");
  } finally {
    await srv.close();
  }
});

test("Minimal Gaming Design System tokens, consistent pages, Genshin catalog integration, and pagination helper", async () => {
  const styles = fs.readFileSync(path.resolve("public/styles.css"), "utf8");
  for (const token of ["#080F1B", "#101B2B", "#162338", "#376EB8", "#8DB7F4", "#EDF3FB", "#A4B2C5", "#293B53"]) {
    assert.ok(styles.includes(token), `Missing design token ${token} in styles.css`);
  }

  for (const imgFile of ["genshin-banner.jpg", "game-tactical.jpg", "game-moba.jpg", "game-scifi-rpg.jpg"]) {
    assert.ok(fs.existsSync(path.resolve("public/images", imgFile)), `Missing generated asset public/images/${imgFile}`);
  }

  const indexHtml = fs.readFileSync(path.resolve("public/index.html"), "utf8");
  const marketHtml = fs.readFileSync(path.resolve("public/marketplace.html"), "utf8");
  const adminHtml = fs.readFileSync(path.resolve("public/marketplace-admin.html"), "utf8");

  // The dashboard has its own responsive navigation; the standalone marketplace
  // pages retain the shared mobile drawer and its helper.
  assert.doesNotMatch(indexHtml, /id="nav-drawer-toggle"/);
  assert.doesNotMatch(indexHtml, /id="mobile-nav-drawer"/);
  for (const [fname, html] of [
    ["marketplace.html", marketHtml],
    ["marketplace-admin.html", adminHtml]
  ]) {
    assert.match(html, /id="nav-drawer-toggle"/, `Missing mobile drawer toggle in ${fname}`);
    assert.match(html, /id="mobile-nav-drawer"/, `Missing mobile drawer container in ${fname}`);
    assert.match(html, /src="\/ui-helper\.js"/, `Missing ui-helper.js in ${fname}`);
    assert.match(html, /Plus\+Jakarta\+Sans/, `Missing Plus Jakarta Sans font in ${fname}`);
  }

  // The current Game Stats page exposes the games section directly; the old featured button was removed.
  assert.match(indexHtml, /id="sec-games"/);
  assert.match(indexHtml, /src="\/images\/genshin-banner\.jpg"/);
  assert.match(indexHtml, /id="sec-games"/);
  assert.match(indexHtml, /id="settings-modal"/);
  assert.match(indexHtml, /id="mkt-pagination"/);
  assert.match(marketHtml, /id="listings-pagination"/);

  const ui = globalThis.LoreverseUI;
  assert.ok(ui);
  const skeletons = ui.skeletonCardsHtml(2);
  assert.match(skeletons, /skeleton-card/);
  const empty = ui.emptyStateHtml({ message: "Хоосон" });
  assert.match(empty, /Хоосон/);

  // Real catalog endpoint includes Genshin Impact and marketplace returns pagination metadata
  const srv = await startTestServer();
  try {
    const catRes = await fetch(`${srv.baseUrl}/api/stats/catalog`);
    assert.equal(catRes.status, 200);
    const cat = await catRes.json();
    assert.ok(cat.games.some(g => g.id === "genshin_impact" && g.name === "Genshin Impact"));

    const mktRes = await fetch(`${srv.baseUrl}/api/marketplace/listings?page=1`);
    assert.equal(mktRes.status, 200);
    const mkt = await mktRes.json();
    assert.equal(mkt.page, 1);
    assert.equal(mkt.pageSize, 24);
    assert.equal(typeof mkt.total, "number");
  } finally {
    await srv.close();
  }
});
