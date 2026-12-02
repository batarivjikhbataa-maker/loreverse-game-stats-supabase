import express from "express";
import { z } from "zod";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";
import { isOwnedGameAssetUrl } from "../validation.js";

const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/);
const socialLinksSchema = z.object({
  discord: z.string().trim().max(120).optional().default(""),
  youtube: z.string().trim().max(300).optional().default(""),
  twitch: z.string().trim().max(300).optional().default(""),
  steam: z.string().trim().max(300).optional().default("")
}).strict();

const profileSchema = z.object({
  username: z.union([usernameSchema, z.literal("")]).nullable().optional(),
  displayName: z.string().trim().min(2).max(60),
  avatarUrl: z.string().trim().max(1000).default(""),
  bio: z.string().trim().max(400).default(""),
  country: z.string().trim().max(80).default(""),
  playerType: z.enum(["casual", "competitive", "collector", "creator"]).default("casual"),
  favoriteGameIds: z.array(z.string().trim().min(1).max(60)).max(3).default([]),
  platforms: z.array(z.enum(["pc", "mobile", "console"])).max(3).default([]),
  socialLinks: socialLinksSchema.default({ discord: "", youtube: "", twitch: "", steam: "" }),
  isPublic: z.boolean().default(true)
}).strict();

function mapUserProfile(row: Record<string, unknown>) {
  return {
    userId: row.user_id,
    username: row.username ?? "",
    displayName: row.display_name ?? "",
    avatarUrl: row.avatar_url ?? "",
    bio: row.bio ?? "",
    country: row.country ?? "",
    playerType: row.player_type ?? "casual",
    favoriteGameIds: row.favorite_game_ids ?? [],
    platforms: row.platforms ?? [],
    socialLinks: row.social_links ?? {},
    isPublic: Boolean(row.is_public),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function createUserProfilesRouter(provider: SupabaseProvider) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/me", requireAuth, async (req, res, next) => {
    try {
      const { data, error } = await req.userDb!
        .from("user_profiles").select("*").eq("user_id", req.authUser!.id).maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      res.json({ profile: data ? mapUserProfile(data) : null });
    } catch (error) { next(error); }
  });

  router.put("/me", requireAuth, async (req, res, next) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({
      error: "Үндсэн профайлын мэдээлэл буруу байна",
      details: parsed.error.flatten()
    });
    const v = parsed.data;
    const supabaseUrl = provider.getPublicConfig().supabaseUrl;
    if (v.avatarUrl && !isOwnedGameAssetUrl(v.avatarUrl, req.authUser!.id, supabaseUrl)) {
      return res.status(403).json({ error: "Зөвхөн өөрийн байршуулсан профайл зургийг ашиглах боломжтой." });
    }
    for (const value of [v.socialLinks.youtube, v.socialLinks.twitch, v.socialLinks.steam]) {
      if (value && !/^https:\/\//i.test(value)) return res.status(400).json({ error: "Нийгмийн холбоос HTTPS хаяг байх ёстой." });
    }
    try {
      const row = {
        user_id: req.authUser!.id,
        username: v.username || null,
        display_name: v.displayName,
        avatar_url: v.avatarUrl,
        bio: v.bio,
        country: v.country,
        player_type: v.playerType,
        favorite_game_ids: v.favoriteGameIds,
        platforms: v.platforms,
        social_links: v.socialLinks,
        is_public: v.isPublic,
        updated_at: new Date().toISOString()
      };
      const { data, error } = await req.userDb!
        .from("user_profiles").upsert(row, { onConflict: "user_id" }).select("*").single();
      if (error) {
        if (error.code === "23505") return res.status(409).json({ error: "Энэ username аль хэдийн ашиглагдаж байна." });
        return res.status(400).json({ error: error.message });
      }
      res.json({ profile: mapUserProfile(data) });
    } catch (error) { next(error); }
  });

  router.get("/:username", async (req, res, next) => {
    const parsed = usernameSchema.safeParse(req.params.username);
    if (!parsed.success) return res.status(404).json({ error: "Профайл олдсонгүй" });
    try {
      const { data, error } = await provider.createAnonClient()
        .from("user_profiles")
        .select("username,display_name,avatar_url,bio,country,player_type,favorite_game_ids,platforms,social_links,created_at")
        .eq("username", parsed.data).eq("is_public", true).maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Нийтийн профайл олдсонгүй" });
      res.json({ profile: mapUserProfile({ ...data, is_public: true }) });
    } catch (error) { next(error); }
  });

  return router;
}
