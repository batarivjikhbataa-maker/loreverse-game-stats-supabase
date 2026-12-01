import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createApp } from "../dist/app.js";
import { createSteamLinkState, verifyAndConsumeSteamLinkState } from "../dist/steam.js";
import { createEnvSupabaseProvider, isSecretSupabaseKey } from "../dist/supabase.js";

// In-memory Supabase RLS simulator verifying auth.uid() enforcement, CRUD, Steam link verification, and admin moderation
function createTestSupabaseProvider() {
  const tables = {
    game_profiles: [],
    game_library: [],
    game_external_links: [],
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
              if (tableName === "game_marketplace_listings") return row.seller_user_id === uid;
              return row.user_id === uid;
            };

            if (op === "insert") {
              if (role !== "service_role") {
                if (tableName === "game_external_links") {
                  return resolve({ data: null, error: { message: "RLS violation on game_external_links" } });
                }
                if (tableName === "game_stats" && (payload.verified !== false || payload.source_type !== "manual")) {
                  return resolve({ data: null, error: { message: "RLS violation on game_stats" } });
                }
                if (tableName === "game_marketplace_listings" && payload.status !== "pending") {
                  return resolve({ data: null, error: { message: "RLS violation on listing status" } });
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
              const row = { id: randomUUID(), created_at: now, updated_at: now, ...payload };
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
                  if (payload.status === "active" && row.status !== "active") {
                    return resolve({ data: null, error: { message: "Only administrators can approve listings" } });
                  }
                  if (payload.status === "sold" && row.status !== "active") {
                    return resolve({ data: null, error: { message: "Only active listings can be marked sold" } });
                  }
                }
                Object.assign(row, payload, { updated_at: now });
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

async function startTestServer(steamConfigured = false) {
  process.env.MARKETPLACE_ADMIN_TOKEN = "test-admin-secret-token-with-at-least-32-chars";
  const steamClient = {
    isConfigured: () => steamConfigured,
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
    createLinkRedirectUrl: (userId, origin) =>
      `https://steamcommunity.com/openid/login?state=${encodeURIComponent(createSteamLinkState(userId, origin))}`,
    async verifyLinkCallback(query, expectedOrigin) {
      const stateToken = String(query.state || "");
      const state = verifyAndConsumeSteamLinkState(stateToken);
      assert.equal(state.origin, expectedOrigin);
      const claimedSteamId = String(query.mock_steam_id || "");
      if (!/^\d{17}$/.test(claimedSteamId)) {
        throw new Error("Invalid Steam assertion");
      }
      return { userId: state.userId, steamId: claimedSteamId };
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

test("SQL migration is additive, protects game_external_links, and leaves marketplace_listings untouched", () => {
  const sql = fs.readFileSync(
    path.resolve("supabase/migrations/20261201000000_loreverse_game_platform.sql"),
    "utf8"
  );
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_profiles/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_library/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_external_links/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_stats/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_marketplace_listings/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_marketplace_reports/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /'game-assets'/);
  assert.match(sql, /NEW\.contact_note IS DISTINCT FROM OLD\.contact_note/);
  assert.equal(/ALTER TABLE\s+(public\.)?marketplace_listings\b/i.test(sql), false);
  assert.equal(/DROP TABLE\s+(IF EXISTS\s+)?(public\.)?marketplace_listings\b/i.test(sql), false);
});

test("Steam link HMAC state prevents tampering and single-use replay", () => {
  const token = createSteamLinkState("11111111-1111-4111-8111-111111111111", "http://127.0.0.1:3000");
  const verified = verifyAndConsumeSteamLinkState(token);
  assert.equal(verified.userId, "11111111-1111-4111-8111-111111111111");
  assert.throws(() => verifyAndConsumeSteamLinkState(token), /дахин ашиглагдсан/);
  assert.throws(() => verifyAndConsumeSteamLinkState(token + "tamper"), /гарын үсэг хүчингүй/);
});

test("Public config never leaks secrets and rejects unauthenticated requests", async () => {
  const srv = await startTestServer(false);
  try {
    const cfgRes = await fetch(`${srv.baseUrl}/api/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json();
    assert.equal(cfg.projectRef, "nfacspfctvunwbxtvvyi");
    assert.equal("serviceRoleKey" in cfg, false);
    assert.equal("adminToken" in cfg, false);

    const meUnauth = await fetch(`${srv.baseUrl}/api/me`);
    assert.equal(meUnauth.status, 401);

    const meAuth = await fetch(`${srv.baseUrl}/api/me`, {
      headers: { Authorization: "Bearer token-user-a" }
    });
    assert.equal(meAuth.status, 200);
    const meData = await meAuth.json();
    assert.equal(meData.user.id, "11111111-1111-4111-8111-111111111111");
  } finally {
    await srv.close();
  }
});

test("Blocks arbitrary unlinked Steam ID stats spoofing and allows sync only after verified Steam link", async () => {
  const srv = await startTestServer(true);
  const authA = { "Content-Type": "application/json", Authorization: "Bearer token-user-a" };
  const authB = { "Content-Type": "application/json", Authorization: "Bearer token-user-b" };

  try {
    // 1. Unlinked user CANNOT sync Steam stats even if passing a Steam ID in body
    const spoofAttempt = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2", steamId: "76561198000000000" })
    });
    assert.equal(spoofAttempt.status, 403);

    // 2. User A starts optional Steam ownership link and completes verified callback
    const startRes = await fetch(`${srv.baseUrl}/api/links/steam/start`, {
      method: "POST",
      headers: authA
    });
    assert.equal(startRes.status, 200);
    const { redirectUrl } = await startRes.json();
    const state = new URL(redirectUrl).searchParams.get("state");
    assert.ok(state);

    const cbRes = await fetch(
      `${srv.baseUrl}/api/links/steam/callback?state=${encodeURIComponent(state)}&mock_steam_id=76561198000000000`,
      { redirect: "manual" }
    );
    assert.equal(cbRes.status, 302);
    assert.match(cbRes.headers.get("location") || "", /steam_linked=1/);

    // 3. User B cannot claim the same Steam ID already verified by User A
    const startB = await fetch(`${srv.baseUrl}/api/links/steam/start`, { method: "POST", headers: authB });
    const stateB = new URL((await startB.json()).redirectUrl).searchParams.get("state");
    const cbDup = await fetch(
      `${srv.baseUrl}/api/links/steam/callback?state=${encodeURIComponent(stateB)}&mock_steam_id=76561198000000000`,
      { redirect: "manual" }
    );
    assert.match(cbDup.headers.get("location") || "", /steam_already_linked/);

    // 4. User A cannot sync a DIFFERENT Steam ID than the verified linked one
    const mismatchAttempt = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2", steamId: "76561198999999999" })
    });
    assert.equal(mismatchAttempt.status, 403);

    // 5. User A syncs their verified linked Steam ID cleanly
    const verifiedSync = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2" })
    });
    assert.equal(verifiedSync.status, 201);
    const { stat } = await verifiedSync.json();
    assert.equal(stat.verified, true);
    assert.equal(stat.hoursPlayed, 10);

    // 6. Unlinking removes access to verified sync
    const unlinkRes = await fetch(`${srv.baseUrl}/api/links/steam`, {
      method: "DELETE",
      headers: authA
    });
    assert.equal(unlinkRes.status, 204);

    const postUnlinkSync = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2" })
    });
    assert.equal(postUnlinkSync.status, 403);
  } finally {
    await srv.close();
  }
});

test("CRUD, ownership isolation (RLS), manual stats, and marketplace edit resets to pending", async () => {
  const srv = await startTestServer(true);
  const authA = { "Content-Type": "application/json", Authorization: "Bearer token-user-a" };
  const authB = { "Content-Type": "application/json", Authorization: "Bearer token-user-b" };

  try {
    // Profiles + Community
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

    // Manual stats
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
    assert.equal(manStat.sourceType, "manual");

    // Marketplace listing create -> admin approve -> seller edit resets back to pending!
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

    const badAdmin = await fetch(`${srv.baseUrl}/api/marketplace/admin/listings`);
    assert.equal(badAdmin.status, 403);

    const approve = await fetch(`${srv.baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-marketplace-admin-token": process.env.MARKETPLACE_ADMIN_TOKEN
      },
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(approve.status, 200);

    // Edit active listing -> MUST revert status to pending
    const editActive = await fetch(`${srv.baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ priceMnt: 250000 })
    });
    assert.equal(editActive.status, 200);
    const { listing: editedListing } = await editActive.json();
    assert.equal(editedListing.status, "pending");
    assert.equal(editedListing.reviewedAt, null);

    // Public should NOT see the edited pending listing until re-approved
    const pubListAfterEdit = await (await fetch(`${srv.baseUrl}/api/marketplace/listings`)).json();
    assert.equal(pubListAfterEdit.listings.length, 0);
  } finally {
    await srv.close();
  }
});

test("Blocks secret/service_role keys even if accidentally placed in SUPABASE_ANON_KEY", () => {
  assert.equal(isSecretSupabaseKey("sb_secret_example"), true);
  const serviceJwt = [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
    Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url"),
    "sig"
  ].join(".");
  assert.equal(isSecretSupabaseKey(serviceJwt), true);
  assert.equal(isSecretSupabaseKey("sb_publishable_example"), false);

  const prev = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_ANON_KEY = "sb_secret_should_never_leak";
  try {
    const prov = createEnvSupabaseProvider();
    assert.equal(prov.isConfigured(), false);
    assert.equal(prov.getPublicConfig().supabaseAnonKey, "");
  } finally {
    if (prev === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = prev;
  }
});

