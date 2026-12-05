import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MEDIA_LIMITS,
  sanitizeEmojiName,
  validateImageUpload,
} from './src/server/mediaValidation.ts';
import {
  checkMigrationStatus,
  createServerInSupabase,
  defaultChannelPermissions,
  formatRoleChangeDetail,
  getChannelContextInSupabase,
  getMemberTierInSupabase,
  getUserSupabaseClient,
  insertAuditLogInSupabase,
  loadUserSnapshotFromSupabase,
  MEDIA_BUCKET,
  SUPABASE_URL,
  TIER_RANK,
  verifySupabaseJwt,
  type VerifiedSupabaseUser,
} from './src/server/supabaseStore.ts';
import type {
  Channel,
  ChatMessage,
  ClientEvent,
  DiscordServer,
  OnlinePresence,
  Reaction,
  RoleTier,
  ServerEvent,
  ServerMember,
  TypingState,
  VoiceParticipant,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MIGRATION_FILE = path.resolve(
  __dirname,
  'supabase',
  'migrations',
  '20261204_loreverse_rbac.sql'
);

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function isRestrictionActive(member?: ServerMember): boolean {
  if (!member?.restriction) return false;
  return new Date(member.restriction.restrictedUntil).getTime() > Date.now();
}

function canMemberViewChannel(member: ServerMember | undefined, channel: Channel): boolean {
  if (!member) return false;
  if (member.tier === 'owner' || member.tier === 'admin') return true;
  const perm = channel.permissions?.[member.tier];
  return perm ? perm.canView : true;
}

function canMemberSendChannel(member: ServerMember | undefined, channel: Channel): boolean {
  if (!member) return false;
  if (isRestrictionActive(member)) return false;
  if (member.tier === 'owner' || member.tier === 'admin') return true;
  const perm = channel.permissions?.[member.tier];
  return perm ? perm.canView && perm.canSend : true;
}

function canMemberModerateChannel(member: ServerMember | undefined, channel: Channel): boolean {
  if (!member) return false;
  if (member.tier === 'owner' || member.tier === 'admin' || member.tier === 'moderator') {
    return true;
  }
  return Boolean(channel.permissions?.[member.tier]?.canModerate);
}

interface ClientSession {
  ws: WebSocket;
  user?: VerifiedSupabaseUser;
  accessToken?: string;
  presence?: OnlinePresence;
  authorizedChannelsByServer?: Map<string, Set<string>>;
  authorizedServerTiers?: Map<string, RoleTier>;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  const clients = new Map<string, ClientSession>();
  const voiceParticipants = new Map<string, VoiceParticipant>();
  const typingUsers = new Map<string, TypingState>();

  async function authenticateRequest(req: express.Request): Promise<{
    user: VerifiedSupabaseUser;
    accessToken: string;
  } | null> {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const user = await verifySupabaseJwt(token);
    if (!user) return null;
    return { user, accessToken: token };
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, supabaseUrl: SUPABASE_URL });
  });

  app.get('/api/supabase/status', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      const status = await checkMigrationStatus(auth?.accessToken);
      res.json({
        supabaseUrl: SUPABASE_URL,
        authenticated: Boolean(auth),
        ...status,
      });
    } catch (err) {
      res.status(500).json({
        connected: false,
        migrationApplied: false,
        errorMessage: err instanceof Error ? err.message : 'Supabase холболтын алдаа',
      });
    }
  });

  app.get('/api/supabase/migration-sql', (_req, res) => {
    try {
      if (!fs.existsSync(MIGRATION_FILE)) {
        res.status(404).json({ error: 'Migration SQL файл олдсонгүй.' });
        return;
      }
      const sql = fs.readFileSync(MIGRATION_FILE, 'utf-8');
      res.json({ sql });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'SQL уншиж чадсангүй.',
      });
    }
  });

  app.get('/api/servers/:serverId/audit-logs', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Supabase нэвтрэлт баталгаажуулаагүй байна.' });
        return;
      }
      const member = await getMemberTierInSupabase(
        auth.accessToken,
        req.params.serverId,
        auth.user.id
      );
      if (!member || TIER_RANK[member.tier] < TIER_RANK.moderator) {
        res.status(403).json({
          error: 'Эрхийн өөрчлөлтийн түүхийг зөвхөн Owner, Admin, Moderator харах эрхтэй.',
        });
        return;
      }
      const sb = getUserSupabaseClient(auth.accessToken);
      const { data, error } = await sb
        .from('loreverse_community_audit_logs')
        .select('*')
        .eq('server_id', req.params.serverId)
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json({ logs: data || [] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Серверийн алдаа',
      });
    }
  });

  app.get('/api/servers/:serverId/export', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Supabase нэвтрэлт баталгаажуулаагүй байна.' });
        return;
      }
      const member = await getMemberTierInSupabase(
        auth.accessToken,
        req.params.serverId,
        auth.user.id
      );
      if (!member || TIER_RANK[member.tier] < TIER_RANK.admin) {
        res.status(403).json({ error: 'Зөвхөн Owner болон Admin экспорт хийх эрхтэй.' });
        return;
      }
      const snapshot = await loadUserSnapshotFromSupabase(auth.accessToken, auth.user.id);
      const srv = snapshot.servers.find((s) => s.id === req.params.serverId);
      if (!srv) {
        res.status(404).json({ error: 'Сервер олдсонгүй.' });
        return;
      }
      res.json({
        name: srv.name,
        description: srv.description,
        roles: srv.roles,
        channels: srv.channels,
        exportedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Экспорт амжилтгүй.',
      });
    }
  });

  // Upload or replace Server Logo / Banner in Supabase Storage
  app.post('/api/servers/:serverId/media', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Supabase нэвтрэлт баталгаажуулаагүй байна.' });
        return;
      }
      const { serverId } = req.params;
      const kind = req.body?.kind === 'banner' ? 'banner' : req.body?.kind === 'icon' ? 'icon' : null;
      if (!kind) {
        res.status(400).json({ error: 'Медиа төрөл (icon эсвэл banner) буруу байна.' });
        return;
      }
      const sb = getUserSupabaseClient(auth.accessToken);
      const [serverResult, memberResult] = await Promise.all([
        sb.from('loreverse_community_servers').select('id, owner_id, icon_path, banner_path').eq('id', serverId).maybeSingle(),
        sb.from('loreverse_community_members').select('role_tier, display_name').eq('server_id', serverId).eq('user_id', auth.user.id).maybeSingle(),
      ]);
      if (serverResult.error || !serverResult.data || memberResult.error || !memberResult.data) {
        res.status(404).json({ error: 'Сервер олдсонгүй эсвэл хандах эрхгүй байна.' });
        return;
      }
      const tier = memberResult.data.role_tier as RoleTier;
      if (TIER_RANK[tier] < TIER_RANK.admin) {
        res.status(403).json({ error: 'Серверийн лого, баннерыг зөвхөн Owner болон Admin солих эрхтэй.' });
        return;
      }
      const maxBytes = kind === 'icon' ? MEDIA_LIMITS.profile : MEDIA_LIMITS.banner;
      const validated = validateImageUpload({
        dataBase64: req.body?.dataBase64,
        fileName: req.body?.fileName,
        mimeType: req.body?.mimeType,
        maxBytes,
      });
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }
      const storagePath = `servers/${serverId}/${kind}/${crypto.randomUUID()}.${validated.value.extension}`;
      const { error: uploadError } = await sb.storage.from(MEDIA_BUCKET).upload(storagePath, validated.value.buffer, {
        contentType: validated.value.mimeType,
        upsert: false,
      });
      if (uploadError) {
        res.status(400).json({ error: `Storage upload амжилтгүй: ${uploadError.message}` });
        return;
      }
      const { data: publicData } = sb.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
      const oldPath = kind === 'icon' ? serverResult.data.icon_path : serverResult.data.banner_path;
      const updateFields = kind === 'icon'
        ? { icon_url: publicData.publicUrl, icon_path: storagePath }
        : { banner_url: publicData.publicUrl, banner_path: storagePath };
      const { error: updateError } = await sb.from('loreverse_community_servers').update(updateFields).eq('id', serverId);
      if (updateError) {
        await sb.storage.from(MEDIA_BUCKET).remove([storagePath]);
        res.status(500).json({ error: updateError.message });
        return;
      }
      if (oldPath) await sb.storage.from(MEDIA_BUCKET).remove([oldPath]);
      const audit = await insertAuditLogInSupabase(auth.accessToken, {
        serverId,
        actorId: auth.user.id,
        actorName: String(memberResult.data.display_name || auth.user.displayName),
        actorTier: tier,
        action: 'SERVER_UPDATED',
        targetId: serverId,
        targetName: kind === 'icon' ? 'Серверийн лого' : 'Серверийн баннер',
        detail: kind === 'icon' ? 'Серверийн лого шинэчилсэн' : 'Серверийн баннер шинэчилсэн',
      });
      if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
      await refreshAllClientsForServer(serverId);
      res.json({ ok: true, kind, url: publicData.publicUrl });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Серверийн зураг хадгалах үед алдаа гарлаа.' });
    }
  });

  // Upload or replace Channel Profile Image / Channel Banner in Supabase Storage
  app.post('/api/channels/:channelId/media', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Supabase нэвтрэлт баталгаажуулаагүй байна.' });
        return;
      }

      const { channelId } = req.params;
      const kind = req.body?.kind === 'banner' ? 'banner' : req.body?.kind === 'profile' ? 'profile' : null;
      if (!kind) {
        res.status(400).json({ error: 'Медиа төрөл ("profile" эсвэл "banner") буруу байна.' });
        return;
      }

      const ctx = await getChannelContextInSupabase(auth.accessToken, channelId, auth.user.id);
      if (!ctx) {
        res.status(404).json({ error: 'Суваг олдсонгүй эсвэл хандах эрхгүй байна.' });
        return;
      }

      if (TIER_RANK[ctx.member.tier] < TIER_RANK.admin) {
        res.status(403).json({
          error: 'Сувгийн зураг болон баннерыг зөвхөн Owner эсвэл Admin солих эрхтэй.',
        });
        return;
      }

      const maxBytes = kind === 'profile' ? MEDIA_LIMITS.profile : MEDIA_LIMITS.banner;
      const validated = validateImageUpload({
        dataBase64: req.body?.dataBase64,
        fileName: req.body?.fileName,
        mimeType: req.body?.mimeType,
        maxBytes,
      });

      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const sb = getUserSupabaseClient(auth.accessToken);
      const storagePath = `servers/${ctx.channel.server_id}/channels/${channelId}/${kind}/${crypto.randomUUID()}.${validated.value.extension}`;

      const { error: uploadErr } = await sb.storage
        .from(MEDIA_BUCKET)
        .upload(storagePath, validated.value.buffer, {
          contentType: validated.value.mimeType,
          upsert: false,
        });

      if (uploadErr) {
        res.status(400).json({ error: `Storage upload амжилтгүй: ${uploadErr.message}` });
        return;
      }

      const { data: pubData } = sb.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
      const publicUrl = pubData.publicUrl;

      const oldPath =
        kind === 'profile' ? ctx.channel.profile_image_path : ctx.channel.banner_path;

      const updateFields =
        kind === 'profile'
          ? { profile_image_url: publicUrl, profile_image_path: storagePath }
          : { banner_url: publicUrl, banner_path: storagePath };

      const { error: dbErr } = await sb
        .from('loreverse_community_channels')
        .update(updateFields)
        .eq('id', channelId);

      if (dbErr) {
        await sb.storage.from(MEDIA_BUCKET).remove([storagePath]);
        res.status(500).json({ error: dbErr.message });
        return;
      }

      if (oldPath) {
        await sb.storage.from(MEDIA_BUCKET).remove([oldPath]);
      }

      const audit = await insertAuditLogInSupabase(auth.accessToken, {
        serverId: ctx.channel.server_id,
        actorId: ctx.member.id,
        actorName: ctx.member.name,
        actorTier: ctx.member.tier,
        action: 'CHANNEL_MEDIA_UPDATED',
        targetId: channelId,
        targetName: `#${ctx.channel.name}`,
        detail:
          kind === 'profile'
            ? 'Сувгийн профайл зураг шинэчилсэн'
            : 'Сувгийн баннер шинэчилсэн',
      });
      if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
      await refreshAllClientsForServer(ctx.channel.server_id);

      res.json({ ok: true, kind, url: publicUrl, storagePath });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Зураг хуулах үед алдаа гарлаа.',
      });
    }
  });

  // Delete Channel Profile Image / Channel Banner from Supabase Storage
  app.delete('/api/channels/:channelId/media', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Supabase нэвтрэлт баталгаажуулаагүй байна.' });
        return;
      }

      const { channelId } = req.params;
      const rawKind = req.query.kind || req.body?.kind;
      const kind = rawKind === 'banner' ? 'banner' : rawKind === 'profile' ? 'profile' : null;
      if (!kind) {
        res.status(400).json({ error: 'Устгах медиа төрөл ("profile" эсвэл "banner") буруу байна.' });
        return;
      }

      const ctx = await getChannelContextInSupabase(auth.accessToken, channelId, auth.user.id);
      if (!ctx) {
        res.status(404).json({ error: 'Суваг олдсонгүй эсвэл хандах эрхгүй байна.' });
        return;
      }

      if (TIER_RANK[ctx.member.tier] < TIER_RANK.admin) {
        res.status(403).json({
          error: 'Сувгийн зураг болон баннерыг зөвхөн Owner эсвэл Admin устгах эрхтэй.',
        });
        return;
      }

      const sb = getUserSupabaseClient(auth.accessToken);
      const oldPath =
        kind === 'profile' ? ctx.channel.profile_image_path : ctx.channel.banner_path;

      const updateFields =
        kind === 'profile'
          ? { profile_image_url: null, profile_image_path: null }
          : { banner_url: null, banner_path: null };

      const { error: dbErr } = await sb
        .from('loreverse_community_channels')
        .update(updateFields)
        .eq('id', channelId);

      if (dbErr) {
        res.status(500).json({ error: dbErr.message });
        return;
      }

      if (oldPath) {
        await sb.storage.from(MEDIA_BUCKET).remove([oldPath]);
      }

      const audit = await insertAuditLogInSupabase(auth.accessToken, {
        serverId: ctx.channel.server_id,
        actorId: ctx.member.id,
        actorName: ctx.member.name,
        actorTier: ctx.member.tier,
        action: 'CHANNEL_MEDIA_DELETED',
        targetId: channelId,
        targetName: `#${ctx.channel.name}`,
        detail:
          kind === 'profile'
            ? 'Сувгийн профайл зургийг устгасан'
            : 'Сувгийн баннерыг устгасан',
      });
      if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
      await refreshAllClientsForServer(ctx.channel.server_id);

      res.json({ ok: true, kind });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Медиа устгах үед алдаа гарлаа.',
      });
    }
  });

  // Upload Custom Emoji for a Channel (Owner / Admin only)
  app.post('/api/channels/:channelId/emojis', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Supabase нэвтрэлт баталгаажуулаагүй байна.' });
        return;
      }

      const { channelId } = req.params;
      const ctx = await getChannelContextInSupabase(auth.accessToken, channelId, auth.user.id);
      if (!ctx) {
        res.status(404).json({ error: 'Суваг олдсонгүй эсвэл хандах эрхгүй байна.' });
        return;
      }

      if (TIER_RANK[ctx.member.tier] < TIER_RANK.admin) {
        res.status(403).json({
          error: 'Custom Emoji оруулах эрх зөвхөн Owner болон Admin-д бий.',
        });
        return;
      }

      const nameCheck = sanitizeEmojiName(req.body?.name);
      if (!nameCheck.ok) {
        res.status(400).json({ error: nameCheck.error });
        return;
      }

      const validated = validateImageUpload({
        dataBase64: req.body?.dataBase64,
        fileName: req.body?.fileName,
        mimeType: req.body?.mimeType,
        maxBytes: MEDIA_LIMITS.emoji,
      });

      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const sb = getUserSupabaseClient(auth.accessToken);
      const { data: dupRow } = await sb
        .from('loreverse_community_channel_emojis')
        .select('id')
        .eq('channel_id', channelId)
        .eq('name', nameCheck.name)
        .maybeSingle();

      if (dupRow) {
        res.status(409).json({
          error: `:${nameCheck.name}: нэртэй emoji энэ сувагт аль хэдийн байна.`,
        });
        return;
      }

      const storagePath = `servers/${ctx.channel.server_id}/channels/${channelId}/emojis/${crypto.randomUUID()}.${validated.value.extension}`;
      const { error: uploadErr } = await sb.storage
        .from(MEDIA_BUCKET)
        .upload(storagePath, validated.value.buffer, {
          contentType: validated.value.mimeType,
          upsert: false,
        });

      if (uploadErr) {
        res.status(400).json({ error: `Storage upload амжилтгүй: ${uploadErr.message}` });
        return;
      }

      const { data: pubData } = sb.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
      const imageUrl = pubData.publicUrl;

      const { data: emojiRow, error: insErr } = await sb
        .from('loreverse_community_channel_emojis')
        .insert({
          server_id: ctx.channel.server_id,
          channel_id: channelId,
          name: nameCheck.name,
          image_url: imageUrl,
          storage_path: storagePath,
          created_by: auth.user.id,
        })
        .select('*')
        .single();

      if (insErr || !emojiRow) {
        await sb.storage.from(MEDIA_BUCKET).remove([storagePath]);
        res.status(500).json({ error: insErr?.message || 'Emoji хадгалж чадсангүй.' });
        return;
      }

      const audit = await insertAuditLogInSupabase(auth.accessToken, {
        serverId: ctx.channel.server_id,
        actorId: ctx.member.id,
        actorName: ctx.member.name,
        actorTier: ctx.member.tier,
        action: 'CHANNEL_EMOJI_CREATED',
        targetId: String(emojiRow.id),
        targetName: `:${nameCheck.name}:`,
        detail: `#${ctx.channel.name} сувагт Custom Emoji нэмэв`,
      });
      if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
      await refreshAllClientsForServer(ctx.channel.server_id);

      res.status(201).json({
        ok: true,
        emoji: {
          id: String(emojiRow.id),
          serverId: String(emojiRow.server_id),
          channelId: String(emojiRow.channel_id),
          name: String(emojiRow.name),
          imageUrl: String(emojiRow.image_url),
          storagePath: String(emojiRow.storage_path),
          createdBy: emojiRow.created_by ? String(emojiRow.created_by) : undefined,
          createdAt: String(emojiRow.created_at),
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Custom Emoji оруулах үед алдаа гарлаа.',
      });
    }
  });

  // Delete Custom Emoji from a Channel (Owner / Admin only)
  app.delete('/api/channels/:channelId/emojis/:emojiId', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Supabase нэвтрэлт баталгаажуулаагүй байна.' });
        return;
      }

      const { channelId, emojiId } = req.params;
      const ctx = await getChannelContextInSupabase(auth.accessToken, channelId, auth.user.id);
      if (!ctx) {
        res.status(404).json({ error: 'Суваг олдсонгүй эсвэл хандах эрхгүй байна.' });
        return;
      }

      if (TIER_RANK[ctx.member.tier] < TIER_RANK.admin) {
        res.status(403).json({
          error: 'Custom Emoji устгах эрх зөвхөн Owner болон Admin-д бий.',
        });
        return;
      }

      const sb = getUserSupabaseClient(auth.accessToken);
      const { data: emojiRow } = await sb
        .from('loreverse_community_channel_emojis')
        .select('*')
        .eq('id', emojiId)
        .eq('channel_id', channelId)
        .maybeSingle();

      if (!emojiRow) {
        res.status(404).json({ error: 'Custom Emoji олдсонгүй.' });
        return;
      }

      const { error: delErr } = await sb
        .from('loreverse_community_channel_emojis')
        .delete()
        .eq('id', emojiId);

      if (delErr) {
        res.status(500).json({ error: delErr.message });
        return;
      }

      if (emojiRow.storage_path) {
        await sb.storage.from(MEDIA_BUCKET).remove([String(emojiRow.storage_path)]);
      }

      const audit = await insertAuditLogInSupabase(auth.accessToken, {
        serverId: ctx.channel.server_id,
        actorId: ctx.member.id,
        actorName: ctx.member.name,
        actorTier: ctx.member.tier,
        action: 'CHANNEL_EMOJI_DELETED',
        targetId: emojiId,
        targetName: `:${String(emojiRow.name)}:`,
        detail: `#${ctx.channel.name} сувгаас Custom Emoji устгав`,
      });
      if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
      await refreshAllClientsForServer(ctx.channel.server_id);

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Custom Emoji устгах үед алдаа гарлаа.',
      });
    }
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  function sendError(ws: WebSocket, message: string): void {
    if (ws.readyState === WebSocket.OPEN) {
      const ev: ServerEvent = { type: 'error', payload: { message } };
      ws.send(JSON.stringify(ev));
    }
  }

  function getOnlineList(): OnlinePresence[] {
    const list: OnlinePresence[] = [];
    for (const entry of clients.values()) {
      if (entry.presence) list.push(entry.presence);
    }
    return list;
  }

  function broadcastAll(event: ServerEvent): void {
    const raw = JSON.stringify(event);
    for (const entry of clients.values()) {
      if (entry.ws.readyState === WebSocket.OPEN && entry.user) {
        entry.ws.send(raw);
      }
    }
  }

  // Private server/channel events must only reach clients whose RLS-filtered
  // snapshot proves membership and visibility for that exact resource.
  function broadcastToChannel(serverId: string, channelId: string, event: ServerEvent): void {
    const raw = JSON.stringify(event);
    for (const entry of clients.values()) {
      const allowedChannels = entry.authorizedChannelsByServer?.get(serverId);
      if (
        entry.ws.readyState === WebSocket.OPEN &&
        entry.user &&
        allowedChannels?.has(channelId)
      ) {
        entry.ws.send(raw);
      }
    }
  }

  function broadcastToServer(
    serverId: string,
    event: ServerEvent,
    staffOnly = false
  ): void {
    const raw = JSON.stringify(event);
    for (const entry of clients.values()) {
      const tier = entry.authorizedServerTiers?.get(serverId);
      const isStaff = tier === 'owner' || tier === 'admin' || tier === 'moderator';
      if (
        entry.ws.readyState === WebSocket.OPEN &&
        entry.user &&
        tier &&
        (!staffOnly || isStaff)
      ) {
        entry.ws.send(raw);
      }
    }
  }

  async function syncClientFromSupabase(
    entry: ClientSession,
    inviteCode?: string
  ): Promise<void> {
    if (!entry.user || !entry.accessToken || entry.ws.readyState !== WebSocket.OPEN) return;
    try {
      const snapshot = await loadUserSnapshotFromSupabase(
        entry.accessToken,
        entry.user.id,
        entry.presence?.name || entry.user.displayName,
        entry.presence?.avatar,
        inviteCode
      );
      entry.authorizedChannelsByServer = new Map(
        snapshot.servers.map((server) => [
          server.id,
          new Set(server.channels.map((channel) => channel.id)),
        ])
      );
      entry.authorizedServerTiers = new Map(
        snapshot.servers.map((server) => [
          server.id,
          server.members.find((member) => member.id === entry.user!.id)?.tier || 'member',
        ])
      );

      const initEvent: ServerEvent = {
        type: 'init',
        payload: {
          migrationApplied: snapshot.migrationApplied,
          migrationError: snapshot.migrationError,
          servers: snapshot.servers,
          messages: snapshot.messages,
          auditLogs: snapshot.auditLogs,
          onlineUsers: getOnlineList(),
          voiceParticipants: Array.from(voiceParticipants.values()),
        },
      };
      entry.ws.send(JSON.stringify(initEvent));
    } catch (err) {
      sendError(
        entry.ws,
        err instanceof Error ? err.message : 'Supabase-ээс өгөгдөл татахад алдаа гарлаа.'
      );
    }
  }

  async function refreshAllClientsForServer(serverId: string): Promise<void> {
    const tasks: Array<Promise<void>> = [];
    for (const entry of clients.values()) {
      if (entry.ws.readyState === WebSocket.OPEN && entry.user && entry.accessToken) {
        tasks.push(
          (async () => {
            try {
              const snapshot = await loadUserSnapshotFromSupabase(
                entry.accessToken!,
                entry.user!.id,
                entry.presence?.name,
                entry.presence?.avatar
              );
              const srv = snapshot.servers.find((s) => s.id === serverId);
              if (srv) {
                entry.authorizedChannelsByServer ||= new Map();
                entry.authorizedServerTiers ||= new Map();
                entry.authorizedChannelsByServer.set(
                  serverId,
                  new Set(srv.channels.map((channel) => channel.id))
                );
                entry.authorizedServerTiers.set(
                  serverId,
                  srv.members.find((member) => member.id === entry.user!.id)?.tier || 'member'
                );
                const ev: ServerEvent = { type: 'server:updated', payload: srv };
                entry.ws.send(JSON.stringify(ev));
              } else {
                entry.authorizedChannelsByServer?.delete(serverId);
                entry.authorizedServerTiers?.delete(serverId);
              }
            } catch {
              // ignore individual refresh error
            }
          })()
        );
      }
    }
    await Promise.all(tasks);
  }

  async function loadServerAndMember(
    accessToken: string,
    userId: string,
    serverId: string
  ): Promise<{ server: DiscordServer; actor: ServerMember } | null> {
    const snapshot = await loadUserSnapshotFromSupabase(accessToken, userId);
    const server = snapshot.servers.find((s) => s.id === serverId);
    const actor = server?.members.find((m) => m.id === userId);
    if (!server || !actor) return null;
    return { server, actor };
  }

  wss.on('connection', (ws) => {
    const clientId = createId('client');
    clients.set(clientId, { ws });

    ws.on('message', async (raw) => {
      let event: ClientEvent;
      try {
        event = JSON.parse(raw.toString()) as ClientEvent;
      } catch {
        return;
      }

      const clientEntry = clients.get(clientId);
      if (!clientEntry) return;

      try {
        switch (event.type) {
          case 'user:register': {
            const {
              accessToken,
              name,
              avatar,
              status,
              activeServerId,
              activeChannelId,
              inviteCode,
            } = event.payload;

            const verifiedUser = await verifySupabaseJwt(accessToken);
            if (!verifiedUser) {
              sendError(ws, 'Supabase нэвтрэлтийн токен хүчингүй эсвэл хугацаа дууссан байна.');
              return;
            }

            const cleanName = String(name || verifiedUser.displayName).trim().slice(0, 32) || 'Зочин';
            clientEntry.user = verifiedUser;
            clientEntry.accessToken = accessToken;
            clientEntry.presence = {
              clientId,
              userId: verifiedUser.id,
              name: cleanName,
              avatar: avatar || verifiedUser.avatarUrl,
              status,
              activeServerId,
              activeChannelId,
            };

            await syncClientFromSupabase(clientEntry, inviteCode);
            broadcastAll({ type: 'presence:update', payload: getOnlineList() });
            break;
          }

          case 'user:presence': {
            if (!clientEntry.presence || !clientEntry.user || !clientEntry.accessToken) break;
            const { status, activeServerId, activeChannelId, name, avatar } = event.payload;
            if (status) clientEntry.presence.status = status;
            if (activeServerId) clientEntry.presence.activeServerId = activeServerId;
            if (activeChannelId) clientEntry.presence.activeChannelId = activeChannelId;
            if (name) {
              clientEntry.presence.name =
                String(name).trim().slice(0, 32) || clientEntry.presence.name;
            }
            if (avatar !== undefined) {
              clientEntry.presence.avatar = avatar;
            }

            if (name || avatar !== undefined) {
              const sb = getUserSupabaseClient(clientEntry.accessToken);
              await sb
                .from('loreverse_community_members')
                .update({
                  display_name: clientEntry.presence.name,
                  avatar_url: clientEntry.presence.avatar ?? null,
                })
                .eq('user_id', clientEntry.user.id);
            }

            broadcastAll({ type: 'presence:update', payload: getOnlineList() });
            break;
          }

          case 'message:send': {
            if (!clientEntry.user || !clientEntry.accessToken || !clientEntry.presence) break;
            const { serverId, channelId, content, replyToId, attachment } = event.payload;
            const trimmed = String(content || '').trim();
            if (!trimmed && !attachment) break;

            if (attachment?.url && attachment.url.trim().toLowerCase().startsWith('javascript:')) {
              sendError(ws, 'Зөвшөөрөгдөөгүй файлын холбоос.');
              break;
            }

            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const channel = ctx?.server.channels.find((c) => c.id === channelId);
            if (!ctx || !channel) {
              sendError(ws, 'Сувагт хандах эрхгүй байна.');
              break;
            }

            if (isRestrictionActive(ctx.actor)) {
              sendError(
                ws,
                `Та хязгаарлагдсан байна (${ctx.actor.restriction?.reason || 'Модерац'}).`
              );
              break;
            }
            if (!canMemberSendChannel(ctx.actor, channel)) {
              sendError(ws, `#${channel.name} сувагт зурвас бичих зөвшөөрөлгүй байна.`);
              break;
            }

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { data: inserted, error } = await sb
              .from('loreverse_community_messages')
              .insert({
                server_id: serverId,
                channel_id: channelId,
                author_id: ctx.actor.id,
                author_name: ctx.actor.name,
                author_avatar: ctx.actor.avatar ?? null,
                author_tier: ctx.actor.tier,
                content: trimmed,
                reply_to_id: replyToId || null,
                reactions: [],
                attachment: attachment || null,
              })
              .select('*')
              .single();

            if (error || !inserted) {
              sendError(ws, error?.message || 'Зурвас илгээхэд RLS эрх хүрсэнгүй.');
              break;
            }

            const roleColor =
              ctx.server.roles.find((r) => r.tier === ctx.actor.tier)?.color || '#F2F3F5';
            const message: ChatMessage = {
              id: String(inserted.id),
              serverId,
              channelId,
              authorId: ctx.actor.id,
              authorName: String(inserted.author_name),
              authorAvatar: inserted.author_avatar ? String(inserted.author_avatar) : undefined,
              authorColor: roleColor,
              authorTier: ctx.actor.tier,
              content: String(inserted.content),
              createdAt: String(inserted.created_at),
              replyToId: inserted.reply_to_id ? String(inserted.reply_to_id) : undefined,
              reactions: [],
              attachment: inserted.attachment ? (inserted.attachment as typeof attachment) : undefined,
            };

            typingUsers.delete(`${ctx.actor.id}:${channelId}`);
            broadcastAll({ type: 'typing:update', payload: Array.from(typingUsers.values()) });

            broadcastToChannel(serverId, channelId, {
              type: 'message:created',
              payload: message,
            });
            break;
          }

          case 'message:react': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { messageId, emoji } = event.payload;
            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { data: row, error } = await sb
              .from('loreverse_community_messages')
              .select('*')
              .eq('id', messageId)
              .maybeSingle();

            if (error || !row) break;

            // Validate custom emoji reaction belongs to this channel
            if (emoji.startsWith('custom:')) {
              const parts = emoji.split(':');
              const customEmojiId = parts[1];
              if (!customEmojiId) break;
              const { data: ce } = await sb
                .from('loreverse_community_channel_emojis')
                .select('id')
                .eq('id', customEmojiId)
                .eq('channel_id', String(row.channel_id))
                .maybeSingle();
              if (!ce) {
                sendError(ws, 'Энэ Custom Emoji тухайн сувагт олдсонгүй.');
                break;
              }
            }

            const currentReactions = Array.isArray(row.reactions)
              ? (row.reactions as Reaction[])
              : [];
            const uid = clientEntry.user.id;
            const nextReactions = currentReactions.map((r) => ({
              emoji: r.emoji,
              userIds: [...r.userIds],
            }));
            const existing = nextReactions.find((r) => r.emoji === emoji);
            if (existing) {
              if (existing.userIds.includes(uid)) {
                existing.userIds = existing.userIds.filter((x) => x !== uid);
              } else {
                existing.userIds.push(uid);
              }
            } else {
              nextReactions.push({ emoji, userIds: [uid] });
            }
            const cleaned = nextReactions.filter((r) => r.userIds.length > 0);

            const { data: updated, error: updErr } = await sb
              .from('loreverse_community_messages')
              .update({ reactions: cleaned })
              .eq('id', messageId)
              .select('*')
              .single();

            if (updErr || !updated) break;
            const tier = (updated.author_tier as RoleTier) || 'member';
            const msgOut: ChatMessage = {
              id: String(updated.id),
              serverId: String(updated.server_id),
              channelId: String(updated.channel_id),
              authorId: String(updated.author_id),
              authorName: String(updated.author_name),
              authorAvatar: updated.author_avatar ? String(updated.author_avatar) : undefined,
              authorTier: tier,
              content: String(updated.content || ''),
              createdAt: String(updated.created_at),
              pinned: Boolean(updated.pinned),
              replyToId: updated.reply_to_id ? String(updated.reply_to_id) : undefined,
              reactions: cleaned,
              attachment: updated.attachment ? (updated.attachment as ChatMessage['attachment']) : undefined,
            };
            broadcastToChannel(String(row.server_id), String(row.channel_id), {
              type: 'message:updated',
              payload: msgOut,
            });
            break;
          }

          case 'message:pin': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, channelId, messageId } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const ch = ctx?.server.channels.find((c) => c.id === channelId);
            if (!ctx || !ch || !canMemberModerateChannel(ctx.actor, ch)) {
              sendError(ws, 'Зурвас бэхлэхийн тулд Moderator эсвэл түүнээс дээш эрх шаардлагатай.');
              break;
            }
            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { data: row } = await sb
              .from('loreverse_community_messages')
              .select('pinned')
              .eq('id', messageId)
              .maybeSingle();
            if (!row) break;

            const { data: updated, error } = await sb
              .from('loreverse_community_messages')
              .update({ pinned: !row.pinned })
              .eq('id', messageId)
              .select('*')
              .single();
            if (error || !updated) {
              sendError(ws, error?.message || 'Зурвас бэхэлж чадсангүй.');
              break;
            }
            broadcastToChannel(serverId, channelId, {
              type: 'message:updated',
              payload: {
                id: String(updated.id),
                serverId,
                channelId,
                authorId: String(updated.author_id),
                authorName: String(updated.author_name),
                authorAvatar: updated.author_avatar ? String(updated.author_avatar) : undefined,
                authorTier: (updated.author_tier as RoleTier) || 'member',
                content: String(updated.content || ''),
                createdAt: String(updated.created_at),
                pinned: Boolean(updated.pinned),
                reactions: Array.isArray(updated.reactions)
                  ? (updated.reactions as Reaction[])
                  : [],
              },
            });
            break;
          }

          case 'message:delete': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, channelId, messageId } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const ch = ctx?.server.channels.find((c) => c.id === channelId);
            if (!ctx || !ch) break;

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { data: targetMsg } = await sb
              .from('loreverse_community_messages')
              .select('*')
              .eq('id', messageId)
              .maybeSingle();
            if (!targetMsg) break;

            const isAuthor = targetMsg.author_id === ctx.actor.id;
            const isModPlus = canMemberModerateChannel(ctx.actor, ch);
            if (!isAuthor && !isModPlus) {
              sendError(ws, 'Зөвхөн өөрийн зурвас эсвэл Moderator+ эрхээр устгах боломжтой.');
              break;
            }

            const { error } = await sb
              .from('loreverse_community_messages')
              .delete()
              .eq('id', messageId);

            if (error) {
              sendError(ws, error.message);
              break;
            }

            if (!isAuthor) {
              const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
                serverId,
                actorId: ctx.actor.id,
                actorName: ctx.actor.name,
                actorTier: ctx.actor.tier,
                action: 'MESSAGE_DELETED',
                targetId: messageId,
                targetName: String(targetMsg.author_name),
                detail: `#${ch.name} сувгаас зурвас устгав: "${String(targetMsg.content || '').slice(0, 60)}"`,
              });
              if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            }

            broadcastToChannel(serverId, channelId, {
              type: 'message:deleted',
              payload: { messageId, serverId, channelId },
            });
            break;
          }

          case 'server:create': {
            if (!clientEntry.user || !clientEntry.accessToken || !clientEntry.presence) break;
            const { server, welcomeMessage } = await createServerInSupabase(
              clientEntry.accessToken,
              clientEntry.user,
              clientEntry.presence.name,
              clientEntry.presence.avatar,
              event.payload
            );
            clientEntry.authorizedChannelsByServer ||= new Map();
            clientEntry.authorizedServerTiers ||= new Map();
            clientEntry.authorizedChannelsByServer.set(
              server.id,
              new Set(server.channels.map((channel) => channel.id))
            );
            clientEntry.authorizedServerTiers.set(server.id, 'owner');
            ws.send(JSON.stringify({ type: 'server:created', payload: server } satisfies ServerEvent));
            if (welcomeMessage) {
              ws.send(
                JSON.stringify({
                  type: 'message:created',
                  payload: welcomeMessage,
                } satisfies ServerEvent)
              );
            }
            break;
          }

          case 'server:update': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, name, description } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            if (!ctx || TIER_RANK[ctx.actor.tier] < TIER_RANK.admin) {
              sendError(ws, 'Серверийн тохиргоо засахад Admin эсвэл Owner эрх шаардлагатай.');
              break;
            }
            const cleanName = String(name || '').trim().slice(0, 40) || ctx.server.name;
            const cleanDesc = String(description || '').trim().slice(0, 160);
            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { error } = await sb
              .from('loreverse_community_servers')
              .update({
                name: cleanName,
                description: cleanDesc,
                updated_at: new Date().toISOString(),
              })
              .eq('id', serverId);

            if (error) {
              sendError(ws, error.message);
              break;
            }
            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: ctx.actor.tier,
              action: 'SERVER_UPDATED',
              targetId: serverId,
              targetName: cleanName,
              detail: 'Серверийн нэр болон тайлбарыг шинэчлэв',
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'server:delete': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, confirmName } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            if (!ctx || ctx.actor.tier !== 'owner' || ctx.server.ownerId !== ctx.actor.id) {
              sendError(ws, 'Зөвхөн серверийн Owner устгах эрхтэй.');
              break;
            }
            if (confirmName.trim() !== ctx.server.name) {
              sendError(ws, 'Серверийн нэрийг яг тааруулж баталгаажуулна уу.');
              break;
            }

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            // Best-effort cleanup of channel media & emoji objects in Supabase Storage
            const { data: chMediaRows } = await sb
              .from('loreverse_community_channels')
              .select('profile_image_path, banner_path')
              .eq('server_id', serverId);
            const { data: chEmojiRows } = await sb
              .from('loreverse_community_channel_emojis')
              .select('storage_path')
              .eq('server_id', serverId);
            const pathsToRemove: string[] = [];
            for (const c of chMediaRows || []) {
              if (c.profile_image_path) pathsToRemove.push(String(c.profile_image_path));
              if (c.banner_path) pathsToRemove.push(String(c.banner_path));
            }
            for (const e of chEmojiRows || []) {
              if (e.storage_path) pathsToRemove.push(String(e.storage_path));
            }
            if (pathsToRemove.length > 0) {
              await sb.storage.from(MEDIA_BUCKET).remove(pathsToRemove);
            }

            const { error } = await sb
              .from('loreverse_community_servers')
              .delete()
              .eq('id', serverId);
            if (error) {
              sendError(ws, error.message);
              break;
            }

            for (const [uid, vp] of Array.from(voiceParticipants.entries())) {
              if (vp.serverId === serverId) voiceParticipants.delete(uid);
            }
            broadcastToServer(serverId, {
              type: 'server:deleted',
              payload: { serverId },
            });
            broadcastAll({ type: 'voice:update', payload: Array.from(voiceParticipants.values()) });
            break;
          }

          case 'server:transfer_ownership': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, targetMemberId } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const target = ctx?.server.members.find((m) => m.id === targetMemberId);
            if (!ctx || !target) break;

            if (ctx.actor.tier !== 'owner' || ctx.server.ownerId !== ctx.actor.id) {
              sendError(ws, 'Зөвхөн одоогийн Owner эзэмшлийг шилжүүлэх боломжтой.');
              break;
            }

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { error } = await sb.rpc('lv_comm_transfer_ownership', {
              p_server_id: serverId,
              p_new_owner_id: targetMemberId,
            });
            if (error) {
              sendError(ws, error.message);
              break;
            }

            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: 'admin', // actor is now admin after transfer
              action: 'OWNERSHIP_TRANSFERRED',
              targetId: target.id,
              targetName: target.name,
              detail: `${ctx.actor.name} (Owner → Admin) · ${target.name} (→ Owner)`,
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'role:assign': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, memberId, roleTier } = event.payload;
            if (!['admin', 'moderator', 'member'].includes(roleTier)) {
              sendError(ws, 'Owner болгох бол "Эзэмшигч шилжүүлэх" үйлдлийг ашиглана уу.');
              break;
            }

            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const target = ctx?.server.members.find((m) => m.id === memberId);
            if (!ctx || !target) break;

            if (target.tier === 'owner') {
              sendError(ws, 'Owner гишүүний үүргийг шууд өөрчлөх боломжгүй.');
              break;
            }
            if (TIER_RANK[ctx.actor.tier] < TIER_RANK.admin) {
              sendError(ws, 'Гишүүний үүрэг өөрчлөхөд Admin эсвэл Owner эрх шаардлагатай.');
              break;
            }
            if (
              ctx.actor.tier !== 'owner' &&
              (target.tier === 'admin' || roleTier === 'admin')
            ) {
              sendError(ws, 'Админ эрх өгөх болон хасах үйлдлийг зөвхөн Owner хийнэ.');
              break;
            }
            if (target.tier === roleTier) break;

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { error } = await sb
              .from('loreverse_community_members')
              .update({ role_tier: roleTier })
              .eq('server_id', serverId)
              .eq('user_id', memberId);

            if (error) {
              sendError(ws, error.message);
              break;
            }

            const action =
              roleTier === 'admin' && target.tier !== 'admin'
                ? 'ADMIN_GRANTED'
                : target.tier === 'admin' && roleTier !== 'admin'
                  ? 'ADMIN_REVOKED'
                  : 'ROLE_CHANGED';

            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: ctx.actor.tier,
              action,
              targetId: target.id,
              targetName: target.name,
              detail: formatRoleChangeDetail(target.tier, roleTier),
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'member:restrict': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, memberId, durationMinutes, reason } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const target = ctx?.server.members.find((m) => m.id === memberId);
            if (!ctx || !target) break;

            if (TIER_RANK[ctx.actor.tier] < TIER_RANK.moderator) {
              sendError(ws, 'Гишүүн хязгаарлахад Moderator эсвэл түүнээс дээш эрх шаардлагатай.');
              break;
            }
            if (target.id === ctx.actor.id || TIER_RANK[ctx.actor.tier] <= TIER_RANK[target.tier]) {
              sendError(ws, 'Өөрийгөө эсвэл ижил/өндөр эрхтэй гишүүнийг хязгаарлах боломжгүй.');
              break;
            }

            const mins = Number(durationMinutes) || 0;
            const untilIso =
              mins > 0
                ? new Date(Date.now() + mins * 60 * 1000).toISOString()
                : '9999-12-31T23:59:59.000Z';
            const cleanReason =
              String(reason || '').trim().slice(0, 120) || 'Серверийн дүрэм зөрчсөн';

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { error } = await sb
              .from('loreverse_community_members')
              .update({
                restricted_until: untilIso,
                restriction_reason: cleanReason,
                restricted_by: ctx.actor.id,
              })
              .eq('server_id', serverId)
              .eq('user_id', memberId);

            if (error) {
              sendError(ws, error.message);
              break;
            }

            if (voiceParticipants.has(target.id)) {
              voiceParticipants.delete(target.id);
              broadcastAll({ type: 'voice:update', payload: Array.from(voiceParticipants.values()) });
            }

            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: ctx.actor.tier,
              action: 'MEMBER_RESTRICTED',
              targetId: target.id,
              targetName: target.name,
              detail: `${mins > 0 ? `${mins} минут` : 'Хугацаагүй'} · ${cleanReason}`,
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'member:unrestrict': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, memberId } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const target = ctx?.server.members.find((m) => m.id === memberId);
            if (!ctx || !target) break;

            if (
              TIER_RANK[ctx.actor.tier] < TIER_RANK.moderator ||
              TIER_RANK[ctx.actor.tier] <= TIER_RANK[target.tier]
            ) {
              sendError(ws, 'Хязгаарлалт цуцлах эрх хүрсэнгүй.');
              break;
            }

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { error } = await sb
              .from('loreverse_community_members')
              .update({
                restricted_until: null,
                restriction_reason: null,
                restricted_by: null,
              })
              .eq('server_id', serverId)
              .eq('user_id', memberId);

            if (error) {
              sendError(ws, error.message);
              break;
            }

            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: ctx.actor.tier,
              action: 'MEMBER_UNRESTRICTED',
              targetId: target.id,
              targetName: target.name,
              detail: 'Хязгаарлалтыг цуцлав',
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'channel:create': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, category, name, type, topic, permissions } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            if (!ctx || TIER_RANK[ctx.actor.tier] < TIER_RANK.admin) {
              sendError(ws, 'Суваг үүсгэхэд Admin эсвэл Owner эрх шаардлагатай.');
              break;
            }

            const cleanName =
              type === 'text'
                ? String(name || '')
                    .trim()
                    .toLowerCase()
                    .replace(/\s+/g, '-')
                    .slice(0, 36) || 'шинэ-суваг'
                : String(name || '').trim().slice(0, 36) || 'Дуут өрөө';

            const cleanCategory =
              String(category || '').trim() || (type === 'voice' ? 'Дуут өрөө' : 'Харилцаа');

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { data: chRow, error } = await sb
              .from('loreverse_community_channels')
              .insert({
                server_id: serverId,
                owner_id: ctx.actor.id,
                category: cleanCategory,
                name: cleanName,
                channel_type: type,
                topic: topic?.trim() || null,
              })
              .select('*')
              .single();

            if (error || !chRow) {
              sendError(ws, error?.message || 'Суваг үүсгэж чадсангүй.');
              break;
            }

            const perms = permissions || defaultChannelPermissions('open');
            await sb.from('loreverse_community_channel_permissions').insert(
              (['owner', 'admin', 'moderator', 'member'] as const).map((tier) => ({
                channel_id: String(chRow.id),
                role_tier: tier,
                can_view: perms[tier].canView,
                can_send: perms[tier].canSend,
                can_moderate: perms[tier].canModerate,
              }))
            );

            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: ctx.actor.tier,
              action: 'CHANNEL_CREATED',
              targetId: String(chRow.id),
              targetName: `${type === 'text' ? '#' : ''}${cleanName}`,
              detail: `Ангилал: ${cleanCategory}`,
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'channel:update_permissions': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, channelId, permissions } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const ch = ctx?.server.channels.find((c) => c.id === channelId);
            if (!ctx || !ch || TIER_RANK[ctx.actor.tier] < TIER_RANK.admin) {
              sendError(
                ws,
                'Сувгийн тусгай зөвшөөрөл тохируулахад Admin эсвэл Owner эрх шаардлагатай.'
              );
              break;
            }

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const normalized: Record<RoleTier, { canView: boolean; canSend: boolean; canModerate: boolean }> = {
              owner: { canView: true, canSend: true, canModerate: true },
              admin: { canView: true, canSend: true, canModerate: true },
              moderator: {
                canView: Boolean(permissions.moderator?.canView),
                canSend: Boolean(permissions.moderator?.canSend),
                canModerate: Boolean(permissions.moderator?.canModerate),
              },
              member: {
                canView: Boolean(permissions.member?.canView),
                canSend: Boolean(permissions.member?.canSend),
                canModerate: Boolean(permissions.member?.canModerate),
              },
            };

            const rows = (['owner', 'admin', 'moderator', 'member'] as const).map((tier) => ({
              channel_id: channelId,
              role_tier: tier,
              can_view: normalized[tier].canView,
              can_send: normalized[tier].canSend,
              can_moderate: normalized[tier].canModerate,
            }));

            const { error } = await sb
              .from('loreverse_community_channel_permissions')
              .upsert(rows, { onConflict: 'channel_id,role_tier' });

            if (error) {
              sendError(ws, error.message);
              break;
            }

            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: ctx.actor.tier,
              action: 'CHANNEL_PERMISSION_UPDATED',
              targetId: channelId,
              targetName: `#${ch.name}`,
              detail: `Member(Харах:${normalized.member.canView ? 'Тийм' : 'Үгүй'}, Бичих:${normalized.member.canSend ? 'Тийм' : 'Үгүй'}) · Moderator(Харах:${normalized.moderator.canView ? 'Тийм' : 'Үгүй'}, Бичих:${normalized.moderator.canSend ? 'Тийм' : 'Үгүй'})`,
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'channel:delete': {
            if (!clientEntry.user || !clientEntry.accessToken) break;
            const { serverId, channelId } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const ch = ctx?.server.channels.find((c) => c.id === channelId);
            if (!ctx || !ch || TIER_RANK[ctx.actor.tier] < TIER_RANK.admin) {
              sendError(ws, 'Суваг устгахад Admin эсвэл Owner эрх шаардлагатай.');
              break;
            }
            if (ctx.server.channels.length <= 1) {
              sendError(ws, 'Серверт хамгийн багадаа 1 суваг үлдэх ёстой.');
              break;
            }

            const sb = getUserSupabaseClient(clientEntry.accessToken);
            const { data: chRow } = await sb
              .from('loreverse_community_channels')
              .select('profile_image_path, banner_path')
              .eq('id', channelId)
              .maybeSingle();
            const { data: emojiRows } = await sb
              .from('loreverse_community_channel_emojis')
              .select('storage_path')
              .eq('channel_id', channelId);
            const storagePaths: string[] = [];
            if (chRow?.profile_image_path) storagePaths.push(String(chRow.profile_image_path));
            if (chRow?.banner_path) storagePaths.push(String(chRow.banner_path));
            for (const er of emojiRows || []) {
              if (er.storage_path) storagePaths.push(String(er.storage_path));
            }
            if (storagePaths.length > 0) {
              await sb.storage.from(MEDIA_BUCKET).remove(storagePaths);
            }

            const { error } = await sb
              .from('loreverse_community_channels')
              .delete()
              .eq('id', channelId);

            if (error) {
              sendError(ws, error.message);
              break;
            }

            const audit = await insertAuditLogInSupabase(clientEntry.accessToken, {
              serverId,
              actorId: ctx.actor.id,
              actorName: ctx.actor.name,
              actorTier: ctx.actor.tier,
              action: 'CHANNEL_DELETED',
              targetId: channelId,
              targetName: `#${ch.name}`,
              detail: `${ch.type === 'voice' ? 'Дуут өрөө' : 'Текст суваг'} устгав`,
            });
            if (audit) broadcastToServer(audit.serverId, { type: 'audit:created', payload: audit }, true);
            await refreshAllClientsForServer(serverId);
            break;
          }

          case 'voice:join': {
            if (!clientEntry.user || !clientEntry.accessToken || !clientEntry.presence) break;
            const { serverId, channelId, muted, deafened } = event.payload;
            const ctx = await loadServerAndMember(
              clientEntry.accessToken,
              clientEntry.user.id,
              serverId
            );
            const ch = ctx?.server.channels.find((c) => c.id === channelId);
            if (!ctx || !ch) break;

            if (isRestrictionActive(ctx.actor)) {
              sendError(ws, 'Та хязгаарлагдсан тул дуут өрөөнд орох боломжгүй.');
              break;
            }
            if (!canMemberViewChannel(ctx.actor, ch)) {
              sendError(ws, 'Энэ дуут өрөөнд нэвтрэх зөвшөөрөлгүй байна.');
              break;
            }

            voiceParticipants.set(ctx.actor.id, {
              userId: ctx.actor.id,
              name: ctx.actor.name,
              avatar: ctx.actor.avatar,
              serverId,
              channelId,
              muted,
              deafened,
              speaking: false,
            });
            broadcastAll({ type: 'voice:update', payload: Array.from(voiceParticipants.values()) });
            break;
          }

          case 'voice:leave': {
            if (!clientEntry.user) break;
            voiceParticipants.delete(clientEntry.user.id);
            broadcastAll({ type: 'voice:update', payload: Array.from(voiceParticipants.values()) });
            break;
          }

          case 'voice:state': {
            if (!clientEntry.user) break;
            const vp = voiceParticipants.get(clientEntry.user.id);
            if (!vp) break;
            vp.muted = event.payload.muted;
            vp.deafened = event.payload.deafened;
            vp.speaking = event.payload.speaking && !event.payload.muted && !event.payload.deafened;
            broadcastAll({ type: 'voice:update', payload: Array.from(voiceParticipants.values()) });
            break;
          }

          case 'typing:set': {
            if (!clientEntry.presence || !clientEntry.user) break;
            const { serverId, channelId, isTyping } = event.payload;
            const key = `${clientEntry.user.id}:${channelId}`;
            if (isTyping) {
              typingUsers.set(key, {
                userId: clientEntry.user.id,
                name: clientEntry.presence.name,
                serverId,
                channelId,
              });
            } else {
              typingUsers.delete(key);
            }
            broadcastAll({ type: 'typing:update', payload: Array.from(typingUsers.values()) });
            break;
          }
        }
      } catch (err) {
        sendError(
          ws,
          err instanceof Error ? err.message : 'Серверийн үйлдэл амжилтгүй боллоо.'
        );
      }
    });

    ws.on('close', () => {
      const entry = clients.get(clientId);
      const userId = entry?.user?.id;
      clients.delete(clientId);

      if (userId) {
        const stillConnected = Array.from(clients.values()).some(
          (c) => c.user?.id === userId
        );
        if (!stillConnected) {
          voiceParticipants.delete(userId);
          for (const key of Array.from(typingUsers.keys())) {
            if (key.startsWith(`${userId}:`)) {
              typingUsers.delete(key);
            }
          }
          broadcastAll({ type: 'voice:update', payload: Array.from(voiceParticipants.values()) });
          broadcastAll({ type: 'typing:update', payload: Array.from(typingUsers.values()) });
        }
      }

      broadcastAll({ type: 'presence:update', payload: getOnlineList() });
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LOREVERSE Community server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
