/**
 * LOREVERSE Community API adapter.
 *
 * This module is deliberately separate from the supplied visual components.
 * It maps the existing API contract into the imported UI's view-model types.
 * It does not own Supabase sessions: the host must pass the current access token.
 */
import type { Channel, Server, UserProfile, ChatMessage } from "../types";

export interface LoreverseRoom {
  id: string;
  title: string;
  description: string;
  gameId: string;
  gameName: string;
  visibility: "public" | "private";
  maxMembers: number;
  status: "open" | "closed";
  voiceEnabled: boolean;
  logoUrl: string | null;
  memberCount: number;
  createdBy: string;
  createdAt: string;
  isMember?: boolean;
  role?: "owner" | "admin" | "moderator" | "member";
}

export interface LoreverseRoomMember {
  room_id: string;
  user_id: string;
  role: "owner" | "admin" | "moderator" | "member";
  joined_at: string;
  isOwner: boolean;
  profile: {
    user_id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
}

export interface LoreverseRoomMessage {
  id: string;
  room_id: string;
  author_id: string;
  body: string;
  media?: Array<{ url: string; type: "image" | "video" }>;
  created_at: string;
  author: LoreverseRoomMember["profile"];
}

export interface LoreverseApiOptions {
  /** Defaults to same-origin, where the Express app serves /api. */
  baseUrl?: string;
  /** Return the current Supabase access token; do not pass a service-role key. */
  getAccessToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

const PALETTE = [
  ["#5865f2", "#8ea1ff"],
  ["#23a55a", "#6ee7a8"],
  ["#d94645", "#fca5a5"],
  ["#be3a6d", "#f9a8d4"],
  ["#d97706", "#fcd34d"],
  ["#0284c7", "#7dd3fc"],
  ["#6d28d9", "#c4b5fd"],
] as const;

function stableIndex(value: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(hash) % length;
}

function initials(value: string): string {
  return value.trim().split(/\s+/).map((part) => part[0] ?? "").join("").slice(0, 2).toUpperCase() || "LR";
}

export function mapRoomToServer(room: LoreverseRoom): Server {
  const [iconBg, iconAccent] = PALETTE[stableIndex(room.id, PALETTE.length)];
  const channel: Channel = {
    id: room.id,
    serverId: room.id,
    categoryId: `${room.id}:text`,
    name: "general",
    type: "text",
    topic: room.description || undefined,
  };

  return {
    id: room.id,
    name: room.title,
    shortName: initials(room.title),
    iconBg,
    iconAccent,
    bannerUrl: room.logoUrl ?? undefined,
    description: room.description,
    memberCount: room.memberCount,
    onlineCount: 0,
    inviteCode: "",
    categories: [{ id: `${room.id}:text`, name: "TEXT CHANNELS" }],
    channels: [channel],
    memberIds: [],
    categoryTag: room.gameName,
    verified: false,
  };
}

export function mapRoomMember(member: LoreverseRoomMember): UserProfile {
  const profile = member.profile;
  const displayName = profile?.display_name?.trim() || profile?.username?.trim() || "LOREVERSE хэрэглэгч";
  const role = member.isOwner || member.role === "admin" ? "admin" : member.role === "moderator" ? "mod" : "member";
  const [avatarBg, avatarAccent] = PALETTE[stableIndex(member.user_id, PALETTE.length)];

  return {
    id: member.user_id,
    displayName,
    username: profile?.username || member.user_id,
    status: "offline",
    avatarBg,
    avatarAccent,
    initials: initials(displayName),
    bannerColor: avatarBg,
    role,
    roleLabel: member.isOwner ? "Эзэмшигч" : role === "admin" ? "Админ" : role === "mod" ? "Модератор" : "Гишүүн",
    roleColor: avatarAccent,
    roles: [{ name: member.isOwner ? "Эзэмшигч" : role === "admin" ? "Админ" : role === "mod" ? "Модератор" : "Гишүүн", color: avatarAccent }],
    bio: "",
    joinedAt: member.joined_at,
  };
}

/** Room messages cannot be enabled until the database media-column mismatch is resolved. */
export const ROOM_MESSAGE_PERSISTENCE_READY = false;

export class LoreverseApi {
  private readonly baseUrl: string;
  private readonly getAccessToken: LoreverseApiOptions["getAccessToken"];
  private readonly fetchImpl: typeof fetch;

  constructor(options: LoreverseApiOptions) {
    this.baseUrl = (options.baseUrl ?? "").replace(/\/$/, "");
    this.getAccessToken = options.getAccessToken;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(path: string, init: RequestInit = {}, authenticated = true): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

    if (authenticated) {
      const token = await this.getAccessToken();
      if (!token) throw new Error("LOREVERSE-д нэвтрэх шаардлагатай.");
      headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await this.fetchImpl(`${this.baseUrl}/api${path}`, { ...init, headers });
    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { error?: string; message?: string } | null;
      throw new Error(payload?.error || payload?.message || `LOREVERSE API алдаа (${response.status})`);
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }

  async getMe(): Promise<{ user: { id: string; email: string | null; userMetadata: Record<string, unknown> } }> {
    return this.request("/me");
  }

  async listRooms(): Promise<LoreverseRoom[]> {
    const result = await this.request<{ rooms: LoreverseRoom[] }>("/community/rooms");
    return result.rooms;
  }

  async listMyRooms(): Promise<LoreverseRoom[]> {
    const result = await this.request<{ rooms: LoreverseRoom[] }>("/community/rooms/mine");
    return result.rooms;
  }

  async createRoom(input: {
    title: string;
    description?: string;
    gameId: string;
    gameName: string;
    visibility?: "public" | "private";
    maxMembers?: number;
    voiceEnabled?: boolean;
  }): Promise<{ room: LoreverseRoom; inviteCode: string | null }> {
    return this.request("/community/rooms", { method: "POST", body: JSON.stringify(input) });
  }

  async joinRoom(roomId: string, inviteCode?: string): Promise<{ result: unknown }> {
    return this.request(`/community/rooms/${encodeURIComponent(roomId)}/join`, {
      method: "POST",
      body: JSON.stringify({ inviteCode: inviteCode ?? "" }),
    });
  }

  async leaveRoom(roomId: string): Promise<{ left: boolean }> {
    return this.request(`/community/rooms/${encodeURIComponent(roomId)}/leave`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  async listMembers(roomId: string): Promise<UserProfile[]> {
    const result = await this.request<{ members: LoreverseRoomMember[] }>(
      `/community/rooms/${encodeURIComponent(roomId)}/members`,
    );
    return result.members.map(mapRoomMember);
  }

  async sendPresence(): Promise<void> {
    await this.request<void>("/community/presence", { method: "POST", body: JSON.stringify({}) });
  }

  async listOnlinePlayers(): Promise<unknown[]> {
    const result = await this.request<{ players: unknown[] }>("/community/players", {}, false);
    return result.players;
  }

  async listCommunityPosts(): Promise<unknown[]> {
    const result = await this.request<{ posts: unknown[] }>("/community/posts", {}, false);
    return result.posts;
  }

  async createCommunityPost(input: {
    body: string;
    gameSlug?: string;
    category?: "discussion" | "news" | "question" | "guide" | "fanart" | "event";
    spoilerLevel?: "none" | "minor" | "major";
    roomId?: string | null;
    media?: Array<{ url: string; type: "image" | "video" }>;
  }): Promise<{ post?: unknown; status?: string; message?: string }> {
    return this.request("/community/posts", { method: "POST", body: JSON.stringify(input) });
  }

  async commentOnPost(postId: string, body: string): Promise<{ comment: unknown }> {
    return this.request(`/community/posts/${encodeURIComponent(postId)}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
  }

  /**
   * Deliberately guarded: current checked-in migration omits
   * community_room_messages.media although the route selects/inserts it.
   */
  async listRoomMessages(_roomId: string): Promise<ChatMessage[]> {
    if (!ROOM_MESSAGE_PERSISTENCE_READY) {
      throw new Error("Өрөөний мессежийн өгөгдлийн схемийг шалгаж засах хүртэл мессежийн холболт хаалттай.");
    }
    return [];
  }
}
