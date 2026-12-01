import test from "node:test";
import assert from "node:assert/strict";
import {
  gameLibraryInput,
  gameProfileInput,
  listingInput,
  manualStatsInput,
  reportInput,
  steamSyncInput
} from "../dist/validation.js";

const validListing = {
  gameId: "valorant",
  title: "VALORANT аккаунт — 3 skin",
  description: "Аккаунтын rank, skin болон бусад мэдээллийг дэлгэрэнгүй тайлбарласан.",
  priceMnt: 150000,
  images: ["https://nfacspfctvunwbxtvvyi.supabase.co/storage/v1/object/public/game-assets/u1/a.jpg"],
  contactNote: "Discord: player#1234"
};

test("accepts a valid marketplace listing", () => {
  assert.equal(listingInput.safeParse(validListing).success, true);
});

test("rejects unknown game IDs", () => {
  assert.equal(listingInput.safeParse({ ...validListing, gameId: "unknown_game" }).success, false);
});

test("rejects invalid prices and overly short descriptions", () => {
  assert.equal(listingInput.safeParse({ ...validListing, priceMnt: 0 }).success, false);
  assert.equal(listingInput.safeParse({ ...validListing, priceMnt: 500000001 }).success, false);
  assert.equal(listingInput.safeParse({ ...validListing, description: "too short" }).success, false);
});

test("rejects non-HTTPS and excessive image URLs", () => {
  assert.equal(
    listingInput.safeParse({ ...validListing, images: ["http://images.example.com/a.jpg"] }).success,
    false
  );
  assert.equal(
    listingInput.safeParse({
      ...validListing,
      images: Array(6).fill("https://images.example.com/a.jpg")
    }).success,
    false
  );
});

test("validates report reason length", () => {
  assert.equal(reportInput.safeParse({ reason: "Хуурамч зар байна" }).success, true);
  assert.equal(reportInput.safeParse({ reason: "no" }).success, false);
});

test("validates game profile and game library inputs", () => {
  assert.equal(
    gameProfileInput.safeParse({
      displayName: "Bataa",
      gameId: "mobile_legends",
      gameName: "Mobile Legends",
      playerIdentifier: "123456 (3012)",
      levelRank: "Mythic"
    }).success,
    true
  );
  assert.equal(
    gameProfileInput.safeParse({
      displayName: "A",
      gameId: "mobile_legends",
      gameName: "Mobile Legends",
      playerIdentifier: "123"
    }).success,
    false
  );
  assert.equal(
    gameLibraryInput.safeParse({
      gameId: "valorant",
      gameTitle: "VALORANT",
      genre: "Tactical FPS",
      platform: "PC",
      playerIdentifier: "Bataa#MN",
      status: "playing"
    }).success,
    true
  );
  assert.equal(
    gameLibraryInput.safeParse({
      gameId: "valorant",
      gameTitle: "VALORANT",
      genre: "FPS",
      platform: "UnknownOS"
    }).success,
    false
  );
});

test("validates manual stats and steam sync inputs", () => {
  assert.equal(
    manualStatsInput.safeParse({
      gameId: "valorant",
      gameTitle: "VALORANT",
      hoursPlayed: 120.5,
      matchesPlayed: 200,
      wins: 110,
      rankLabel: "Diamond I",
      customMetrics: { "K/D": "1.35" }
    }).success,
    true
  );
  assert.equal(
    steamSyncInput.safeParse({ gameId: "cs2", steamId: "76561198000000000" }).success,
    true
  );
  assert.equal(
    steamSyncInput.safeParse({ gameId: "valorant", steamId: "76561198000000000" }).success,
    false
  );
});
