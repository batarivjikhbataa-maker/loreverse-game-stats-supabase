import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createApp } from "../dist/app.js";

// In-memory Supabase RLS simulator verifying auth.uid() enforcement, CRUD, admin moderation, and secret boundaries
function createTestSupabaseProvider() {
  const tables = {
    game_profiles: [],
    game_library: [],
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
              if (tableName === "game_library" || tableName === "game_stats") return row.user_id === uid;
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
                if (tableName === "game_stats" && (payload.verified !== false || payload.source_type !== "manual")) {
                  return resolve({ data: null, error: { message: "RLS violation on game_stats" } });
                }
                if (tableName === "game_marketplace_listings" && payload.status !== "pending") {
                  return resolve({ data: null, error: { message: "RLS violation on listing status" } });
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
        return { response: { players: [{ personaname: "TestPlayer" }] } };
      }
      return {
        response: {
          games: [{ appid: 730, name: "Counter-Strike 2", playtime_forever: 600, playtime_2weeks: 120 }]
        }
      };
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

test("SQL migration is additive and never modifies existing marketplace_listings", () => {
  const sql = fs.readFileSync(
    path.resolve("supabase/migrations/20261201000000_loreverse_game_platform.sql"),
    "utf8"
  );
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_profiles/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_library/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_stats/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_marketplace_listings/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.game_marketplace_reports/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /'game-assets'/);
  assert.equal(/ALTER TABLE\s+(public\.)?marketplace_listings\b/i.test(sql), false);
  assert.equal(/DROP TABLE\s+(IF EXISTS\s+)?(public\.)?marketplace_listings\b/i.test(sql), false);
});

test("Public config never leaks service role key and rejects unauthenticated requests", async () => {
  const srv = await startTestServer(false);
  try {
    const cfgRes = await fetch(`${srv.baseUrl}/api/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json();
    assert.equal(cfg.projectRef, "nfacspfctvunwbxtvvyi");
    assert.equal("serviceRoleKey" in cfg, false);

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

test("CRUD, ownership isolation (RLS), manual/API stats, and marketplace moderation", async () => {
  const srv = await startTestServer(true);
  const authA = { "Content-Type": "application/json", Authorization: "Bearer token-user-a" };
  const authB = { "Content-Type": "application/json", Authorization: "Bearer token-user-b" };

  try {
    // 1. Multiple Game Profiles for User A + Public Community listing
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

    const p2 = await fetch(`${srv.baseUrl}/api/profiles`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        displayName: "BataaML",
        gameId: "mobile_legends",
        gameName: "Mobile Legends",
        playerIdentifier: "99887766",
        levelRank: "Mythic",
        isPublic: false
      })
    });
    assert.equal(p2.status, 201);

    // User B cannot delete User A's profile
    const delByB = await fetch(`${srv.baseUrl}/api/profiles/${profile1.id}`, {
      method: "DELETE",
      headers: authB
    });
    assert.equal(delByB.status, 404);

    // Community returns only public profile
    const comm = await (await fetch(`${srv.baseUrl}/api/community/players`)).json();
    assert.equal(comm.players.length, 1);
    assert.equal(comm.players[0].displayName, "BataaCS");

    // 2. Game Library CRUD & search
    const libRes = await fetch(`${srv.baseUrl}/api/library`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({
        gameId: "valorant",
        gameTitle: "VALORANT",
        genre: "Tactical FPS",
        platform: "PC",
        playerIdentifier: "Bataa#MN1",
        status: "playing"
      })
    });
    assert.equal(libRes.status, 201);
    const { game: libGame } = await libRes.json();

    const searchRes = await (await fetch(`${srv.baseUrl}/api/library?q=VALORANT`, { headers: authA })).json();
    assert.equal(searchRes.games.length, 1);

    const patchLib = await fetch(`${srv.baseUrl}/api/library/${libGame.id}`, {
      method: "PATCH",
      headers: authA,
      body: JSON.stringify({ status: "completed" })
    });
    assert.equal(patchLib.status, 200);

    // 3. Stats: Manual (unverified) vs Steam API (verified)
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

    const steamRes = await fetch(`${srv.baseUrl}/api/stats/sync/steam`, {
      method: "POST",
      headers: authA,
      body: JSON.stringify({ gameId: "cs2", steamId: "76561198000000000" })
    });
    assert.equal(steamRes.status, 201);
    const { stat: steamStat } = await steamRes.json();
    assert.equal(steamStat.verified, true);
    assert.equal(steamStat.hoursPlayed, 10);

    // 4. Marketplace listing workflow + admin moderation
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

    // Admin rejection without token
    const badAdmin = await fetch(`${srv.baseUrl}/api/marketplace/admin/listings`);
    assert.equal(badAdmin.status, 403);

    // Admin approves pending listing
    const approve = await fetch(`${srv.baseUrl}/api/marketplace/admin/listings/${listing.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-marketplace-admin-token": process.env.MARKETPLACE_ADMIN_TOKEN
      },
      body: JSON.stringify({ status: "active" })
    });
    assert.equal(approve.status, 200);
    const { listing: approvedListing } = await approve.json();
    assert.equal(approvedListing.status, "active");

    // Public sees approved listing
    const pubList = await (await fetch(`${srv.baseUrl}/api/marketplace/listings`)).json();
    assert.equal(pubList.listings.length, 1);

    // User B cannot delete User A's listing
    const delListingB = await fetch(`${srv.baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "DELETE",
      headers: authB
    });
    assert.equal(delListingB.status, 404);

    // User A deletes own listing
    const delListingA = await fetch(`${srv.baseUrl}/api/marketplace/listings/${listing.id}`, {
      method: "DELETE",
      headers: authA
    });
    assert.equal(delListingA.status, 204);
  } finally {
    await srv.close();
  }
});
