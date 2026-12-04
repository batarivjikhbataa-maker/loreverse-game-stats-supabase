import { z } from "zod";

export interface GameCatalogEntry {
  id: string;
  name: string;
  genre: string;
  platforms: Array<"PC" | "Mobile" | "Console" | "Cross-Platform" | "Web">;
  officialApiProvider: "steam" | "riot" | null;
  hasOfficialApi: boolean;
  apiNote: string;
}

export const SUPPORTED_GAMES: GameCatalogEntry[] = [
  {
    id: "cs2",
    name: "Counter-Strike 2",
    genre: "FPS",
    platforms: ["PC"],
    officialApiProvider: "steam",
    hasOfficialApi: true,
    apiNote: "Steam Web API-аар баталгаажсан тоглосон цаг татах боломжтой (STEAM_API_KEY шаардлагатай)."
  },
  {
    id: "dota2",
    name: "Dota 2",
    genre: "MOBA",
    platforms: ["PC"],
    officialApiProvider: "steam",
    hasOfficialApi: true,
    apiNote: "Steam Web API-аар баталгаажсан тоглосон цаг татах боломжтой (STEAM_API_KEY шаардлагатай)."
  },
  {
    id: "pubg_mobile",
    name: "PUBG Mobile",
    genre: "Battle Royale",
    platforms: ["Mobile"],
    officialApiProvider: null,
    hasOfficialApi: false,
    apiNote: "Албан ёсны нээлттэй API байхгүй тул статистикийг өөрөө оруулна."
  },
  {
    id: "mobile_legends",
    name: "Mobile Legends: Bang Bang",
    genre: "MOBA",
    platforms: ["Mobile"],
    officialApiProvider: null,
    hasOfficialApi: false,
    apiNote: "Албан ёсны нээлттэй API байхгүй тул статистикийг өөрөө оруулна."
  },
  {
    id: "valorant",
    name: "VALORANT",
    genre: "Tactical FPS",
    platforms: ["PC", "Console"],
    officialApiProvider: null,
    hasOfficialApi: false,
    apiNote: "Нийтийн статистикийн API холбогдоогүй тул статистикийг өөрөө оруулна."
  },
  {
    id: "league_of_legends",
    name: "League of Legends",
    genre: "MOBA",
    platforms: ["PC"],
    officialApiProvider: "riot",
    hasOfficialApi: true,
    apiNote: "Riot Games API / Riot Sign On холболт хэрэгжүүлж байна. Production API Key болон RSO client шаардлагатай."
  },
  {
    id: "genshin_impact",
    name: "Genshin Impact",
    genre: "Action RPG",
    platforms: ["PC", "Mobile", "Console"],
    officialApiProvider: null,
    hasOfficialApi: false,
    apiNote: "Албан ёсны нээлттэй API байхгүй тул статистикийг өөрөө оруулна."
  },
  {
    id: "honkai_star_rail",
    name: "Honkai: Star Rail",
    genre: "RPG",
    platforms: ["PC", "Mobile", "Console"],
    officialApiProvider: null,
    hasOfficialApi: false,
    apiNote: "Албан ёсны нээлттэй API байхгүй тул статистикийг өөрөө оруулна."
  },
  {
    id: "free_fire",
    name: "Free Fire",
    genre: "Battle Royale",
    platforms: ["Mobile"],
    officialApiProvider: null,
    hasOfficialApi: false,
    apiNote: "Албан ёсны нээлттэй API байхгүй тул статистикийг өөрөө оруулна."
  },
  {
    id: "roblox",
    name: "Roblox",
    genre: "Sandbox",
    platforms: ["Cross-Platform"],
    officialApiProvider: null,
    hasOfficialApi: false,
    apiNote: "Албан ёсны тоглоомын статистик API байхгүй тул өөрөө оруулна."
  }
];

export const gameIds = new Set(SUPPORTED_GAMES.map(g => g.id));

const safeHttpsUrl = z
  .string()
  .trim()
  .url()
  .max(1000)
  .refine(v => {
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  }, "HTTPS холбоос байх ёстой");

export const uuidSchema = z.string().uuid("Хүчингүй ID байна");

export const gameProfileInput = z.object({
  displayName: z.string().trim().min(2, "Нэр дор хаяж 2 тэмдэгт байна").max(60),
  avatarUrl: z.union([z.literal(""), safeHttpsUrl]).optional().default(""),
  gameId: z.string().trim().min(1).max(60),
  gameName: z.string().trim().min(1, "Тоглоомын нэр оруулна уу").max(80),
  playerIdentifier: z.string().trim().min(1, "Тоглогчийн ID оруулна уу").max(80),
  levelRank: z.string().trim().max(60).optional().default(""),
  bio: z.string().trim().max(400).optional().default(""),
  isPublic: z.boolean().optional().default(true)
});

export const gameProfileUpdateInput = gameProfileInput.partial().refine(
  val => Object.keys(val).length > 0,
  "Шинэчлэх мэдээлэл оруулна уу"
);

export const gamePlatforms = ["PC", "Mobile", "Console", "Cross-Platform", "Web"] as const;
export const gameLibraryStatuses = ["playing", "completed", "paused", "wishlist"] as const;

export const gameLibraryInput = z.object({
  gameId: z.string().trim().min(1).max(60),
  gameTitle: z.string().trim().min(1, "Тоглоомын нэр шаардлагатай").max(100),
  genre: z.string().trim().min(1, "Төрөл шаардлагатай").max(50),
  platform: z.enum(gamePlatforms),
  playerIdentifier: z.string().trim().max(80).optional().default(""),
  status: z.enum(gameLibraryStatuses).optional().default("playing"),
  notes: z.string().trim().max(500).optional().default("")
});

export const gameLibraryUpdateInput = gameLibraryInput.partial().refine(
  val => Object.keys(val).length > 0,
  "Шинэчлэх мэдээлэл оруулна уу"
);

export const manualStatsInput = z.object({
  libraryEntryId: z.string().uuid().nullable().optional().default(null),
  gameId: z.string().trim().min(1).max(60),
  gameTitle: z.string().trim().min(1).max(100),
  hoursPlayed: z.number().min(0).max(100000).nullable().optional().default(null),
  matchesPlayed: z.number().int().min(0).max(1000000).nullable().optional().default(null),
  wins: z.number().int().min(0).max(1000000).nullable().optional().default(null),
  rankLabel: z.string().trim().max(60).optional().default(""),
  customMetrics: z
    .record(z.string().trim().min(1).max(40), z.union([z.string().max(80), z.number().finite()]))
    .optional()
    .default({})
});

export const steamSyncInput = z.object({
  gameId: z.enum(["cs2", "dota2", "steam"]),
  steamId: z.string().regex(/^\d{17}$/, "17 оронтой Steam ID64 оруулна уу").optional(),
  libraryEntryId: z.string().uuid().nullable().optional().default(null)
});

export const listingInput = z.object({
  gameId: z.string().refine(v => gameIds.has(v), "Тоглоом буруу байна"),
  title: z.string().trim().min(8, "Гарчиг дор хаяж 8 тэмдэгт байна").max(90),
  description: z.string().trim().min(30, "Тайлбар дор хаяж 30 тэмдэгт байна").max(3000),
  priceMnt: z.number().int().min(1000).max(500000000),
  accountLevel: z.string().trim().max(50).optional().default(""),
  serverRegion: z.string().trim().max(80).optional().default(""),
  images: z
    .array(safeHttpsUrl)
    .max(5)
    .optional()
    .default([]),
  contactNote: z.string().trim().max(200).optional().default("")
});

export const listingUpdateInput = z
  .object({
    gameId: z.string().refine(v => gameIds.has(v), "Тоглоом буруу байна").optional(),
    title: z.string().trim().min(8).max(90).optional(),
    description: z.string().trim().min(30).max(3000).optional(),
    priceMnt: z.number().int().min(1000).max(500000000).optional(),
    accountLevel: z.string().trim().max(50).optional(),
    serverRegion: z.string().trim().max(80).optional(),
    images: z.array(safeHttpsUrl).max(5).optional(),
    contactNote: z.string().trim().max(200).optional(),
    status: z.enum(["removed", "sold"]).optional()
  })
  .refine(val => Object.keys(val).length > 0, "Шинэчлэх мэдээлэл оруулна уу");

export const reportInput = z.object({
  reason: z.string().trim().min(5, "Шалтгаан дор хаяж 5 тэмдэгт байна").max(500)
});

export const GAME_ASSETS_BUCKET = "game-assets";

// Ensures any URL pointing into our project's game-assets bucket stays scoped under the authenticated user's own folder
export function isOwnedGameAssetUrl(rawUrl: string, userId: string, supabaseOrigin: string): boolean {
  if (!rawUrl) return true;
  try {
    const parsed = new URL(rawUrl);
    const expectedOrigin = new URL(supabaseOrigin).origin;
    if (parsed.origin !== expectedOrigin) return true;
    const marker = `/storage/v1/object/public/${GAME_ASSETS_BUCKET}/`;
    const authMarker = `/storage/v1/object/authenticated/${GAME_ASSETS_BUCKET}/`;
    const prefix = parsed.pathname.startsWith(marker)
      ? marker
      : parsed.pathname.startsWith(authMarker)
        ? authMarker
        : null;
    if (!prefix) return true;
    const rest = parsed.pathname.slice(prefix.length);
    const firstSegment = rest.split("/")[0];
    return firstSegment === userId;
  } catch {
    return false;
  }
}
