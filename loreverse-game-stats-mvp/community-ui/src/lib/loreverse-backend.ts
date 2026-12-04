import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ChatMessage, PersistedState, Server, UserProfile } from '../types';

declare global {
  interface Window {
    parent: Window & { loreverseGetAccessToken?: () => string | null };
  }
}

let client: SupabaseClient | null = null;
let accessToken: string | null = null;

export function getLoreverseToken(): string | null {
  try {
    return window.parent?.loreverseGetAccessToken?.() ?? null;
  } catch {
    return null;
  }
}

export async function connectLoreverse(): Promise<{ client: SupabaseClient; userId: string; user: UserProfile }> {
  const token = getLoreverseToken();
  if (!token) throw new Error('LOREVERSE бүртгэлээр нэвтэрсний дараа Community ашиглана уу.');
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
    id, displayName: name, username: row?.username || name.toLowerCase().replace(/\s+/g, '_'),
    status: row?.presence_status === 'busy' ? 'dnd' : row?.presence_status === 'away' ? 'idle' : 'online',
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
  const { data: serversData, error: serverError } = await client.from('community_servers')
    .select('id,name,description,icon_url,owner_id,is_public,created_at').order('created_at', { ascending: true });
  if (serverError) throw serverError;
  let serverRows = serversData ?? [];
  if (serverRows.some((s: any) => s.name === 'LOREVERSE' && s.description === 'Үндсэн чат')) {
    await client.rpc('community_join_loreverse_server');
  }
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
    description: row.description || '', memberCount: 0, onlineCount: 0, inviteCode: '',
    categories: [], channels: [], memberIds: [],
  }));
  serverRows = joinedRows;
  if (!serverIds.length) return { currentUser, users: { [userId]: currentUser }, servers: [], discoverServers, messages: {} };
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
      name: c.name, type: c.channel_type === 'announcement' ? 'announcement' : c.channel_type === 'voice' ? 'voice' : 'text',
      topic: c.description || undefined, voiceUserIds: [],
    }));
    return {
      id: row.id, name: row.name, shortName: row.name.split(/\s+/).map((w: string) => w[0]).join('').slice(0,2).toUpperCase(),
      iconBg: ['#5865f2','#23a55a','#eb459e','#f0b232'][index % 4], iconAccent: '#8ea1ff',
      bannerUrl: undefined, description: row.description || '', memberCount: ownMembers.length,
      onlineCount: ownMembers.length, inviteCode: '', categories: [
        { id: textCategory, name: 'ТЕКСТ СУВГУУД' }, { id: voiceCategory, name: 'ДУУТ СУВГУУД' },
      ], channels: mappedChannels, memberIds: ownMembers.map((m: any) => m.user_id),
      verified: row.name === 'LOREVERSE',
    };
  });
  return { currentUser, users, servers, discoverServers, messages };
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
    }).subscribe();
  return () => { void client?.removeChannel(channel); };
}
