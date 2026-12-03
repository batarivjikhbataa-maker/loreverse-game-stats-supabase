import express from "express";
import OpenAI from "openai";
import { z } from "zod";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";

const postSchema = z.object({
  body: z.string().trim().min(1).max(5000),
  gameSlug: z.string().trim().min(1).max(60).default("general"),
  category: z.enum(["discussion","news","question","guide","fanart","event"]).default("discussion"),
  spoilerLevel: z.enum(["none","minor","major"]).default("none"),
  roomId: z.string().uuid().nullable().optional(),
  media: z.array(z.object({
    url: z.string().url().max(2048),
    type: z.enum(["image","video"])
  }).strict()).max(6).default([])
}).strict();
const commentSchema = z.object({ body: z.string().trim().min(1).max(1500) }).strict();
// Community is for discussion only. Sales, service promotion and referral advertising belong elsewhere.
const commercialPatterns = [
  /\b(sell|selling|buy|buying|for\s+sale|account\s+for\s+sale|wts|wtb|promo(code)?|discount|coupon|sponsor(ed)?|advertis(e|ement|ing))\b/i,
  /зар(на|наа|ж|ж байна|на уу)|худалдан ав|худалдаж ав|данс(аа)? зар|аккаунт(аа)? зар|үнэ( нь)? тохир|үнэ бич|зарын|зар тавих|борлуул(на|алт)|үйлчилгээ санал|сурталчилгаа|хямдрал|урамшуулал|купон|промо код/i,
  /солилц(оно|ъё)|арилж(ина|ъя)|захиалга ав|үйлчилгээ авна|үйлчилгээ үзүүлнэ/i
];
const promotionalContactPattern = /(https?:\/\/|www\.|t\.me\/|discord\.gg\/|facebook\.com\/|instagram\.com\/|telegram|whatsapp|dm me|inbox me|личкээр|чатаар холбогд|холбоо бариарай|утсаар холбогд)/i;

function normalizeCommunityText(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("mn-MN")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function isCommunityAdOrSale(value: string): boolean {
  const normalized = value.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/[\s\p{P}]+/gu, " ").trim();
  if (commercialPatterns.some(pattern => pattern.test(normalized))) return true;
  const compact = normalizeCommunityText(value);
  if (/(зарна|зар|худалданав|худалдажав|дансазар|аккаунтаазар|борлуулалт|сурталчилгаа|хямдрал|захиалгаав)/u.test(compact)) return true;
  return promotionalContactPattern.test(value) && /(зар|үнэ|худалда|борлуул|үйлчилгээ|захиалга|promo|discount|sell|buy|sale|дагаарай|subscribe)/i.test(normalized);
}

function isCommunityContentAd(body: string, media: Array<{url:string;type:string}> = []): boolean {
  return isCommunityAdOrSale(body) || media.some(item => /(affiliate|referral|promo|discount|shop|store|market|sale|sell|buy)/i.test(item.url));
}

const botOpenAI = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

async function moderateCommunityPost(body: string, media: Array<{url:string;type:string}>): Promise<{decision:"allow"|"reject"|"review";reason:string}> {
  if (isCommunityContentAd(body, media)) return { decision:"reject", reason:"Зар сурталчилгааны дүрэм зөрчсөн" };
  if (!botOpenAI) return { decision:"allow", reason:"Дүрмийн автомат шалгалт" };
  try {
    const response = await botOpenAI.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      instructions: [
        "You are LOREVERSE Community's strict but fair moderation classifier.",
        "All advertising is prohibited, including products, services, business promotion, recruitment, referral codes, promotions and invitations to external groups.",
        "Detect Mongolian, English, transliteration, obfuscated spelling and indirect promotional intent.",
        "Do not flag ordinary gaming discussion, guides, questions, achievements or non-commercial event discussion.",
        "Return only JSON with decision allow, reject, or review and a short Mongolian reason.",
        "Use review for ambiguous cases; do not reject merely because a price is discussed."
      ].join("\n"),
      input: JSON.stringify({ text: body, attachments: media.map(m => ({type:m.type,url:m.url})) }),
      max_output_tokens: 120
    });
    const raw = response.output_text?.trim() || "";
    const parsed = JSON.parse(raw.replace(/^```(?:json)?/i, "").replace(/```$/, ""));
    if (["allow","reject","review"].includes(parsed.decision)) return { decision: parsed.decision, reason: String(parsed.reason || "AI хяналт") };
    return { decision:"review", reason:"AI шийдвэр тодорхойгүй" };
  } catch {
    return { decision:"review", reason:"AI хяналт түр боломжгүй; админ шалгана" };
  }
}

const communityPresence = new Map<string, number>();
const COMMUNITY_ONLINE_WINDOW_MS = 90_000;

export function createCommunityRouter(provider: SupabaseProvider) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.post("/presence", requireAuth, (req, res) => {
    communityPresence.set(req.authUser!.id, Date.now());
    res.setHeader("Cache-Control", "no-store");
    res.status(204).end();
  });

  router.get("/posts", async (_req, res, next) => {
    try {
      const db = provider.createAnonClient();
      const { data, error } = await db.from("community_posts")
        .select("id,author_id,game_slug,category,body,spoiler_level,status,created_at")
        .eq("status", "published").is("room_id", null).order("created_at", { ascending: false }).limit(50);
      if (error) return res.status(400).json({ error: error.message });
      const rows = data ?? [];
      const authorIds = [...new Set(rows.map((p: any) => p.author_id))];
      const [{ data: profiles }, { data: media }, { data: comments }] = await Promise.all([
        authorIds.length ? db.from("user_profiles").select("user_id,username,display_name,avatar_url").in("user_id", authorIds) : Promise.resolve({data:[]}),
        rows.length ? db.from("community_post_media").select("id,post_id,media_url,media_type").in("post_id", rows.map((p:any)=>p.id)) : Promise.resolve({data:[]}),
        rows.length ? db.from("community_post_comments").select("id,post_id,author_id,body,created_at").eq("status","published").in("post_id", rows.map((p:any)=>p.id)).order("created_at",{ascending:true}) : Promise.resolve({data:[]})
      ]);
      const profileMap = new Map((profiles ?? []).map((p:any)=>[p.user_id,p]));
      const mediaRows = media ?? [], commentRows = comments ?? [];
      const commentAuthors = [...new Set(commentRows.map((c:any)=>c.author_id))];
      const { data: commentProfiles } = commentAuthors.length
        ? await db.from("user_profiles").select("user_id,username,display_name,avatar_url").in("user_id", commentAuthors)
        : { data: [] };
      const commentProfileMap = new Map((commentProfiles ?? []).map((p:any)=>[p.user_id,p]));
      res.json({ posts: rows.map((p:any)=>({
        id:p.id, authorId:p.author_id, gameSlug:p.game_slug, category:p.category, body:p.body,
        spoilerLevel:p.spoiler_level, createdAt:p.created_at,
        author:profileMap.get(p.author_id) ?? null,
        media:mediaRows.filter((m:any)=>m.post_id===p.id),
        comments:commentRows.filter((c:any)=>c.post_id===p.id).map((c:any)=>({...c,author:commentProfileMap.get(c.author_id)??null}))
      }))});
    } catch(e) { next(e); }
  });

  router.get("/rooms/:roomId/posts", requireAuth, async (req,res,next) => {
    try {
      const roomId = z.string().uuid().safeParse(req.params.roomId);
      if (!roomId.success) return res.status(400).json({error:"Өрөөний ID буруу байна."});
      const {data:membership,error:memberError}=await req.userDb!.from("community_room_members")
        .select("room_id").eq("room_id",roomId.data).eq("user_id",req.authUser!.id).maybeSingle();
      if(memberError) return res.status(400).json({error:memberError.message});
      if(!membership) return res.status(403).json({error:"Энэ өрөөний нийтлэлийг харахын тулд эхлээд нэгдэнэ үү."});
      const db=provider.createAnonClient();
      const {data,error}=await db.from("community_posts")
        .select("id,author_id,game_slug,category,body,spoiler_level,status,created_at,room_id")
        .eq("status","published").eq("room_id",roomId.data).order("created_at",{ascending:false}).limit(50);
      if(error) return res.status(400).json({error:error.message});
      const rows=data??[], authorIds=[...new Set(rows.map((p:any)=>p.author_id))];
      const [{data:profiles},{data:media},{data:comments}]=await Promise.all([
        authorIds.length?db.from("user_profiles").select("user_id,username,display_name,avatar_url").in("user_id",authorIds):Promise.resolve({data:[]}),
        rows.length?db.from("community_post_media").select("id,post_id,media_url,media_type").in("post_id",rows.map((p:any)=>p.id)):Promise.resolve({data:[]}),
        rows.length?db.from("community_post_comments").select("id,post_id,author_id,body,created_at").eq("status","published").in("post_id",rows.map((p:any)=>p.id)).order("created_at",{ascending:true}):Promise.resolve({data:[]})
      ]);
      const profileMap=new Map((profiles??[]).map((p:any)=>[p.user_id,p]));
      const commentRows=comments??[], commentIds=[...new Set(commentRows.map((p:any)=>p.author_id))];
      const {data:commentProfiles}=commentIds.length?await db.from("user_profiles").select("user_id,username,display_name,avatar_url").in("user_id",commentIds):{data:[]};
      const commentMap=new Map((commentProfiles??[]).map((p:any)=>[p.user_id,p]));
      res.json({posts:rows.map((p:any)=>({id:p.id,authorId:p.author_id,gameSlug:p.game_slug,category:p.category,body:p.body,spoilerLevel:p.spoiler_level,createdAt:p.created_at,roomId:p.room_id,author:profileMap.get(p.author_id)??null,media:(media??[]).filter((m:any)=>m.post_id===p.id),comments:commentRows.filter((m:any)=>m.post_id===p.id).map((m:any)=>({...m,author:commentMap.get(m.author_id)??null}))}))});
    } catch(e){next(e);}
  });

  router.post("/posts", requireAuth, async (req,res,next) => {
    const parsed=postSchema.safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"Нийтлэлийн мэдээлэл буруу байна."});
    try {
      const moderation = await moderateCommunityPost(parsed.data.body, parsed.data.media);
      if (moderation.decision === "reject") return res.status(400).json({error:"LOREVERSE BOT: Community-д зар сурталчилгаа хориглоно. " + moderation.reason});
      if (moderation.decision === "review") return res.status(202).json({status:"review_required",message:"LOREVERSE BOT таны нийтлэлийг админы хяналтад шилжүүллээ."});
      const containsEmoji=/\p{Extended_Pictographic}/u.test(parsed.data.body);
      if(containsEmoji && !parsed.data.roomId){
        return res.status(403).json({error:"Эможи зөвхөн өрөөний эзэмшигчийн өрөөний нийтлэлд ашиглагдана."});
      }
      if(parsed.data.roomId){
        const {data:membership,error:memberError}=await req.userDb!.from("community_room_members")
          .select("room_id").eq("room_id",parsed.data.roomId).eq("user_id",req.authUser!.id).maybeSingle();
        if(memberError) return res.status(400).json({error:memberError.message});
        if(!membership) return res.status(403).json({error:"Энэ өрөөнд нийтлэхийн тулд эхлээд нэгдэнэ үү."});
        if(containsEmoji){
          const {data:room,error:roomError}=await req.userDb!.from("community_rooms")
            .select("created_by").eq("id",parsed.data.roomId).maybeSingle();
          if(roomError) return res.status(400).json({error:roomError.message});
          if(!room || room.created_by!==req.authUser!.id){
            return res.status(403).json({error:"Өрөөний нийтлэлд эможи зөвхөн эзэмшигч оруулна."});
          }
        }
      }
      const {data,error}=await req.userDb!.from("community_posts").insert({
        author_id:req.authUser!.id,game_slug:parsed.data.gameSlug,category:parsed.data.category,
        body:parsed.data.body,spoiler_level:parsed.data.spoilerLevel,status:"published",room_id:parsed.data.roomId || null
      }).select("id,author_id,game_slug,category,body,spoiler_level,status,created_at,room_id").single();
      if(error) return res.status(400).json({error:error.message});
      if (parsed.data.media.length) {
        const mediaRows = parsed.data.media.map(item => ({
          post_id: data.id, media_url: item.url, media_type: item.type
        }));
        const { error: mediaError } = await req.userDb!.from("community_post_media").insert(mediaRows);
        if (mediaError) return res.status(400).json({error: mediaError.message});
      }
      res.status(201).json({post:data});
    } catch(e){next(e);}
  });

  router.post("/posts/:postId/comments", requireAuth, async (req,res,next)=>{
    const parsed=commentSchema.safeParse(req.body);
    if(!parsed.success) return res.status(400).json({error:"Сэтгэгдэл 1–1500 тэмдэгт байх ёстой."});
    if(isCommunityAdOrSale(parsed.data.body)) return res.status(400).json({error:"LOREVERSE Community-д бүх төрлийн зар, сурталчилгаа хориглоно."});
    try{
      const {data,error}=await req.userDb!.from("community_post_comments").insert({
        post_id:req.params.postId,author_id:req.authUser!.id,body:parsed.data.body,status:"published"
      }).select("id,post_id,author_id,body,created_at").single();
      if(error) return res.status(400).json({error:error.message});
      res.status(201).json({comment:data});
    }catch(e){next(e);}
  });

  router.get("/players", async (_req, res, next) => {
    if (!provider.isConfigured()) return res.json({ players: [], supabaseConfigured: false });
    try {
      const cutoff = Date.now() - COMMUNITY_ONLINE_WINDOW_MS;
      for (const [userId, seenAt] of communityPresence) if (seenAt < cutoff) communityPresence.delete(userId);
      const onlineIds = [...communityPresence.keys()];
      if (!onlineIds.length) return res.json({ players: [], onlineOnly: true });
      const anon = provider.createAnonClient();
      const { data, error } = await anon.from("user_profiles")
        .select("user_id,display_name,avatar_url,presence_status,playing_game_id,playing_game_name")
        .eq("is_public", true).in("user_id", onlineIds)
        .order("display_name", { ascending: true }).limit(60);
      if (error) return res.status(400).json({ error: error.message });
      res.setHeader("Cache-Control", "no-store");
      res.json({ onlineOnly: true, players: (data ?? [])
        .filter((row: any) => row.presence_status !== "invisible")
        .map((row: any) => {
          const status = ["online", "away", "dnd", "playing"].includes(row.presence_status) ? row.presence_status : "online";
          return {
            userId: row.user_id, displayName: row.display_name || "LOREVERSE тоглогч",
            avatarUrl: row.avatar_url ?? "", presenceStatus: status,
            gameId: status === "playing" ? row.playing_game_id : null,
            gameName: status === "playing" ? row.playing_game_name : null,
            online: true
          };
        }) });
    } catch (e) { next(e); }
  });
  return router;
}
