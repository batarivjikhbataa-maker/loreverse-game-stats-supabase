import express from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { SupabaseProvider } from "../supabase.js";
import { makeRequireSupabaseAuth } from "../supabase.js";

const createRoomSchema = z.object({
  title: z.string().trim().min(3).max(60),
  description: z.string().trim().max(500).default(""),
  gameId: z.string().trim().min(1).max(60),
  gameName: z.string().trim().min(1).max(80),
  visibility: z.enum(["public","private"]).default("public"),
  maxMembers: z.number().int().min(2).max(20).default(4),
  voiceEnabled: z.boolean().default(true)
}).strict();
const messageSchema = z.object({ body: z.string().trim().max(1500).default(""), media: z.array(z.object({ url: z.string().url().max(2048), type: z.enum(["image","video"]) }).strict()).max(6).default([]) }).strict();
const emojiSchema = z.object({ name: z.string().trim().min(1).max(32), imageUrl: z.string().url().max(2048), storagePath: z.string().trim().min(1).max(512) }).strict();
const hashCode = (value: string) => createHash("sha256").update(value).digest("hex");
const inviteCode = () => randomBytes(5).toString("hex").toUpperCase();

export function createCommunityRoomsRouter(provider: SupabaseProvider) {
  const router = express.Router();
  const requireAuth = makeRequireSupabaseAuth(provider);

  router.get("/", requireAuth, async (req,res,next) => {
    try {
      const {data,error}=await req.userDb!.from("community_rooms")
        .select("id,title,description,game_id,game_name,visibility,max_members,status,voice_enabled,member_count,created_by,created_at,logo_url")
        .eq("status","open").order("created_at",{ascending:false}).limit(100);
      if(error) return res.status(400).json({error:error.message});
      const rooms=data??[];
      const ids=rooms.map((r:any)=>r.id);
      const {data:members}=ids.length
        ? await req.userDb!.from("community_room_members").select("room_id,user_id").in("room_id",ids).eq("user_id",req.authUser!.id)
        : {data:[]};
      const memberIds=new Set((members??[]).map((m:any)=>m.room_id));
      res.json({rooms:rooms.map((r:any)=>({...mapRoom(r),memberCount:Number(r.member_count??0),isMember:memberIds.has(r.id) || r.created_by===req.authUser!.id}))});
    } catch(e){next(e);}
  });

  router.get("/mine",requireAuth,async(req,res,next)=>{
    try{
      const {data,error}=await req.userDb!.from("community_room_members").select("room_id,role,joined_at").eq("user_id",req.authUser!.id).order("joined_at",{ascending:false}).limit(100);
      if(error)return res.status(400).json({error:error.message});
      const ids=(data??[]).map((m:any)=>m.room_id);
      const {data:rooms}=ids.length?await req.userDb!.from("community_rooms").select("id,title,description,game_id,game_name,visibility,max_members,status,voice_enabled,member_count,created_by,created_at").in("id",ids):{data:[]};
      const roleMap=new Map((data??[]).map((m:any)=>[m.room_id,m.role]));
      res.json({rooms:(rooms??[]).map((r:any)=>({...mapRoom(r),memberCount:Number(r.member_count??0),role:roleMap.get(r.id)}))});
    }catch(e){next(e);}
  });

  router.post("/",requireAuth,async(req,res,next)=>{
    const parsed=createRoomSchema.safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"Өрөөний мэдээллээ шалгана уу."});
    try{
      const code=parsed.data.visibility==="private"?inviteCode():null;
      const {data,error}=await req.userDb!.from("community_rooms").insert({
        title:parsed.data.title,description:parsed.data.description,game_id:parsed.data.gameId,
        game_name:parsed.data.gameName,visibility:parsed.data.visibility,
        invite_code_hash:code?hashCode(code):null,max_members:parsed.data.maxMembers,
        voice_enabled:parsed.data.voiceEnabled,created_by:req.authUser!.id
      }).select("id,title,description,game_id,game_name,visibility,max_members,status,voice_enabled,created_by,created_at,logo_url").single();
      if(error)return res.status(400).json({error:error.message});
      res.status(201).json({room:{...mapRoom(data),memberCount:1,isMember:true},inviteCode:code});
    }catch(e){next(e);}
  });


  router.patch("/:roomId",requireAuth,async(req,res,next)=>{
    const schema=z.object({
      title:z.string().trim().min(3).max(60),
      description:z.string().trim().max(500).default(""),
      gameId:z.string().trim().min(1).max(60),
      gameName:z.string().trim().min(1).max(80),
      visibility:z.enum(["public","private"]),
      maxMembers:z.number().int().min(2).max(20),
      logoUrl:z.string().url().max(2048).nullable().optional()
    }).strict();
    const parsed=schema.safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"Өрөөний мэдээллээ шалгана уу."});
    try{
      const patch:any={
        title:parsed.data.title,description:parsed.data.description,game_id:parsed.data.gameId,
        game_name:parsed.data.gameName,visibility:parsed.data.visibility,max_members:parsed.data.maxMembers,
        updated_at:new Date().toISOString()
      };
      if(parsed.data.logoUrl!==undefined)patch.logo_url=parsed.data.logoUrl;
      const {data,error}=await req.userDb!.from("community_rooms").update(patch)
        .eq("id",req.params.roomId).eq("created_by",req.authUser!.id)
        .select("id,title,description,game_id,game_name,visibility,max_members,status,voice_enabled,member_count,created_by,created_at,logo_url").maybeSingle();
      if(error)return res.status(400).json({error:error.message});
      if(!data)return res.status(404).json({error:"Өрөө олдсонгүй эсвэл та эзэмшигч биш байна."});
      res.json({room:{...mapRoom(data),isMember:true}});
    }catch(e){next(e);}
  });

  router.post("/:roomId/join",requireAuth,async(req,res,next)=>{
    const code=typeof req.body?.inviteCode==="string"?req.body.inviteCode.trim().toUpperCase().slice(0,40):"";
    try{
      const {data,error}=await req.userDb!.rpc("join_community_room",{p_room_id:req.params.roomId,p_invite_code_hash:code?hashCode(code):null});
      if(error)return res.status(400).json({error:error.message});
      res.json({result:data});
    }catch(e){next(e);}
  });

  router.post("/:roomId/leave",requireAuth,async(req,res,next)=>{
    try{
      const {data,error}=await req.userDb!.from("community_room_members").delete()
        .eq("room_id",req.params.roomId).eq("user_id",req.authUser!.id).select("room_id").maybeSingle();
      if(error)return res.status(400).json({error:error.message});
      if(!data)return res.status(400).json({error:"Өрөөнөөс гарах боломжгүй. Өрөөний эзэн өрөөг хаах эсвэл эзэмшлийг шилжүүлнэ."});
      res.json({left:true});
    }catch(e){next(e);}
  });


  router.get("/:roomId/members",requireAuth,async(req,res,next)=>{
    try{
      const {data:room,error:roomError}=await req.userDb!.from("community_rooms").select("id,created_by").eq("id",req.params.roomId).maybeSingle();
      if(roomError)return res.status(400).json({error:roomError.message});
      if(!room)return res.status(404).json({error:"Өрөө олдсонгүй."});
      const {data:members,error}=await req.userDb!.from("community_room_members")
        .select("room_id,user_id,role,joined_at").eq("room_id",req.params.roomId).order("joined_at",{ascending:true});
      if(error)return res.status(400).json({error:error.message});
      const ids=(members??[]).map((m:any)=>m.user_id);
      const {data:profiles}=ids.length?await req.userDb!.from("user_profiles").select("user_id,username,display_name,avatar_url").in("user_id",ids):{data:[]};
      const profileMap=new Map((profiles??[]).map((p:any)=>[p.user_id,p]));
      res.json({members:(members??[]).map((m:any)=>({...m,profile:profileMap.get(m.user_id)??null,isOwner:m.user_id===room.created_by}))});
    }catch(e){next(e);}
  });

  router.patch("/:roomId/members/:userId/role",requireAuth,async(req,res,next)=>{
    const parsed=z.object({role:z.enum(["member","admin","moderator"])}).strict().safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"Эрхийн төрөл буруу байна."});
    try{
      const {data,error}=await req.userDb!.rpc("set_community_room_member_role",{
        p_room_id:req.params.roomId,p_target_user_id:req.params.userId,p_role:parsed.data.role
      });
      if(error)return res.status(400).json({error:error.message});
      res.json({updated:true,member:data});
    }catch(e){next(e);}
  });

  router.post("/:roomId/close",requireAuth,async(req,res,next)=>{
    try{
      const {data,error}=await req.userDb!.from("community_rooms").update({status:"closed",updated_at:new Date().toISOString()})
        .eq("id",req.params.roomId).eq("created_by",req.authUser!.id).select("id").maybeSingle();
      if(error)return res.status(400).json({error:error.message});
      if(!data)return res.status(404).json({error:"Өрөө олдсонгүй эсвэл та эзэмшигч биш байна."});
      res.json({closed:true});
    }catch(e){next(e);}
  });

  router.get("/:roomId/messages",requireAuth,async(req,res,next)=>{
    try{
      const {data,error}=await req.userDb!.from("community_room_messages")
        .select("id,room_id,author_id,body,media,created_at").eq("room_id",req.params.roomId)
        .order("created_at",{ascending:false}).limit(100);
      if(error)return res.status(400).json({error:error.message});
      const rows=(data??[]).reverse();
      const authors=[...new Set(rows.map((m:any)=>m.author_id))];
      const {data:profiles}=authors.length?await req.userDb!.from("user_profiles")
        .select("user_id,username,display_name,avatar_url").in("user_id",authors):{data:[]};
      const profileMap=new Map((profiles??[]).map((p:any)=>[p.user_id,p]));
      res.json({messages:rows.map((m:any)=>({...m,author:profileMap.get(m.author_id)??null}))});
    }catch(e){next(e);}
  });

  router.post("/:roomId/messages",requireAuth,async(req,res,next)=>{
    const parsed=messageSchema.safeParse(req.body);
    if(!parsed.success || (!parsed.data.body && !parsed.data.media.length))return res.status(400).json({error:"Мессеж эсвэл зураг/видео оруулна уу."});
    try{
      const {data,error}=await req.userDb!.from("community_room_messages").insert({
        room_id:req.params.roomId,author_id:req.authUser!.id,body:parsed.data.body,media:parsed.data.media
      }).select("id,room_id,author_id,body,media,created_at").single();
      if(error)return res.status(400).json({error:error.message});
      res.status(201).json({message:data});
    }catch(e){next(e);}
  });

  router.get("/:roomId/emojis",requireAuth,async(req,res,next)=>{
    try{
      const {data,error}=await req.userDb!.from("community_room_emojis")
        .select("id,room_id,name,image_url,created_by,created_at").eq("room_id",req.params.roomId).order("created_at",{ascending:true});
      if(error)return res.status(400).json({error:error.message});
      res.json({emojis:data??[]});
    }catch(e){next(e);}
  });

  router.post("/:roomId/emojis",requireAuth,async(req,res,next)=>{
    const parsed=emojiSchema.safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"Эможигийн нэр болон зураг буруу байна."});
    try{
      const {data,error}=await req.userDb!.from("community_room_emojis").insert({
        room_id:req.params.roomId,name:parsed.data.name,image_url:parsed.data.imageUrl,
        storage_path:parsed.data.storagePath,created_by:req.authUser!.id
      }).select("id,room_id,name,image_url,created_by,created_at").single();
      if(error)return res.status(400).json({error:error.message});
      res.status(201).json({emoji:data});
    }catch(e){next(e);}
  });

  router.delete("/:roomId/emojis/:emojiId",requireAuth,async(req,res,next)=>{
    try{
      const {data,error}=await req.userDb!.from("community_room_emojis").delete()
        .eq("room_id",req.params.roomId).eq("id",req.params.emojiId).select("id,storage_path").maybeSingle();
      if(error)return res.status(400).json({error:error.message});
      if(!data)return res.status(404).json({error:"Эможи олдсонгүй эсвэл админ эрх шаардлагатай."});
      await req.userDb!.storage.from("room-emojis").remove([data.storage_path]).catch(()=>({error:null}));
      res.json({deleted:true});
    }catch(e){next(e);}
  });
  return router;
}

function mapRoom(row:any){
  return {
    id:row.id,title:row.title,description:row.description,gameId:row.game_id,gameName:row.game_name,
    visibility:row.visibility,maxMembers:row.max_members,status:row.status,
    voiceEnabled:Boolean(row.voice_enabled),logoUrl:row.logo_url??null,memberCount:Number(row.member_count??0),createdBy:row.created_by,createdAt:row.created_at
  };
}
