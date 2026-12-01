import express from "express";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";
import { gameLibraryInput, gameLibraryUpdateInput, uuidSchema } from "../validation.js";

function mapLibraryRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id,
    gameId: row.game_id,
    gameTitle: row.game_title,
    genre: row.genre,
    platform: row.platform,
    playerIdentifier: row.player_identifier ?? "",
    status: row.status,
    notes: row.notes ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function createLibraryRouter(provider: SupabaseProvider) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/", requireAuth, async (req, res, next) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const platform = typeof req.query.platform === "string" ? req.query.platform.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
    try {
      let query = req.userDb!
        .from("game_library")
        .select("*")
        .eq("user_id", req.authUser!.id)
        .order("created_at", { ascending: false })
        .limit(200);

      if (platform) query = query.eq("platform", platform);
      if (status) query = query.eq("status", status);
      if (q) {
        const sanitized = q.replace(/[,()]/g, " ").trim();
        if (sanitized) {
          query = query.or(
            `game_title.ilike.%${sanitized}%,genre.ilike.%${sanitized}%,player_identifier.ilike.%${sanitized}%`
          );
        }
      }

      const { data, error } = await query;
      if (error) return res.status(400).json({ error: error.message });
      res.json({ games: (data ?? []).map(mapLibraryRow) });
    } catch (e) {
      next(e);
    }
  });

  router.post("/", requireAuth, async (req, res, next) => {
    const parsed = gameLibraryInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Тоглоомын сангийн мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const v = parsed.data;
    try {
      const { data, error } = await req.userDb!
        .from("game_library")
        .insert({
          user_id: req.authUser!.id,
          game_id: v.gameId,
          game_title: v.gameTitle,
          genre: v.genre,
          platform: v.platform,
          player_identifier: v.playerIdentifier,
          status: v.status,
          notes: v.notes
        })
        .select("*")
        .single();
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({ game: mapLibraryRow(data) });
    } catch (e) {
      next(e);
    }
  });

  router.patch("/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Тоглоомын бүртгэлийн ID буруу байна" });
    const parsed = gameLibraryUpdateInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Шинэчлэх мэдээлэл буруу байна",
        details: parsed.error.flatten()
      });
    }
    const v = parsed.data;
    const patch: Record<string, unknown> = {};
    if (v.gameId !== undefined) patch.game_id = v.gameId;
    if (v.gameTitle !== undefined) patch.game_title = v.gameTitle;
    if (v.genre !== undefined) patch.genre = v.genre;
    if (v.platform !== undefined) patch.platform = v.platform;
    if (v.playerIdentifier !== undefined) patch.player_identifier = v.playerIdentifier;
    if (v.status !== undefined) patch.status = v.status;
    if (v.notes !== undefined) patch.notes = v.notes;

    try {
      const { data, error } = await req.userDb!
        .from("game_library")
        .update(patch)
        .eq("id", idCheck.data)
        .eq("user_id", req.authUser!.id)
        .select("*")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Тоглоом олдсонгүй эсвэл эрх хүрэхгүй байна" });
      res.json({ game: mapLibraryRow(data) });
    } catch (e) {
      next(e);
    }
  });

  router.delete("/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Тоглоомын бүртгэлийн ID буруу байна" });
    try {
      const { data, error } = await req.userDb!
        .from("game_library")
        .delete()
        .eq("id", idCheck.data)
        .eq("user_id", req.authUser!.id)
        .select("id")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Тоглоом олдсонгүй эсвэл устгах эрхгүй байна" });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
}
