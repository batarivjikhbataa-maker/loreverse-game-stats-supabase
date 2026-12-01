import express from "express";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { SupabaseProvider } from "../supabase.js";
import { extractBearerToken, makeRequireSupabaseAuth } from "../supabase.js";
import {
  gameIds,
  isOwnedGameAssetUrl,
  listingInput,
  listingUpdateInput,
  reportInput,
  uuidSchema
} from "../validation.js";

function mapListing(row: Record<string, unknown>) {
  return {
    id: row.id,
    sellerUserId: row.seller_user_id,
    gameId: row.game_id,
    title: row.title,
    description: row.description,
    priceMnt: Number(row.price_mnt),
    accountLevel: row.account_level ?? "",
    serverRegion: row.server_region ?? "",
    images: Array.isArray(row.images) ? row.images : [],
    contactNote: row.contact_note ?? "",
    status: row.status,
    rejectionReason: row.rejection_reason ?? "",
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function getConfiguredMarketplaceAdminUserId(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = (env.MARKETPLACE_ADMIN_USER_ID || "").trim();
  const parsed = uuidSchema.safeParse(raw);
  return parsed.success ? parsed.data.toLowerCase() : null;
}

export function isMarketplaceAdminConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getConfiguredMarketplaceAdminUserId(env) !== null;
}

const FORBIDDEN_SELLER_MODERATION_KEYS = [
  "reviewed_by",
  "reviewedBy",
  "reviewed_at",
  "reviewedAt",
  "rejection_reason",
  "rejectionReason"
];

function hasForbiddenSellerModerationInput(body: unknown, allowPendingOrUserStatus = false): boolean {
  if (!body || typeof body !== "object") return false;
  const record = body as Record<string, unknown>;
  for (const key of FORBIDDEN_SELLER_MODERATION_KEYS) {
    if (key in record && record[key] !== undefined) return true;
  }
  if ("status" in record && record.status !== undefined) {
    if (!allowPendingOrUserStatus) return true;
    if (record.status !== "removed" && record.status !== "sold") return true;
  }
  return false;
}

export function createMarketplaceRouter(provider: SupabaseProvider) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  const requireMarketplaceAdmin: express.RequestHandler = async (req, res, next) => {
    const adminUid = getConfiguredMarketplaceAdminUserId();
    if (!adminUid) {
      return res.status(503).json({
        error: "Админы эрх тохируулагдаагүй байна (MARKETPLACE_ADMIN_USER_ID)."
      });
    }
    if (!provider.isConfigured()) {
      return res.status(503).json({
        error: "Supabase Auth тохируулагдаагүй байна."
      });
    }
    if (!provider.isAdminConfigured()) {
      return res.status(503).json({
        error: "Серверт SUPABASE_SERVICE_ROLE_KEY тохируулагдаагүй байна"
      });
    }
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        error: "Админ хэсэгт хандахын тулд Supabase Auth бүртгэлээрээ нэвтэрнэ үү"
      });
    }
    try {
      const user = await provider.verifyAccessToken(token);
      if (!user) {
        return res.status(401).json({
          error: "Нэвтрэлтийн хугацаа дууссан эсвэл хүчингүй JWT токен байна"
        });
      }
      const userIdBuf = Buffer.from(user.id.trim().toLowerCase(), "utf8");
      const adminUidBuf = Buffer.from(adminUid, "utf8");
      if (userIdBuf.length !== adminUidBuf.length || !timingSafeEqual(userIdBuf, adminUidBuf)) {
        return res.status(403).json({ error: "Админы эрх шаардлагатай" });
      }
      req.authUser = user;
      next();
    } catch {
      return res.status(401).json({ error: "Хэрэглэгчийг баталгаажуулж чадсангүй" });
    }
  };

  // Public active listings from isolated game_marketplace_listings table
  router.get("/listings", async (req, res, next) => {
    if (!provider.isConfigured()) {
      return res.json({ listings: [], total: 0, page: 1, pageSize: 24, supabaseConfigured: false });
    }
    const game = typeof req.query.game === "string" && gameIds.has(req.query.game) ? req.query.game : null;
    const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const rawMin = req.query.minPrice;
    const rawMax = req.query.maxPrice;
    const min = typeof rawMin === "string" && rawMin.trim() !== "" ? Number(rawMin) : 0;
    const max = typeof rawMax === "string" && rawMax.trim() !== "" ? Number(rawMax) : 500000000;
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < 0 || min > 500000000 || max > 500000000 || min > max) {
      return res.status(400).json({ error: "Үнийн хүрээ буруу байна" });
    }
    const rawPage = typeof req.query.page === "string" ? Number(req.query.page) : 1;
    if (!Number.isInteger(rawPage) || rawPage < 1 || rawPage > 10000) {
      return res.status(400).json({ error: "Хуудасны дугаар буруу байна" });
    }
    const page = rawPage;
    const limit = 24;
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    try {
      const anon = provider.createAnonClient();
      let query = anon
        .from("game_marketplace_listings")
        .select("*", { count: "exact" })
        .eq("status", "active")
        .gte("price_mnt", min)
        .lte("price_mnt", max)
        .order("created_at", { ascending: false })
        .range(from, to);

      if (game) query = query.eq("game_id", game);
      if (search) {
        const sanitized = search.replace(/[,()]/g, " ").trim();
        if (sanitized) query = query.or(`title.ilike.%${sanitized}%,description.ilike.%${sanitized}%`);
      }

      const { data, count, error } = await query;
      if (error) return res.status(400).json({ error: error.message });
      res.json({
        listings: (data ?? []).map(mapListing),
        total: count ?? 0,
        page,
        pageSize: limit
      });
    } catch (e) {
      next(e);
    }
  });

  // Current user's listings (requires Supabase Auth)
  router.get("/mine", requireAuth, async (req, res, next) => {
    try {
      const { data, error } = await req.userDb!
        .from("game_marketplace_listings")
        .select("*")
        .eq("seller_user_id", req.authUser!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) return res.status(400).json({ error: error.message });
      res.json({ listings: (data ?? []).map(mapListing) });
    } catch (e) {
      next(e);
    }
  });

  // Create listing bound to Supabase auth.uid()
  router.post("/listings", requireAuth, async (req, res, next) => {
    if (hasForbiddenSellerModerationInput(req.body, false)) {
      return res.status(403).json({ error: "Зөвхөн админ шалгалтын төлөв болон талбаруудыг өөрчлөх эрхтэй" });
    }
    const parsed = listingInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Зарын мэдээлэл буруу байна", details: parsed.error.flatten() });
    }
    const v = parsed.data;
    const supabaseUrl = provider.getPublicConfig().supabaseUrl;
    if (v.images.some(url => !isOwnedGameAssetUrl(url, req.authUser!.id, supabaseUrl))) {
      return res.status(403).json({ error: "Зөвхөн өөрийн байршуулсан зургийн файлыг ашиглах боломжтой." });
    }
    try {
      const { data, error } = await req.userDb!
        .from("game_marketplace_listings")
        .insert({
          seller_user_id: req.authUser!.id,
          game_id: v.gameId,
          title: v.title,
          description: v.description,
          price_mnt: v.priceMnt,
          account_level: v.accountLevel,
          server_region: v.serverRegion,
          images: v.images,
          contact_note: v.contactNote,
          status: "pending"
        })
        .select("*")
        .single();
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({
        listing: mapListing(data),
        message: "Зар админы шалгалтад орлоо. Баталгаажсаны дараа нийтлэгдэнэ."
      });
    } catch (e) {
      next(e);
    }
  });

  // Edit own listing
  router.patch("/listings/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Зарын ID буруу байна" });
    if (hasForbiddenSellerModerationInput(req.body, true)) {
      return res.status(403).json({ error: "Зөвхөн админ шалгалтын төлөв болон талбаруудыг өөрчлөх эрхтэй" });
    }
    const parsed = listingUpdateInput.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Зарын шинэчлэх мэдээлэл буруу байна", details: parsed.error.flatten() });
    }
    const v = parsed.data;
    const supabaseUrl = provider.getPublicConfig().supabaseUrl;
    if (v.images && v.images.some(url => !isOwnedGameAssetUrl(url, req.authUser!.id, supabaseUrl))) {
      return res.status(403).json({ error: "Зөвхөн өөрийн байршуулсан зургийн файлыг ашиглах боломжтой." });
    }
    const patch: Record<string, unknown> = {};
    let hasContentEdit = false;
    if (v.gameId !== undefined) { patch.game_id = v.gameId; hasContentEdit = true; }
    if (v.title !== undefined) { patch.title = v.title; hasContentEdit = true; }
    if (v.description !== undefined) { patch.description = v.description; hasContentEdit = true; }
    if (v.priceMnt !== undefined) { patch.price_mnt = v.priceMnt; hasContentEdit = true; }
    if (v.accountLevel !== undefined) { patch.account_level = v.accountLevel; hasContentEdit = true; }
    if (v.serverRegion !== undefined) { patch.server_region = v.serverRegion; hasContentEdit = true; }
    if (v.images !== undefined) { patch.images = v.images; hasContentEdit = true; }
    if (v.contactNote !== undefined) { patch.contact_note = v.contactNote; hasContentEdit = true; }
    if (v.status !== undefined) patch.status = v.status;

    // Reset status to pending on content edit; DB trigger clears reviewed_by/reviewed_at/rejection_reason
    if (hasContentEdit && v.status !== "removed" && v.status !== "sold") {
      patch.status = "pending";
    }

    try {
      if (v.status === "sold") {
        const { data: existing, error: fetchErr } = await req.userDb!
          .from("game_marketplace_listings")
          .select("status")
          .eq("id", idCheck.data)
          .eq("seller_user_id", req.authUser!.id)
          .maybeSingle();
        if (fetchErr) return res.status(400).json({ error: fetchErr.message });
        if (!existing) return res.status(404).json({ error: "Зар олдсонгүй эсвэл засах эрхгүй байна" });
        if ((existing as Record<string, unknown>).status !== "active") {
          return res.status(400).json({ error: "Зөвхөн идэвхтэй зарыг зарагдсан төлөвт шилжүүлнэ" });
        }
      }

      const { data, error } = await req.userDb!
        .from("game_marketplace_listings")
        .update(patch)
        .eq("id", idCheck.data)
        .eq("seller_user_id", req.authUser!.id)
        .select("*")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Зар олдсонгүй эсвэл засах эрхгүй байна" });
      res.json({ listing: mapListing(data) });
    } catch (e) {
      next(e);
    }
  });

  // Delete own listing
  router.delete("/listings/:id", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Зарын ID буруу байна" });
    try {
      const { data, error } = await req.userDb!
        .from("game_marketplace_listings")
        .delete()
        .eq("id", idCheck.data)
        .eq("seller_user_id", req.authUser!.id)
        .select("id")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Зар олдсонгүй эсвэл устгах эрхгүй байна" });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  // Report active listing (requires Supabase Auth)
  router.post("/listings/:id/report", requireAuth, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Зарын ID буруу байна" });
    const parsed = reportInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Мэдээлэх шалтгаан оруулна уу" });
    try {
      const { data: exists, error: existsErr } = await req.userDb!
        .from("game_marketplace_listings")
        .select("id")
        .eq("id", idCheck.data)
        .eq("status", "active")
        .maybeSingle();
      if (existsErr) return res.status(400).json({ error: existsErr.message });
      if (!exists) return res.status(404).json({ error: "Идэвхтэй зар олдсонгүй" });

      const { error } = await req.userDb!
        .from("game_marketplace_reports")
        .insert({
          listing_id: idCheck.data,
          reporter_user_id: req.authUser!.id,
          reason: parsed.data.reason
        });
      if (error) return res.status(400).json({ error: error.message });
      res.status(201).json({ message: "Мэдээллийг хүлээн авлаа" });
    } catch (e) {
      next(e);
    }
  });

  // Admin: view pending listings (requires verified Supabase JWT matching MARKETPLACE_ADMIN_USER_ID)
  router.get("/admin/listings", requireMarketplaceAdmin, async (_req, res, next) => {
    const adminDb = provider.createAdminClient();
    if (!adminDb) {
      return res.status(503).json({ error: "Серверт SUPABASE_SERVICE_ROLE_KEY тохируулагдаагүй байна" });
    }
    try {
      const { data: listings, error } = await adminDb
        .from("game_marketplace_listings")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(100);
      if (error) return res.status(400).json({ error: error.message });

      const ids = (listings ?? []).map((x: Record<string, unknown>) => String(x.id));
      let reportsByListing = new Map<string, string[]>();
      if (ids.length) {
        const { data: reportRows } = await adminDb
          .from("game_marketplace_reports")
          .select("listing_id, reason")
          .in("listing_id", ids);
        for (const r of reportRows ?? []) {
          const lid = String((r as Record<string, unknown>).listing_id);
          const arr = reportsByListing.get(lid) ?? [];
          arr.push(String((r as Record<string, unknown>).reason));
          reportsByListing.set(lid, arr);
        }
      }

      res.json({
        listings: (listings ?? []).map((row: Record<string, unknown>) => {
          const reasons = reportsByListing.get(String(row.id)) ?? [];
          return {
            ...mapListing(row),
            reportCount: reasons.length,
            reportReasons: reasons.join(" | ")
          };
        })
      });
    } catch (e) {
      next(e);
    }
  });

  // Admin: approve or reject pending listing (requires verified Supabase JWT matching MARKETPLACE_ADMIN_USER_ID)
  router.patch("/admin/listings/:id", requireMarketplaceAdmin, async (req, res, next) => {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) return res.status(400).json({ error: "Зарын ID буруу байна" });
    const adminUid = getConfiguredMarketplaceAdminUserId();
    if (!adminUid) {
      return res.status(503).json({ error: "Админы эрх тохируулагдаагүй байна (MARKETPLACE_ADMIN_USER_ID)." });
    }
    const adminDb = provider.createAdminClient();
    if (!adminDb) {
      return res.status(503).json({ error: "Серверт SUPABASE_SERVICE_ROLE_KEY тохируулагдаагүй байна" });
    }
    const parsed = z
      .object({
        status: z.enum(["active", "rejected"]),
        rejectionReason: z.string().trim().max(300).optional().default("")
      })
      .safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Төлөв буруу байна" });

    try {
      const { data, error } = await adminDb
        .from("game_marketplace_listings")
        .update({
          status: parsed.data.status,
          rejection_reason: parsed.data.status === "rejected" ? parsed.data.rejectionReason : "",
          reviewed_by: adminUid,
          reviewed_at: new Date().toISOString()
        })
        .eq("id", idCheck.data)
        .eq("status", "pending")
        .select("*")
        .maybeSingle();
      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.status(404).json({ error: "Хүлээгдэж буй зар олдсонгүй" });
      res.json({ listing: mapListing(data) });
    } catch (e) {
      next(e);
    }
  });

  return router;
}
