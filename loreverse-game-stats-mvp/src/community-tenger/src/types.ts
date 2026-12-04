export type ChannelType = 'text' | 'voice';

export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export type ServerTemplate = 'gaming' | 'tech' | 'friends' | 'blank';

/**
 * 4 strict server role tiers:
 * 1. owner     - All permissions, transfer ownership, delete server, grant/revoke admin
 * 2. admin     - Manage server settings, channels, channel permissions, moderator/member roles
 * 3. moderator - Delete messages, restrict/mute members, pin messages
 * 4. member    - Access & chat in permitted channels
 */
export type RoleTier = 'owner' | 'admin' | 'moderator' | 'member';

export interface Role {
  id: string;
  tier: RoleTier;
  name: string;
  color: string;
  position: number;
  permissions: {
    transferOwnership: boolean;
    deleteServer: boolean;
    manageAdmins: boolean;
    manageServerSettings: boolean;
    manageChannels: boolean;
    manageRoles: boolean;
    moderateMembers: boolean;
    deleteMessages: boolean;
    pinMessages: boolean;
  };
}

export interface ChannelRolePermission {
  canView: boolean;
  canSend: boolean;
  canModerate: boolean;
}

export type ChannelPermissionsMap = Record<RoleTier, ChannelRolePermission>;

export interface ChannelCustomEmoji {
  id: string;
  serverId: string;
  channelId: string;
  name: string;
  imageUrl: string;
  storagePath: string;
  createdBy?: string;
  createdAt: string;
}

export interface Channel {
  id: string;
  name: string;
  category: string;
  type: ChannelType;
  topic?: string;
  ownerId?: string;
  profileImageUrl?: string;
  bannerUrl?: string;
  customEmojis: ChannelCustomEmoji[];
  permissions: ChannelPermissionsMap;
}

export interface Reaction {
  emoji: string;
  userIds: string[];
}

export interface MessageAttachment {
  name: string;
  type: 'image' | 'file';
  url: string;
  sizeLabel: string;
}

export interface ChatMessage {
  id: string;
  serverId: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  authorColor?: string;
  authorTier?: RoleTier;
  content: string;
  createdAt: string;
  editedAt?: string;
  pinned?: boolean;
  replyToId?: string;
  reactions: Reaction[];
  attachment?: MessageAttachment;
}

export interface MemberRestriction {
  restrictedUntil: string; // ISO timestamp or '9999-12-31T23:59:59.000Z' for indefinite
  reason: string;
  restrictedById: string;
  restrictedByName: string;
  createdAt: string;
}

export interface ServerMember {
  id: string;
  name: string;
  avatar?: string;
  roleId: string;
  tier: RoleTier;
  joinedAt: string;
  bio?: string;
  restriction?: MemberRestriction;
  isSystemSeed?: boolean;
}

export type AuditActionType =
  | 'ADMIN_GRANTED'
  | 'ADMIN_REVOKED'
  | 'ROLE_CHANGED'
  | 'OWNERSHIP_TRANSFERRED'
  | 'SERVER_DELETED'
  | 'SERVER_UPDATED'
  | 'CHANNEL_CREATED'
  | 'CHANNEL_DELETED'
  | 'CHANNEL_PERMISSION_UPDATED'
  | 'CHANNEL_MEDIA_UPDATED'
  | 'CHANNEL_MEDIA_DELETED'
  | 'CHANNEL_EMOJI_CREATED'
  | 'CHANNEL_EMOJI_DELETED'
  | 'MEMBER_RESTRICTED'
  | 'MEMBER_UNRESTRICTED'
  | 'MESSAGE_DELETED';

export interface AuditLogEntry {
  id: string;
  serverId: string;
  actorId: string;
  actorName: string;
  actorTier: RoleTier;
  action: AuditActionType;
  targetId?: string;
  targetName: string;
  detail: string;
  createdAt: string;
}

export interface DiscordServer {
  id: string;
  name: string;
  description: string;
  iconUrl?: string;
  bannerUrl?: string;
  accentColor: string;
  shortCode: string;
  ownerId: string;
  ownerClaimed: boolean;
  inviteCode: string;
  roles: Role[];
  channels: Channel[];
  members: ServerMember[];
  createdAt: string;
}

export interface OnlinePresence {
  clientId: string;
  userId: string;
  name: string;
  avatar?: string;
  status: PresenceStatus;
  activeServerId: string;
  activeChannelId: string;
}

export interface VoiceParticipant {
  userId: string;
  name: string;
  avatar?: string;
  serverId: string;
  channelId: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
}

export interface TypingState {
  userId: string;
  name: string;
  serverId: string;
  channelId: string;
}

export interface InitialAppState {
  migrationApplied: boolean;
  migrationError?: string;
  servers: DiscordServer[];
  messages: ChatMessage[];
  auditLogs: AuditLogEntry[];
  onlineUsers: OnlinePresence[];
  voiceParticipants: VoiceParticipant[];
}

export type ClientEvent =
  | {
      type: 'user:register';
      payload: {
        accessToken: string;
        name: string;
        avatar?: string;
        status: PresenceStatus;
        activeServerId: string;
        activeChannelId: string;
        inviteCode?: string;
      };
    }
  | {
      type: 'user:presence';
      payload: {
        status?: PresenceStatus;
        activeServerId?: string;
        activeChannelId?: string;
        name?: string;
        avatar?: string;
      };
    }
  | {
      type: 'message:send';
      payload: {
        id: string;
        serverId: string;
        channelId: string;
        content: string;
        replyToId?: string;
        attachment?: MessageAttachment;
      };
    }
  | {
      type: 'message:react';
      payload: {
        serverId: string;
        channelId: string;
        messageId: string;
        emoji: string;
      };
    }
  | {
      type: 'message:pin';
      payload: {
        serverId: string;
        channelId: string;
        messageId: string;
      };
    }
  | {
      type: 'message:delete';
      payload: {
        serverId: string;
        channelId: string;
        messageId: string;
      };
    }
  | {
      type: 'channel:create';
      payload: {
        serverId: string;
        category: string;
        name: string;
        type: ChannelType;
        topic?: string;
        permissions?: ChannelPermissionsMap;
      };
    }
  | {
      type: 'channel:update_permissions';
      payload: {
        serverId: string;
        channelId: string;
        permissions: ChannelPermissionsMap;
      };
    }
  | {
      type: 'channel:delete';
      payload: {
        serverId: string;
        channelId: string;
      };
    }
  | {
      type: 'server:create';
      payload: {
        name: string;
        description: string;
        template: ServerTemplate;
        accentColor: string;
      };
    }
  | {
      type: 'server:update';
      payload: {
        serverId: string;
        name: string;
        description: string;
      };
    }
  | {
      type: 'server:delete';
      payload: {
        serverId: string;
        confirmName: string;
      };
    }
  | {
      type: 'server:transfer_ownership';
      payload: {
        serverId: string;
        targetMemberId: string;
      };
    }
  | {
      type: 'role:assign';
      payload: {
        serverId: string;
        memberId: string;
        roleTier: RoleTier;
      };
    }
  | {
      type: 'member:restrict';
      payload: {
        serverId: string;
        memberId: string;
        durationMinutes: number; // 0 = indefinite
        reason: string;
      };
    }
  | {
      type: 'member:unrestrict';
      payload: {
        serverId: string;
        memberId: string;
      };
    }
  | {
      type: 'voice:join';
      payload: {
        serverId: string;
        channelId: string;
        muted: boolean;
        deafened: boolean;
      };
    }
  | {
      type: 'voice:leave';
      payload: Record<string, never>;
    }
  | {
      type: 'voice:state';
      payload: {
        muted: boolean;
        deafened: boolean;
        speaking: boolean;
      };
    }
  | {
      type: 'typing:set';
      payload: {
        serverId: string;
        channelId: string;
        isTyping: boolean;
      };
    };

export type ServerEvent =
  | { type: 'init'; payload: InitialAppState }
  | { type: 'presence:update'; payload: OnlinePresence[] }
  | { type: 'voice:update'; payload: VoiceParticipant[] }
  | { type: 'typing:update'; payload: TypingState[] }
  | { type: 'message:created'; payload: ChatMessage }
  | { type: 'message:updated'; payload: ChatMessage }
  | { type: 'message:deleted'; payload: { messageId: string; serverId: string; channelId: string } }
  | { type: 'server:created'; payload: DiscordServer }
  | { type: 'server:updated'; payload: DiscordServer }
  | { type: 'server:deleted'; payload: { serverId: string } }
  | { type: 'audit:created'; payload: AuditLogEntry }
  | { type: 'error'; payload: { message: string } };
