import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ChatMessage, PersistedState, Server, UserProfile, UserStatus, FriendRequest, DirectMessageThread } from '../types';

let client: SupabaseClient | null = null;
let accessToken: string | null = null;

export function getLoreverseToken(): string | null {
  try {
    return (window.parent as Window & { loreverseGetAccessToken?: () => string | null })?.loreverseGetAccessToken?.() ?? null;
  } catch {
    return null;
  }
}

export async function connectLoreverse(): Promise<{ client: SupabaseClient; userId: string; user: UserProfile }> {
  const token = getLoreverseToken();
  if (!token) throw new Error('LOREVERSE бүртгэлээр нэвтэрсний дараа Нийгэмлэг хэсгийг ашиглана уу.');
  const configResponse = await fetch('/api/config', { cache: 'no-store' });
  if (!configResponse.ok) throw new Error('LOREVERSE серверийн тохиргоо ачаалсангүй.');
  const config = await configResponse.json() as { supabaseUrl?: string; supabaseAnonKey?: string; supabaseConfigured?: boolean };
  if (!config.supabaseConfigured || !config.supabaseUrl || !config.supabaseAnonKey) {
    throw new Error('LOREVERSE Supabase холболт бэлэн биш байна.');
  }
  accessToken = token;
  client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  await client.realtime.setAuth(token);
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Error('Нэвтрэлтийн токен баталгаажаагүй байна.');
  const meta = data.user.user_metadata ?? {};
  const displayName = String(meta.display_name ?? meta.full_name ?? meta.name ?? data.user.email?.split('@')[0] ?? 'LOREVERSE хэрэглэгч');
  const user: UserProfile = {
    id: data.user.id, displayName, username: String(meta.username ?? displayName.toLowerCase().replace(/\s+/g, '_')),
    status: 'online', avatarBg: '#5865f2', avatarAccent: '#8ea1ff', initials: displayName.slice(0,2).toUpperCase(),
    bannerColor: '#4752c4', role: 'member', roles: [], bio: '', joinedAt: new Date(data.user.created_at).toLocaleDateString('mn-MN'),
    isCurrentUser: true,
  };
  return { client, userId: data.user.id, user };
}

function mapUser(id: string, row: any, isCurrent = false): UserProfile {
  const name = row?.display_name || row?.username || 'LOREVERSE хэрэглэгч';
  return {
    id, displayName: name, username: row?.username || name.toLowerCase().replace(/\s+/g, '_'), avatarUrl: row?.avatar_url || undefined,
    status: row?.presence_status === 'dnd' ? 'dnd' : row?.presence_status === 'away' ? 'idle' : row?.presence_status === 'invisible' ? 'offline' : 'online',
    avatarBg: '#5865f2', avatarAccent: '#8ea1ff', initials: name.slice(0,2).toUpperCase(),
    bannerColor: '#4752c4', role: 'member', roles: [], bio: row?.bio || '',
    joinedAt: row?.created_at ? new Date(row.created_at).toLocaleDateString('mn-MN') : '',
    isCurrentUser: isCurrent, activity: row?.playing_game_name || undefined,
  };
}

function mapMessage(row: any): ChatMessage {
  return {
    id: row.id, channelId: row.channel_id, authorId: row.author_id, content: row.body,
    timestamp: new Date(row.created_at).getTime(), editedAt: row.edited_at ? new Date(row.edited_at).getTime() : undefined,
    reactions: [],
  };
}

export async function loadLoreverseWorkspace(userId: string, currentUser: UserProfile): Promise<Pick<PersistedState, 'currentUser'|'users'|'servers'|'discoverServers'|'messages'>> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  // The RPC safely joins the canonical LOREVERSE server if it exists; it is idempotent.
  await client.rpc('community_join_loreverse_server');
  const { data: serversData, error: serverError } = await client.from('community_servers')
    .select('id,name,description,icon_url,banner_url,owner_id,is_public,created_at').order('created_at', { ascending: true });
  if (serverError) throw serverError;
  let serverRows = serversData ?? [];
  const { data: membershipsData } = await client.from('community_server_members')
    .select('server_id,user_id,role').eq('user_id', userId);
  const currentUserMemberships = membershipsData ?? [];
  const joinedServerIds = new Set(currentUserMemberships.map((m: any) => m.server_id));
  const joinedRows = serverRows.filter((s: any) => joinedServerIds.has(s.id));
  const discoverRows = serverRows.filter((s: any) => !joinedServerIds.has(s.id) && s.is_public);
  const serverIds = joinedRows.map((s: any) => s.id);
  const discoverServers: Server[] = discoverRows.map((row: any, index: number) => ({
    id: row.id, name: row.name, shortName: row.name.split(/\\s+/).map((w: string) => w[0]).join('').slice(0,2).toUpperCase(),
    iconBg: ['#5865f2','#23a55a','#eb459e','#f0b232'][index % 4], iconAccent: '#8ea1ff',
    iconUrl: row.icon_url || undefined, bannerUrl: row.banner_url || undefined,
    description: row.description || '', memberCount: 0, onlineCount: 0, inviteCode: '',
    categories: [], channels: [], memberIds: [],
  }));
  serverRows = joinedRows;
  if (!serverIds.length) {
    const { data: ownProfile } = await client.from('user_profiles').select('user_id,username,display_name,avatar_url,bio,presence_status,playing_game_name,created_at').eq('user_id', userId).maybeSingle();
    const profileUser = ownProfile ? mapUser(userId, ownProfile, true) : currentUser;
    return { currentUser: profileUser, users: { [userId]: profileUser }, servers: [], discoverServers, messages: {} };
  }
  const [{ data: channelsData, error: channelError }, { data: rosterData }] = await Promise.all([
    client.from('community_channels').select('id,server_id,name,description,channel_type,is_private,position').in('server_id', serverIds).order('position', { ascending: true }),
    client.from('community_server_members').select('server_id,user_id,role').in('server_id', serverIds),
  ]);
  if (channelError) throw channelError;
  const channels = channelsData ?? [];
  const memberships = rosterData ?? [];
  const memberIds = [...new Set(memberships.map((m: any) => m.user_id).concat(userId))];
  const { data: profiles } = await client.from('user_profiles').select('user_id,username,display_name,avatar_url,bio,presence_status,playing_game_name,created_at').in('user_id', memberIds);
  const users: Record<string, UserProfile> = { [userId]: currentUser };
  for (const row of profiles ?? []) users[row.user_id] = mapUser(row.user_id, row, row.user_id === userId);
  for (const id of memberIds) if (!users[id]) users[id] = mapUser(id, null, id === userId);
  const channelIds = channels.map((c: any) => c.id);
  const { data: messagesData, error: messagesError } = channelIds.length
    ? await client.from('community_messages').select('id,channel_id,author_id,body,created_at,edited_at').in('channel_id', channelIds).is('deleted_at', null).order('created_at', { ascending: true }).limit(1000)
    : { data: [], error: null };
  if (messagesError) throw messagesError;
  const messages: Record<string, ChatMessage[]> = {};
  for (const channel of channels) messages[channel.id] = [];
  for (const row of messagesData ?? []) (messages[row.channel_id] ??= []).push(mapMessage(row));
  const servers: Server[] = serverRows.map((row: any, index: number) => {
    const ownChannels = channels.filter((c: any) => c.server_id === row.id);
    const ownMembers = memberships.filter((m: any) => m.server_id === row.id);
    const textCategory = `text-${row.id}`, voiceCategory = `voice-${row.id}`;
    const mappedChannels = ownChannels.map((c: any) => ({
      id: c.id, serverId: row.id, categoryId: c.channel_type === 'voice' ? voiceCategory : textCategory,
      name: c.name, type: (c.channel_type === 'announcement' ? 'announcement' : c.channel_type === 'voice' ? 'voice' : 'text') as Server['channels'][number]['type'],
      topic: c.description || undefined, voiceUserIds: [],
    }));
    return {
      id: row.id, ownerId: row.owner_id, name: row.name, shortName: row.name.split(/\s+/).map((w: string) => w[0]).join('').slice(0,2).toUpperCase(),
      iconBg: ['#5865f2','#23a55a','#eb459e','#f0b232'][index % 4], iconAccent: '#8ea1ff',
      iconUrl: row.icon_url || undefined, bannerUrl: row.banner_url || undefined, description: row.description || '', memberCount: ownMembers.length,
      onlineCount: ownMembers.length, inviteCode: '', categories: [
        { id: textCategory, name: 'ТЕКСТ СУВГУУД' }, { id: voiceCategory, name: 'ДУУТ СУВГУУД' },
      ], channels: mappedChannels, memberIds: ownMembers.map((m: any) => m.user_id),
      verified: row.name === 'LOREVERSE',
    };
  });
  return { currentUser: users[userId] || currentUser, users, servers, discoverServers, messages };
}

function mapDirectMessage(row: any, channelId: string): ChatMessage {
  return { id: row.id, channelId, authorId: row.sender_id, content: row.body, timestamp: new Date(row.created_at).getTime(), reactions: [] };
}

export async function loadDirectWorkspace(userId: string): Promise<{ dmThreads: DirectMessageThread[]; friendIds: string[]; friendRequests: FriendRequest[]; users: Record<string, UserProfile>; messages: Record<string, ChatMessage[]> }> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const [{ data: conversations, error: convError }, { data: requests, error: reqError }] = await Promise.all([
    client.from('direct_conversations').select('id,user_one,user_two,created_at')
      .or(`user_one.eq.${userId},user_two.eq.${userId}`).order('created_at', { ascending: false }),
    client.from('friend_requests').select('id,requester_id,addressee_id,status,created_at')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`).order('created_at', { ascending: false }),
  ]);
  if (convError) throw convError;
  if (reqError) throw reqError;
  const convRows = conversations ?? [];
  const requestRows = requests ?? [];
  const participantIds = [...new Set([
    ...convRows.map((c: any) => c.user_one === userId ? c.user_two : c.user_one),
    ...requestRows.map((r: any) => r.requester_id === userId ? r.addressee_id : r.requester_id),
  ])];
  const { data: profiles, error: profileError } = participantIds.length
    ? await client.from('user_profiles').select('user_id,username,display_name,avatar_url,bio,presence_status,playing_game_name,created_at').in('user_id', participantIds)
    : { data: [], error: null };
  if (profileError) throw profileError;
  const users: Record<string, UserProfile> = {};
  for (const row of profiles ?? []) users[row.user_id] = mapUser(row.user_id, row);
  const friendIds = requestRows.filter((r: any) => r.status === 'accepted')
    .map((r: any) => r.requester_id === userId ? r.addressee_id : r.requester_id);
  const friendRequests: FriendRequest[] = requestRows.filter((r: any) => r.status === 'pending').map((r: any) => ({
    id: r.id, userId: r.requester_id === userId ? r.addressee_id : r.requester_id,
    direction: r.requester_id === userId ? 'outgoing' : 'incoming', createdAt: new Date(r.created_at).toLocaleDateString('mn-MN'),
  }));
  const dmThreads: DirectMessageThread[] = convRows.map((c: any) => ({
    id: c.id, participantId: c.user_one === userId ? c.user_two : c.user_one,
  }));
  const messages: Record<string, ChatMessage[]> = {};
  for (const conv of convRows) messages[conv.id] = [];
  if (convRows.length) {
    const { data: dmRows, error: dmError } = await client.from('direct_messages')
      .select('id,conversation_id,sender_id,body,created_at,read_at')
      .in('conversation_id', convRows.map((c: any) => c.id)).order('created_at', { ascending: true }).limit(1000);
    if (dmError) throw dmError;
    for (const row of dmRows ?? []) (messages[row.conversation_id] ??= []).push(mapDirectMessage(row, row.conversation_id));
  }
  return { dmThreads, friendIds, friendRequests, users, messages };
}

export async function getOrCreateDirectConversation(userId: string, targetId: string): Promise<string> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { data: existing, error: findError } = await client.from('direct_conversations').select('id,user_one,user_two')
    .or(`and(user_one.eq.${userId},user_two.eq.${targetId}),and(user_one.eq.${targetId},user_two.eq.${userId})`).limit(1).maybeSingle();
  if (findError) throw findError;
  if (existing) return existing.id;
  const [user_one, user_two] = [userId, targetId].sort();
  const { data, error } = await client.from('direct_conversations').insert({ user_one, user_two }).select('id').single();
  if (error) {
    const { data: retry } = await client.from('direct_conversations').select('id')
      .or(`and(user_one.eq.${user_one},user_two.eq.${user_two})`).limit(1).maybeSingle();
    if (retry) return retry.id;
    throw error;
  }
  return data.id;
}

export async function sendLoreverseDirectMessage(conversationId: string, senderId: string, body: string): Promise<ChatMessage> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { data, error } = await client.from('direct_messages').insert({ conversation_id: conversationId, sender_id: senderId, body })
    .select('id,conversation_id,sender_id,body,created_at').single();
  if (error) throw error;
  return mapDirectMessage(data, conversationId);
}

export async function sendLoreverseFriendRequest(username: string): Promise<UserProfile> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const userId = (await client.auth.getUser(accessToken ?? undefined)).data.user?.id;
  if (!userId) throw new Error('Нэвтрэлтийн хэрэглэгч олдсонгүй.');
  const clean = username.replace(/^@/, '').trim();
  const { data: target, error: findError } = await client.from('user_profiles')
    .select('user_id,username,display_name,avatar_url,bio,presence_status,playing_game_name,created_at')
    .eq('is_public', true).ilike('username', clean).limit(1).maybeSingle();
  if (findError) throw findError;
  if (!target) throw new Error(`“${username}” нэртэй нийтийн хэрэглэгч олдсонгүй.`);
  if (target.user_id === userId) throw new Error('Өөртөө найзын хүсэлт илгээх боломжгүй.');
  const { error } = await client.from('friend_requests').insert({ requester_id: userId, addressee_id: target.user_id, status: 'pending' });
  if (error) throw error;
  return mapUser(target.user_id, target);
}

export async function respondLoreverseFriendRequest(requestId: string, status: 'accepted'|'rejected'): Promise<void> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { error } = await client.from('friend_requests').update({ status, updated_at: new Date().toISOString() }).eq('id', requestId);
  if (error) throw error;
}

export async function updateLoreversePresence(status: UserStatus, profile: UserProfile): Promise<void> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const userId = (await client.auth.getUser(accessToken ?? undefined)).data.user?.id;
  if (!userId) throw new Error('Нэвтрэлтийн хэрэглэгч олдсонгүй.');
  const { data: existing, error: readError } = await client.from('user_profiles').select('*').eq('user_id', userId).maybeSingle();
  if (readError) throw readError;
  const presence_status = status === 'idle' ? 'away' : status === 'dnd' ? 'dnd' : status === 'offline' ? 'invisible' : 'online';
  const patch = {
    ...(existing ?? {}), user_id: userId, display_name: profile.displayName,
    avatar_url: existing?.avatar_url ?? '', bio: existing?.bio ?? profile.bio ?? '',
    country: existing?.country ?? '', player_type: existing?.player_type ?? 'casual',
    favorite_game_ids: existing?.favorite_game_ids ?? [], platforms: existing?.platforms ?? [],
    social_links: existing?.social_links ?? {}, is_public: existing?.is_public ?? true,
    presence_status, playing_game_id: '', playing_game_name: '', updated_at: new Date().toISOString(),
  };
  const { error } = await client.from('user_profiles').upsert(patch, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function sendLoreverseMessage(channelId: string, authorId: string, body: string): Promise<ChatMessage> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { data, error } = await client.from('community_messages')
    .insert({ channel_id: channelId, author_id: authorId, body }).select('id,channel_id,author_id,body,created_at,edited_at').single();
  if (error) throw error;
  return mapMessage(data);
}

export async function createLoreverseServer(name: string, description: string): Promise<string> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { data, error } = await client.rpc('community_create_server', { p_name: name, p_description: description });
  if (error) throw error;
  return String(data);
}

export async function uploadLoreverseServerMedia(serverId: string, iconFile?: File, bannerFile?: File): Promise<void> {
  if (!client || !accessToken) throw new Error('Supabase холболт эхлээгүй байна.');
  if (!iconFile && !bannerFile) return;
  const { data: authData, error: authError } = await client.auth.getUser(accessToken);
  if (authError || !authData.user) throw new Error('Хэрэглэгчийн эрх баталгаажаагүй байна.');
  const userId = authData.user.id;
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const uploadOne = async (file: File, kind: 'icon' | 'banner') => {
    if (!allowed.includes(file.type)) throw new Error('Зөвхөн JPG, PNG, WEBP эсвэл GIF зураг оруулна уу.');
    if (file.size > 8 * 1024 * 1024) throw new Error('Зургийн хэмжээ 8 МБ-аас бага байх ёстой.');
    const ext = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
    const path = `${userId}/${serverId}/${kind}-${Date.now()}.${ext}`;
    const { data, error } = await client!.storage.from('community-server-media').upload(path, file, {
      cacheControl: '3600', contentType: file.type, upsert: false,
    });
    if (error) throw error;
    return client!.storage.from('community-server-media').getPublicUrl(data.path).data.publicUrl;
  };
  const [iconUrl, bannerUrl] = await Promise.all([
    iconFile ? uploadOne(iconFile, 'icon') : Promise.resolve(undefined),
    bannerFile ? uploadOne(bannerFile, 'banner') : Promise.resolve(undefined),
  ]);
  const patch: Record<string, string> = {};
  if (iconUrl) patch.icon_url = iconUrl;
  if (bannerUrl) patch.banner_url = bannerUrl;
  const { error } = await client.from('community_servers').update(patch).eq('id', serverId);
  if (error) throw error;
}



export async function updateLoreverseServerDetails(serverId: string, name: string, description: string): Promise<void> {
  if (!client || !accessToken) throw new Error('LOREVERSE бүртгэлээр нэвтэрнэ үү.');
  const { data: authData, error: authError } = await client.auth.getUser(accessToken);
  if (authError || !authData.user) throw new Error('Хэрэглэгчийн эрх баталгаажаагүй байна.');
  const { error } = await client.from('community_servers').update({ name, description }).eq('id', serverId);
  if (error) throw error;
}

export async function createLoreverseChannel(serverId: string, name: string, type: string, description: string): Promise<string> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { data, error } = await client.from('community_channels')
    .insert({ server_id: serverId, name, description, channel_type: type === 'voice' ? 'voice' : type === 'announcement' ? 'announcement' : 'text', is_private: false, position: 100 })
    .select('id').single();
  if (error) throw error;
  return data.id;
}

export async function joinLoreverseServer(serverId: string): Promise<void> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { error } = await client.rpc('community_join_public_server', { p_server_id: serverId });
  if (error) throw error;
}

export function subscribeLoreverseMessages(onMessage: (message: ChatMessage) => void) {
  if (!client) return () => {};
  const channel = client.channel('loreverse-discord-community')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_messages' }, (payload) => {
      onMessage(mapMessage(payload.new));
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, (payload) => {
      const row = payload.new as any;
      onMessage(mapDirectMessage(row, row.conversation_id));
    }).subscribe();
  return () => { void client?.removeChannel(channel); };
}


export interface LoreverseServerMember {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  role: 'owner' | 'admin' | 'moderator' | 'member';
}

export async function loadLoreverseServerMembers(serverId: string): Promise<LoreverseServerMember[]> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { data: memberships, error } = await client
    .from('community_server_members')
    .select('user_id,role')
    .eq('server_id', serverId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  const ids = (memberships ?? []).map((row: any) => row.user_id);
  const { data: profiles, error: profileError } = ids.length
    ? await client.from('user_profiles').select('user_id,username,display_name,avatar_url').in('user_id', ids)
    : { data: [], error: null };
  if (profileError) throw profileError;
  const byId = new Map((profiles ?? []).map((row: any) => [row.user_id, row]));
  return (memberships ?? []).map((row: any) => {
    const profile = byId.get(row.user_id) as any;
    const displayName = profile?.display_name || profile?.username || 'LOREVERSE хэрэглэгч';
    return {
      userId: row.user_id,
      displayName,
      username: profile?.username || '',
      avatarUrl: profile?.avatar_url || undefined,
      role: row.role,
    };
  });
}

export async function setLoreverseServerMemberRole(
  serverId: string,
  userId: string,
  role: 'admin' | 'moderator' | 'member',
): Promise<void> {
  if (!client) throw new Error('Supabase холболт эхлээгүй байна.');
  const { data, error } = await client
    .from('community_server_members')
    .update({ role })
    .eq('server_id', serverId)
    .eq('user_id', userId)
    .select('user_id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Эрх өөрчлөх боломжгүй. Та серверийн эзэмшигч эсэхээ шалгана уу.');
}
