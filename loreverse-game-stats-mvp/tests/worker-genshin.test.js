import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.ts";

const env = {
  ASSETS: { fetch: async () => new Response("asset") },
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  OPENAI_API_KEY: ""
};

function jsonResponse(body, status = 200, contentType = "application/json") {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": contentType }
  });
}

async function call(path) {
  return worker.fetch(new Request("https://loreverse.test" + path), env);
}

test("rejects unsupported Genshin catalog types", async () => {
  const response = await call("/api/genshin/catalog/not-a-catalog");
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Дэмжигдээгүй/);
});

test("serves a primary catalog response and caches it", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (input) => {
    const url = String(input);
    calls += 1;
    if (url === "https://genshin.jmp.blue/weapons") {
      return jsonResponse(["A Thousand Floating Dreams", "Favonius Sword"]);
    }
    if (url.includes("genshin-db-api.vercel.app")) {
      return jsonResponse(["Favonius Sword", "Skyward Blade"]);
    }
    throw new Error("Unexpected upstream: " + url);
  };

  try {
    const first = await call("/api/genshin/catalog/weapons");
    assert.equal(first.status, 200, await first.clone().text());
    const body = await first.json();
    assert.equal(body.gameId, "genshin-impact");
    assert.equal(body.type, "weapons");
    assert.equal(body.source.official, false);
    assert.deepEqual(body.items, ["a-thousand-floating-dreams", "favonius-sword", "skyward-blade"]);
    assert.equal(body.count, 3);
    assert.match(first.headers.get("cache-control"), /max-age=300/);

    const callsAfterFirst = calls;
    const second = await call("/api/genshin/catalog/weapons");
    assert.equal(second.status, 200);
    assert.deepEqual((await second.json()).items, body.items);
    assert.equal(calls, callsAfterFirst, "cached request must not call upstream providers");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("uses GitHub raw text/plain detail fallback and merges genshin-db fields", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    requested.push(url);
    if (url.startsWith("https://genshin.jmp.blue/characters/albedo")) {
      return jsonResponse({ error: "not found" }, 404);
    }
    if (url === "https://raw.githubusercontent.com/genshindev/api/mistress/assets/data/characters/albedo/en.json") {
      return jsonResponse({ name: "Albedo", description: "GitHub description", sourceOnly: true }, 200, "text/plain");
    }
    if (url.includes("query=names")) return jsonResponse(["Albedo"]);
    if (url.includes("dumpResult=true")) {
      return jsonResponse({ result: { name: "Albedo from DB", rarity: 5 } });
    }
    throw new Error("Unexpected upstream: " + url);
  };

  try {
    const response = await call("/api/genshin/catalog/characters/albedo");
    assert.equal(response.status, 200, await response.clone().text());
    const body = await response.json();
    assert.equal(body.slug, "albedo");
    assert.equal(body.source.official, false);
    assert.equal(body.data.name, "Albedo from DB", "genshin-db fields take merge precedence");
    assert.equal(body.data.description, "GitHub description");
    assert.equal(body.data.sourceOnly, true);
    assert.equal(body.data.rarity, 5);
    assert.ok(requested.some(url => url.includes("raw.githubusercontent.com/genshindev/api")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns 503 when every catalog provider fails", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => jsonResponse({ error: "unavailable" }, 404);

  try {
    const response = await call("/api/genshin/catalog/enemies");
    assert.equal(response.status, 503, await response.clone().text());
    assert.match((await response.json()).error, /эх сурвалжууд/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reports Genshin status as community data, not official live player data", async () => {
  const response = await call("/api/genshin/status");
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.gameId, "genshin-impact");
  assert.equal(body.official, false);
  assert.equal(body.livePlayerData, false);
  assert.deepEqual(body.supportedCatalogs, ["characters", "weapons", "artifacts", "materials", "enemies"]);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("validates character asset IDs before calling the upstream source", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("upstream must not be called for invalid IDs");
  };

  try {
    const response = await call("/api/genshin/character-assets?ids=abc,12");
    assert.equal(response.status, 400);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns character assets for valid IDs and applies known traveler asset mapping", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    assert.match(url, /characters\.json$/);
    return jsonResponse({
      "10000002": { iconName: "UI_AvatarIcon_PlayerBoy", sideIconName: "UI_AvatarIcon_Side_PlayerBoy" },
      "10000003-501": { iconName: "UI_AvatarIcon_PlayerGirl", sideIconName: "UI_AvatarIcon_Side_PlayerGirl" }
    });
  };

  try {
    const response = await call("/api/genshin/character-assets?ids=10000002,10000003,10000117");
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.assets["10000002"].iconName, "UI_AvatarIcon_PlayerBoy");
    assert.equal(body.assets["10000003"].iconName, "UI_AvatarIcon_PlayerGirl");
    assert.equal(body.assets["10000117"].iconName, "UI_AvatarIcon_MannequinBoy");
    assert.match(response.headers.get("cache-control"), /max-age=3600/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("caches successful showcase responses privately for the Enka TTL", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (input) => {
    calls += 1;
    assert.equal(String(input), "https://enka.network/api/uid/812345678/");
    return jsonResponse({ ttl: 300, playerInfo: { nickname: "Test Traveler" } });
  };

  try {
    const first = await call("/api/genshin/showcase/812345678");
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("cache-control"), "private, max-age=60");
    assert.deepEqual(await first.json(), { ttl: 300, playerInfo: { nickname: "Test Traveler" } });

    const second = await call("/api/genshin/showcase/812345678");
    assert.equal(second.status, 200);
    assert.equal(second.headers.get("cache-control"), "private, max-age=60");
    assert.deepEqual(await second.json(), { ttl: 300, playerInfo: { nickname: "Test Traveler" } });
    assert.equal(calls, 1, "a cached showcase UID must not call Enka again");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("preserves Enka showcase error status and message mapping", async () => {
  const originalFetch = globalThis.fetch;
  const cases = [
    [404, 404, /UID олдсонгүй/],
    [429, 429, /хязгаарт хүрсэн/],
    [424, 503, /шинэчлэл\/засварын/],
    [500, 502, /Enka.Network-ээс/]
  ];

  try {
    for (const [upstreamStatus, expectedStatus, expectedMessage] of cases) {
      globalThis.fetch = async () => jsonResponse({ error: "upstream" }, upstreamStatus);
      const response = await call("/api/genshin/showcase/" + (820000000 + upstreamStatus));
      assert.equal(response.status, expectedStatus);
      assert.match((await response.json()).error, expectedMessage);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects malformed Enka showcase payloads and maps network errors to 502", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => jsonResponse(["not", "an", "object"]);
    const malformed = await call("/api/genshin/showcase/830000001");
    assert.equal(malformed.status, 502);
    assert.match((await malformed.json()).error, /Showcase өгөгдлийн бүтэц/);

    globalThis.fetch = async () => { throw new Error("network down"); };
    const failed = await call("/api/genshin/showcase/830000002");
    assert.equal(failed.status, 502);
    assert.match((await failed.json()).error, /Showcase үйлчилгээтэй холбогдож чадсангүй/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
