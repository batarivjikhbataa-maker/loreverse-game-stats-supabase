import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AuditActionType,
  AuditLogEntry,
  Channel,
  ChannelCustomEmoji,
  ChannelPermissionsMap,
  ChannelType,
  ChatMessage,
  DiscordServer,
  MessageAttachment,
  Reaction,
  Role,
  RoleTier,
  ServerMember,
  ServerTemplate,
} from '../types.js';

export const SUPABASE_URL =
  process.env.SUPABASE_URL || 'https://nfacspfctvunwbxtvvyi.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_hZOakxcNBY47UDgsJ0E6Aw_wJgAdLw1';
export const MEDIA_BUCKET = 'loreverse-community-media';
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || '';

export const TIER_RANK: Record<RoleTier, number> = {
  owner: 4,
  admin: 3,
  moderator: 2,
  member: 1,
};

const TIER_LABELS: Record<RoleTier, string> = {
  owner: 'Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  member: 'Member',
};

const TIER_COLORS: Record<RoleTier, string> = {
  owner: '#F59E0B',
  admin: '#EF4444',
  moderator: '#3B82F6',
  member: '#94A3B8',
};

export function createStandardRoles(): Role[] {
  return [
    {
      id: 'role_owner',
      tier: 'owner',
      name: 'Owner · Эзэмшигч',
      color: '#F59E0B',
      position: 4,
      permissions: {
        transferOwnership: true,
        deleteServer: true,
        manageAdmins: true,
        manageServerSettings: true,
        manageChannels: true,
        manageRoles: true,
        moderateMembers: true,
        deleteMessages: true,
        pinMessages: true,
      },
    },
    {
      id: 'role_admin',
      tier: 'admin',
      name: 'Admin · Удирдагч',
      color: '#EF4444',
      position: 3,
      permissions: {
        transferOwnership: false,
        deleteServer: false,
        manageAdmins: false,
        manageServerSettings: true,
        manageChannels: true,
        manageRoles: true,
        moderateMembers: true,
        deleteMessages: true,
        pinMessages: true,
      },
    },
    {
      id: 'role_moderator',
      tier: 'moderator',
      name: 'Moderator · Хянагч',
      color: '#3B82F6',
      position: 2,
      permissions: {
        transferOwnership: false,
        deleteServer: false,
        manageAdmins: false,
        manageServerSettings: false,
        manageChannels: false,
        manageRoles: false,
        moderateMembers: true,
        deleteMessages: true,
        pinMessages: true,
      },
    },
    {
      id: 'role_member',
      tier: 'member',
      name: 'Member · Гишүүн',
      color: '#94A3B8',
      position: 1,
      permissions: {
        transferOwnership: false,
        deleteServer: false,
        manageAdmins: false,
        manageServerSettings: false,
        manageChannels: false,
        manageRoles: false,
        moderateMembers: false,
        deleteMessages: false,
        pinMessages: false,
      },
    },
  ];
}

export function defaultChannelPermissions(
  preset: 'open' | 'readonly' | 'staff' = 'open'
): ChannelPermissionsMap {
  if (preset === 'readonly') {
    return {
      owner: { canView: true, canSend: true, canModerate: true },
      admin: { canView: true, canSend: true, canModerate: true },
      moderator: { canView: true, canSend: true, canModerate: true },
      member: { canView: true, canSend: false, canModerate: false },
    };
  }
  if (preset === 'staff') {
    return {
      owner: { canView: true, canSend: true, canModerate: true },
      admin: { canView: true, canSend: true, canModerate: true },
      moderator: { canView: true, canSend: true, canModerate: true },
      member: { canView: false, canSend: false, canModerate: false },
    };
  }
  return {
    owner: { canView: true, canSend: true, canModerate: true },
    admin: { canView: true, canSend: true, canModerate: true },
    moderator: { canView: true, canSend: true, canModerate: true },
    member: { canView: true, canSend: true, canModerate: false },
  };
}

export function getAuthSupabaseClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getUserSupabaseClient(userJwt: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${userJwt}`,
      },
    },
  });
}

export function getAdminSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_SECRET_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface VerifiedSupabaseUser {
  id: string;
  email?: string;
  isAnonymous: boolean;
  displayName: string;
  avatarUrl?: string;
}

export async function verifySupabaseJwt(
  accessToken: string
): Promise<VerifiedSupabaseUser | null> {
  if (!accessToken) return null;
  const authClient = getAuthSupabaseClient();
  const { data, error } = await authClient.auth.getUser(accessToken);
  if (error || !data?.user) return null;
  const u = data.user;
  const meta = (u.user_metadata || {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    (u.email ? u.email.split('@')[0] : '') ||
    'LOREVERSE Гишүүн';
  const avatarUrl =
    typeof meta.avatar_url === 'string' ? meta.avatar_url : undefined;

  return {
    id: u.id,
    email: u.email,
    isAnonymous: Boolean(u.is_anonymous),
    displayName,
    avatarUrl,
  };
}

export async function checkMigrationStatus(userJwt?: string): Promise<{
  connected: boolean;
  migrationApplied: boolean;
  errorCode?: string;
  errorMessage?: string;
}> {
  const client = userJwt
    ? getUserSupabaseClient(userJwt)
    : getAdminSupabaseClient() || getAuthSupabaseClient();
  const [srvCheck, emojiCheck] = await Promise.all([
    client.from('loreverse_community_servers').select('id').limit(1),
    client.from('loreverse_community_channel_emojis').select('id').limit(1),
  ]);

  const error = srvCheck.error || emojiCheck.error;

  if (!error) {
    return { connected: true, migrationApplied: true };
  }
  if (error.code === 'PGRST205') {
    return {
      connected: true,
      migrationApplied: false,
      errorCode: error.code,
      errorMessage: 'loreverse_community_* хүснэгтүүд эсвэл Storage migration хараахан хийгдээгүй байна.',
    };
  }
  return {
    connected: true,
    migrationApplied: true,
    errorCode: error.code,
    errorMessage: error.message,
  };
}

function buildTemplateChannels(template: ServerTemplate): Array<{
  category: string;
  name: string;
  type: ChannelType;
  topic: string;
  permissions: ChannelPermissionsMap;
}> {
  if (template === 'gaming') {
    return [
      {
        category: 'Мэдээлэл',
        name: 'дүрэм-журам',
        type: 'text',
        topic: 'LOREVERSE хамт олны үндсэн дүрэм (Member зөвхөн уншина).',
        permissions: defaultChannelPermissions('readonly'),
      },
      {
        category: 'Мэдээлэл',
        name: 'зарлал',
        type: 'text',
        topic: 'Эвент, шинэчлэл болон тоглоомын мэдээлэл.',
        permissions: defaultChannelPermissions('readonly'),
      },
      {
        category: 'Харилцаа',
        name: 'ерөнхий-чат',
        type: 'text',
        topic: 'Чөлөөт яриа, танилцах болон өдөр тутмын харилцаа.',
        permissions: defaultChannelPermissions('open'),
      },
      {
        category: 'Харилцаа',
        name: 'баг-хайх',
        type: 'text',
        topic: 'Тоглоомын хамтрагч болон баг бүрдүүлэх суваг.',
        permissions: defaultChannelPermissions('open'),
      },
      {
        category: 'Удирдлага',
        name: 'модерац-хяналт',
        type: 'text',
        topic: 'Зөвхөн Owner, Admin, Moderator нарт харагдах дотоод суваг.',
        permissions: defaultChannelPermissions('staff'),
      },
      {
        category: 'Дуут өрөө',
        name: 'Лобби',
        type: 'voice',
        topic: 'Бүх гишүүдэд нээлттэй ерөнхий дуут өрөө',
        permissions: defaultChannelPermissions('open'),
      },
      {
        category: 'Дуут өрөө',
        name: 'Удирдлагын өрөө',
        type: 'voice',
        topic: 'Админ болон модераторуудын уулзалтын өрөө',
        permissions: defaultChannelPermissions('staff'),
      },
    ];
  }
  if (template === 'tech') {
    return [
      {
        category: 'Мэдээлэл',
        name: 'мэдэгдэл',
        type: 'text',
        topic: 'Серверийн шинэчлэл болон хувилбарын тэмдэглэл.',
        permissions: defaultChannelPermissions('readonly'),
      },
      {
        category: 'Хөгжүүлэлт',
        name: 'ерөнхий-хэлэлцүүлэг',
        type: 'text',
        topic: 'LOREVERSE Game болон системийн санал хүсэлт.',
        permissions: defaultChannelPermissions('open'),
      },
      {
        category: 'Удирдлага',
        name: 'staff-зөвлөл',
        type: 'text',
        topic: 'Админ, модераторуудын дотоод суваг.',
        permissions: defaultChannelPermissions('staff'),
      },
      {
        category: 'Дуут өрөө',
        name: 'Coworking өрөө',
        type: 'voice',
        topic: 'Хамтдаа ажиллах нээлттэй өрөө',
        permissions: defaultChannelPermissions('open'),
      },
    ];
  }
  if (template === 'friends') {
    return [
      {
        category: 'Чат',
        name: 'ерөнхий',
        type: 'text',
        topic: 'Өдөр тутмын чат, төлөвлөгөө.',
        permissions: defaultChannelPermissions('open'),
      },
      {
        category: 'Дуут өрөө',
        name: 'Чилл өрөө',
        type: 'voice',
        topic: 'Оройн чөлөөт яриа',
        permissions: defaultChannelPermissions('open'),
      },
    ];
  }
  return [
    {
      category: 'Үндсэн суваг',
      name: 'ерөнхий',
      type: 'text',
      topic: 'Шинэ серверийн ерөнхий харилцааны суваг.',
      permissions: defaultChannelPermissions('open'),
    },
    {
      category: 'Дуут өрөө',
      name: 'Ерөнхий дуут өрөө',
      type: 'voice',
      topic: 'Үндсэн дуут суваг',
      permissions: defaultChannelPermissions('open'),
    },
  ];
}

export async function loadUserSnapshotFromSupabase(
  userJwt: string,
  userId: string,
  displayName?: string,
  avatarUrl?: string,
  inviteCode?: string
): Promise<{
  migrationApplied: boolean;
  migrationError?: string;
  servers: DiscordServer[];
  messages: ChatMessage[];
  auditLogs: AuditLogEntry[];
}> {
  const status = await checkMigrationStatus(userJwt);
  if (!status.migrationApplied) {
    return {
      migrationApplied: false,
      migrationError: status.errorMessage,
      servers: [],
      messages: [],
      auditLogs: [],
    };
  }

  const client = getUserSupabaseClient(userJwt);

  if (inviteCode) {
    await client.rpc('lv_comm_join_by_invite', {
      p_invite_code: inviteCode,
      p_display_name: displayName || null,
      p_avatar_url: avatarUrl || null,
    });
  }

  const { data: srvRows, error: srvErr } = await client
    .from('loreverse_community_servers')
    .select('*')
    .order('created_at', { ascending: true });

  if (srvErr) {
    throw new Error(srvErr.message);
  }

  if (!srvRows || srvRows.length === 0) {
    return {
      migrationApplied: true,
      servers: [],
      messages: [],
      auditLogs: [],
    };
  }

  const serverIds = srvRows.map((s) => String(s.id));

  const [membersRes, channelsRes, emojisRes, messagesRes, auditRes] = await Promise.all([
    client
      .from('loreverse_community_members')
      .select('*')
      .in('server_id', serverIds),
    client
      .from('loreverse_community_channels')
      .select('*')
      .in('server_id', serverIds)
      .order('created_at', { ascending: true }),
    client
      .from('loreverse_community_channel_emojis')
      .select('*')
      .in('server_id', serverIds)
      .order('created_at', { ascending: true }),
    client
      .from('loreverse_community_messages')
      .select('*')
      .in('server_id', serverIds)
      .order('created_at', { ascending: true })
      .limit(400),
    client
      .from('loreverse_community_audit_logs')
      .select('*')
      .in('server_id', serverIds)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const memberRows = membersRes.data || [];
  const channelRows = channelsRes.data || [];
  const emojiRows = emojisRes.data || [];
  const channelIds = channelRows.map((c) => String(c.id));

  const chPermsRes =
    channelIds.length > 0
      ? await client
          .from('loreverse_community_channel_permissions')
          .select('*')
          .in('channel_id', channelIds)
      : { data: [] };

  const chPermRows = chPermsRes.data || [];
  const roles = createStandardRoles();

  // Sync user's latest display name/avatar in their memberships
  if (displayName) {
    const myMemberships = memberRows.filter((m) => m.user_id === userId);
    for (const mem of myMemberships) {
      if (mem.display_name !== displayName || (avatarUrl !== undefined && mem.avatar_url !== avatarUrl)) {
        await client
          .from('loreverse_community_members')
          .update({
            display_name: displayName,
            avatar_url: avatarUrl ?? mem.avatar_url,
          })
          .eq('id', mem.id);
        mem.display_name = displayName;
        if (avatarUrl !== undefined) mem.avatar_url = avatarUrl;
      }
    }
  }

  const servers: DiscordServer[] = srvRows.map((s) => {
    const sId = String(s.id);
    const sMembers: ServerMember[] = memberRows
      .filter((m) => String(m.server_id) === sId)
      .map((m) => {
        const tier = (m.role_tier as RoleTier) || 'member';
        return {
          id: String(m.user_id),
          name: String(m.display_name),
          avatar: m.avatar_url ? String(m.avatar_url) : undefined,
          roleId: `role_${tier}`,
          tier,
          joinedAt: String(m.joined_at),
          bio: m.bio ? String(m.bio) : undefined,
          restriction: m.restricted_until
            ? {
                restrictedUntil: String(m.restricted_until),
                reason: String(m.restriction_reason || 'Хязгаарлагдсан'),
                restrictedById: String(m.restricted_by || ''),
                restrictedByName: 'Модератор',
                createdAt: String(m.joined_at),
              }
            : undefined,
        };
      });

    const sChannels: Channel[] = channelRows
      .filter((c) => String(c.server_id) === sId)
      .map((c) => {
        const cId = String(c.id);
        const perms = defaultChannelPermissions('open');
        const rowsForCh = chPermRows.filter((p) => String(p.channel_id) === cId);
        for (const row of rowsForCh) {
          const t = row.role_tier as RoleTier;
          if (t && perms[t]) {
            perms[t] = {
              canView: Boolean(row.can_view),
              canSend: Boolean(row.can_send),
              canModerate: Boolean(row.can_moderate),
            };
          }
        }
        const chEmojis: ChannelCustomEmoji[] = emojiRows
          .filter((e) => String(e.channel_id) === cId)
          .map((e) => ({
            id: String(e.id),
            serverId: String(e.server_id),
            channelId: String(e.channel_id),
            name: String(e.name),
            imageUrl: String(e.image_url),
            storagePath: String(e.storage_path),
            createdBy: e.created_by ? String(e.created_by) : undefined,
            createdAt: String(e.created_at),
          }));
        return {
          id: cId,
          name: String(c.name),
          category: String(c.category || 'Харилцаа'),
          type: (c.channel_type as ChannelType) || 'text',
          topic: c.topic ? String(c.topic) : undefined,
          ownerId: c.owner_id ? String(c.owner_id) : String(s.owner_id),
          profileImageUrl: c.profile_image_url ? String(c.profile_image_url) : undefined,
          bannerUrl: c.banner_url ? String(c.banner_url) : undefined,
          customEmojis: chEmojis,
          permissions: perms,
        };
      });

    return {
      id: sId,
      name: String(s.name),
      description: String(s.description || ''),
      iconUrl: s.icon_url ? String(s.icon_url) : undefined,
      bannerUrl: s.banner_url ? String(s.banner_url) : undefined,
      accentColor: String(s.accent_color || '#5865F2'),
      shortCode: String(s.short_code || 'LV'),
      ownerId: String(s.owner_id),
      ownerClaimed: true,
      inviteCode: String(s.invite_code),
      roles,
      channels: sChannels,
      members: sMembers,
      createdAt: String(s.created_at),
    };
  });

  const messages: ChatMessage[] = (messagesRes.data || []).map((m) => {
    const tier = (m.author_tier as RoleTier) || 'member';
    return {
      id: String(m.id),
      serverId: String(m.server_id),
      channelId: String(m.channel_id),
      authorId: String(m.author_id),
      authorName: String(m.author_name),
      authorAvatar: m.author_avatar ? String(m.author_avatar) : undefined,
      authorColor: TIER_COLORS[tier],
      authorTier: tier,
      content: String(m.content || ''),
      createdAt: String(m.created_at),
      editedAt: m.edited_at ? String(m.edited_at) : undefined,
      pinned: Boolean(m.pinned),
      replyToId: m.reply_to_id ? String(m.reply_to_id) : undefined,
      reactions: Array.isArray(m.reactions) ? (m.reactions as Reaction[]) : [],
      attachment: m.attachment ? (m.attachment as MessageAttachment) : undefined,
    };
  });

  const auditLogs: AuditLogEntry[] = (auditRes.data || []).map((l) => ({
    id: String(l.id),
    serverId: String(l.server_id),
    actorId: String(l.actor_id),
    actorName: String(l.actor_name),
    actorTier: (l.actor_tier as RoleTier) || 'member',
    action: l.action_type as AuditActionType,
    targetId: l.target_id ? String(l.target_id) : undefined,
    targetName: String(l.target_name),
    detail: String(l.detail),
    createdAt: String(l.created_at),
  }));

  return {
    migrationApplied: true,
    servers,
    messages,
    auditLogs,
  };
}

export async function createServerInSupabase(
  userJwt: string,
  user: VerifiedSupabaseUser,
  displayName: string,
  avatarUrl: string | undefined,
  payload: {
    name: string;
    description: string;
    template: ServerTemplate;
    accentColor: string;
  }
): Promise<{ server: DiscordServer; welcomeMessage?: ChatMessage }> {
  const client = getUserSupabaseClient(userJwt);
  const cleanName = payload.name.trim().slice(0, 40) || 'LOREVERSE Community';
  const words = cleanName.split(/\s+/).filter(Boolean);
  const shortCode =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : cleanName.slice(0, 2).toUpperCase();

  const inviteSlug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 18) || 'loreverse';
  const inviteCode = `${inviteSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const { data: srvData, error: srvErr } = await client
    .from('loreverse_community_servers')
    .insert({
      name: cleanName,
      description: payload.description.trim() || 'LOREVERSE хамт олны сервер.',
      short_code: shortCode,
      accent_color: payload.accentColor || '#5865F2',
      invite_code: inviteCode,
      owner_id: user.id,
    })
    .select('*')
    .single();

  if (srvErr || !srvData) {
    throw new Error(srvErr?.message || 'Сервер үүсгэж чадсангүй.');
  }

  const serverId = String(srvData.id);

  // Sync owner's display name/avatar on the auto-created member row
  await client
    .from('loreverse_community_members')
    .update({
      display_name: displayName || user.displayName,
      avatar_url: avatarUrl ?? user.avatarUrl ?? null,
    })
    .eq('server_id', serverId)
    .eq('user_id', user.id);

  const templateChannels = buildTemplateChannels(payload.template);
  const { data: chData, error: chErr } = await client
    .from('loreverse_community_channels')
    .insert(
      templateChannels.map((c) => ({
        server_id: serverId,
        owner_id: user.id,
        category: c.category,
        name: c.name,
        channel_type: c.type,
        topic: c.topic,
      }))
    )
    .select('*');

  if (chErr || !chData) {
    throw new Error(chErr?.message || 'Сувгууд үүсгэж чадсангүй.');
  }

  // Insert channel permissions for all 4 tiers
  const permRows: Array<{
    channel_id: string;
    role_tier: RoleTier;
    can_view: boolean;
    can_send: boolean;
    can_moderate: boolean;
  }> = [];

  chData.forEach((chRow, idx) => {
    const tplPerms = templateChannels[idx]?.permissions || defaultChannelPermissions('open');
    (['owner', 'admin', 'moderator', 'member'] as const).forEach((tier) => {
      permRows.push({
        channel_id: String(chRow.id),
        role_tier: tier,
        can_view: tplPerms[tier].canView,
        can_send: tplPerms[tier].canSend,
        can_moderate: tplPerms[tier].canModerate,
      });
    });
  });

  if (permRows.length > 0) {
    await client.from('loreverse_community_channel_permissions').insert(permRows);
  }

  let welcomeMessage: ChatMessage | undefined;
  const firstTextRow = chData.find((c) => c.channel_type === 'text');
  if (firstTextRow) {
    const { data: msgRow } = await client
      .from('loreverse_community_messages')
      .insert({
        server_id: serverId,
        channel_id: String(firstTextRow.id),
        author_id: user.id,
        author_name: displayName || user.displayName,
        author_avatar: avatarUrl ?? user.avatarUrl ?? null,
        author_tier: 'owner',
        content: `"${cleanName}" сервер амжилттай үүслээ. Та Owner эрхтэй бөгөөд Admin/Moderator эрх олгох, сувгийн зөвшөөрөл тохируулах боломжтой.`,
        pinned: true,
        reactions: [],
      })
      .select('*')
      .single();

    if (msgRow) {
      welcomeMessage = {
        id: String(msgRow.id),
        serverId,
        channelId: String(firstTextRow.id),
        authorId: user.id,
        authorName: String(msgRow.author_name),
        authorAvatar: msgRow.author_avatar ? String(msgRow.author_avatar) : undefined,
        authorColor: TIER_COLORS.owner,
        authorTier: 'owner',
        content: String(msgRow.content),
        createdAt: String(msgRow.created_at),
        pinned: true,
        reactions: [],
      };
    }
  }

  const hydrated = await loadUserSnapshotFromSupabase(
    userJwt,
    user.id,
    displayName,
    avatarUrl
  );
  const createdSrv = hydrated.servers.find((s) => s.id === serverId);
  if (!createdSrv) {
    throw new Error('Үүсгэсэн серверийг уншихад алдаа гарлаа.');
  }

  return { server: createdSrv, welcomeMessage };
}

export async function insertAuditLogInSupabase(
  userJwt: string,
  entry: {
    serverId: string;
    actorId: string;
    actorName: string;
    actorTier: RoleTier;
    action: AuditActionType;
    targetId?: string;
    targetName: string;
    detail: string;
  }
): Promise<AuditLogEntry | null> {
  const client = getUserSupabaseClient(userJwt);
  const { data, error } = await client
    .from('loreverse_community_audit_logs')
    .insert({
      server_id: entry.serverId,
      actor_id: entry.actorId,
      actor_name: entry.actorName,
      actor_tier: entry.actorTier,
      action_type: entry.action,
      target_id: entry.targetId || null,
      target_name: entry.targetName,
      detail: entry.detail,
    })
    .select('*')
    .single();

  if (error || !data) return null;

  return {
    id: String(data.id),
    serverId: String(data.server_id),
    actorId: String(data.actor_id),
    actorName: String(data.actor_name),
    actorTier: data.actor_tier as RoleTier,
    action: data.action_type as AuditActionType,
    targetId: data.target_id ? String(data.target_id) : undefined,
    targetName: String(data.target_name),
    detail: String(data.detail),
    createdAt: String(data.created_at),
  };
}

export async function getMemberTierInSupabase(
  userJwt: string,
  serverId: string,
  userId: string
): Promise<ServerMember | null> {
  const client = getUserSupabaseClient(userJwt);
  const { data, error } = await client
    .from('loreverse_community_members')
    .select('*')
    .eq('server_id', serverId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  const tier = (data.role_tier as RoleTier) || 'member';
  return {
    id: String(data.user_id),
    name: String(data.display_name),
    avatar: data.avatar_url ? String(data.avatar_url) : undefined,
    roleId: `role_${tier}`,
    tier,
    joinedAt: String(data.joined_at),
    bio: data.bio ? String(data.bio) : undefined,
    restriction: data.restricted_until
      ? {
          restrictedUntil: String(data.restricted_until),
          reason: String(data.restriction_reason || ''),
          restrictedById: String(data.restricted_by || ''),
          restrictedByName: 'Модератор',
          createdAt: String(data.joined_at),
        }
      : undefined,
  };
}

export async function getChannelContextInSupabase(
  userJwt: string,
  channelId: string,
  userId: string
): Promise<{
  channel: {
    id: string;
    server_id: string;
    name: string;
    owner_id: string | null;
    profile_image_url: string | null;
    profile_image_path: string | null;
    banner_url: string | null;
    banner_path: string | null;
  };
  member: ServerMember;
} | null> {
  const client = getUserSupabaseClient(userJwt);
  const { data: ch, error: chErr } = await client
    .from('loreverse_community_channels')
    .select(
      'id, server_id, name, owner_id, profile_image_url, profile_image_path, banner_url, banner_path'
    )
    .eq('id', channelId)
    .maybeSingle();

  if (chErr || !ch) return null;

  const member = await getMemberTierInSupabase(userJwt, String(ch.server_id), userId);
  if (!member) return null;

  return {
    channel: {
      id: String(ch.id),
      server_id: String(ch.server_id),
      name: String(ch.name),
      owner_id: ch.owner_id ? String(ch.owner_id) : null,
      profile_image_url: ch.profile_image_url ? String(ch.profile_image_url) : null,
      profile_image_path: ch.profile_image_path ? String(ch.profile_image_path) : null,
      banner_url: ch.banner_url ? String(ch.banner_url) : null,
      banner_path: ch.banner_path ? String(ch.banner_path) : null,
    },
    member,
  };
}

export function formatRoleChangeDetail(prev: RoleTier, next: RoleTier): string {
  return `${TIER_LABELS[prev]} → ${TIER_LABELS[next]}`;
}
