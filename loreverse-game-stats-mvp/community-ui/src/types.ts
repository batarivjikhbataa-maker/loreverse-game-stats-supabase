export type UserStatus = 'online' | 'idle' | 'dnd' | 'offline';

export type ThemeMode = 'dark' | 'onyx' | 'light';

export type MessageDensity = 'cozy' | 'compact';

export type RoleGroup = 'admin' | 'mod' | 'bot' | 'member';

export interface UserProfile {
  id: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  status: UserStatus;
  avatarBg: string;
  avatarAccent: string;
  initials: string;
  bannerColor: string;
  role: RoleGroup;
  roleLabel?: string;
  roleColor?: string;
  roles: Array<{ name: string; color: string }>;
  activity?: string;
  customStatus?: string;
  bio: string;
  joinedAt: string;
  isBot?: boolean;
  isCurrentUser?: boolean;
}

export interface MessageAttachment {
  id: string;
  type: 'image' | 'sticker';
  url?: string;
  stickerId?: string;
  name: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface MessageEmbed {
  siteName?: string;
  title: string;
  description: string;
  url?: string;
  accentColor?: string;
  fields?: Array<{ label: string; value: string }>;
  imageUrl?: string;
}

export interface MessagePoll {
  question: string;
  options: Array<{
    id: string;
    label: string;
    voterIds: string[];
  }>;
  multiple?: boolean;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  timestamp: number;
  editedAt?: number;
  replyToId?: string;
  reactions: MessageReaction[];
  attachments?: MessageAttachment[];
  embed?: MessageEmbed;
  poll?: MessagePoll;
  pinned?: boolean;
  threadTitle?: string;
  threadRepliesCount?: number;
  systemText?: string;
}

export type ChannelType = 'text' | 'voice' | 'announcement';

export interface Channel {
  id: string;
  serverId: string;
  categoryId: string;
  name: string;
  type: ChannelType;
  topic?: string;
  unread?: boolean;
  mentions?: number;
  voiceUserIds?: string[];
  bitrate?: string;
  userLimit?: number;
}

export interface ChannelCategory {
  id: string;
  name: string;
  collapsed?: boolean;
}

export interface Server {
  id: string;
  name: string;
  shortName: string;
  iconBg: string;
  iconAccent: string;
  bannerUrl?: string;
  description: string;
  memberCount: number;
  onlineCount: number;
  inviteCode: string;
  categories: ChannelCategory[];
  channels: Channel[];
  memberIds: string[];
  categoryTag?: string;
  verified?: boolean;
  currentUserRole?: 'owner' | 'admin' | 'moderator' | 'member';
}

export interface DirectMessageThread {
  id: string;
  participantId: string;
  unread?: boolean;
  mentions?: number;
  hidden?: boolean;
}

export interface FriendRequest {
  id: string;
  userId: string;
  direction: 'incoming' | 'outgoing';
  createdAt: string;
}

export interface VoiceConnection {
  channelId: string;
  serverId: string | 'dm';
  channelName: string;
  serverName: string;
  connectedAt: number;
  videoOn: boolean;
  screenSharing: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  density: MessageDensity;
  soundEnabled: boolean;
  autoReplyEnabled: boolean;
  showMemberList: boolean;
  fontSize: 'sm' | 'md' | 'lg';
}

export interface PersistedState {
  currentUser: UserProfile;
  users: Record<string, UserProfile>;
  servers: Server[];
  discoverServers: Server[];
  dmThreads: DirectMessageThread[];
  friendIds: string[];
  friendRequests: FriendRequest[];
  messages: Record<string, ChatMessage[]>;
  mutedChannelIds: string[];
  userNotes: Record<string, string>;
  settings: AppSettings;
}

export interface StickerDef {
  id: string;
  label: string;
  subtitle: string;
  bg: string;
  accent: string;
  emoji: string;
}
