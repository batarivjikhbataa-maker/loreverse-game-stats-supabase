import {
  CornerUpLeft,
  FileText,
  Hash,
  Headphones,
  HeadphoneOff,
  Image as ImageIcon,
  Lock,
  Menu,
  Mic,
  MicOff,
  Paperclip,
  PhoneOff,
  Pin,
  Search,
  Send,
  Shield,
  Smile,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { type ChangeEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Channel,
  ChannelCustomEmoji,
  ChatMessage,
  DiscordServer,
  MessageAttachment,
  ServerMember,
  TypingState,
  VoiceParticipant,
} from '../types';
import { Avatar } from './Avatar';

const QUICK_EMOJIS = ['👍', '🔥', '❤️', '🎮', '😂', '👏', '🎯', '💻'];

function renderRichMessageContent(
  text: string,
  customEmojis: ChannelCustomEmoji[]
) {
  if (!text) return null;
  if (!customEmojis || customEmojis.length === 0) {
    return text;
  }

  const emojiMap = new Map<string, ChannelCustomEmoji>();
  for (const ce of customEmojis) {
    emojiMap.set(ce.name.toLowerCase(), ce);
  }

  const parts = text.split(/(:[a-z0-9_]{2,24}:)/gi);
  const nonEmpty = parts.filter((p) => p.trim().length > 0);
  const matchedTokens = nonEmpty.filter((p) => {
    const m = /^:([a-z0-9_]{2,24}):$/i.exec(p);
    return Boolean(m && emojiMap.has(m[1].toLowerCase()));
  });
  const isJumbo =
    nonEmpty.length > 0 &&
    nonEmpty.length <= 3 &&
    matchedTokens.length === nonEmpty.length;

  return parts.map((part, idx) => {
    const match = /^:([a-z0-9_]{2,24}):$/i.exec(part);
    if (match) {
      const ce = emojiMap.get(match[1].toLowerCase());
      if (ce) {
        return (
          <img
            key={`${ce.id}-${idx}`}
            src={ce.imageUrl}
            alt={`:${ce.name}:`}
            title={`:${ce.name}:`}
            referrerPolicy="no-referrer"
            className={
              isJumbo
                ? 'mx-0.5 inline-block h-10 w-10 align-middle object-contain'
                : 'mx-0.5 inline-block h-6 w-6 align-text-bottom object-contain'
            }
          />
        );
      }
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderReactionIcon(
  emojiKey: string,
  customEmojis: ChannelCustomEmoji[]
) {
  if (!emojiKey.startsWith('custom:')) {
    return <span>{emojiKey}</span>;
  }
  const parts = emojiKey.split(':');
  const emojiId = parts[1];
  const fallbackName = parts[2] || 'emoji';
  const found = customEmojis.find((ce) => ce.id === emojiId);
  if (!found) {
    return <span className="font-mono text-[10px]">:{fallbackName}:</span>;
  }
  return (
    <img
      src={found.imageUrl}
      alt={`:${found.name}:`}
      title={`:${found.name}:`}
      referrerPolicy="no-referrer"
      className="h-4 w-4 object-contain"
    />
  );
}

interface ChatAreaProps {
  server?: DiscordServer;
  channel?: Channel;
  currentMember?: ServerMember;
  messages: ChatMessage[];
  typingUsers: TypingState[];
  voiceParticipants: VoiceParticipant[];
  currentUserId: string;
  connectedVoiceChannelId: string | null;
  muted: boolean;
  deafened: boolean;
  micActive: boolean;
  micError: string | null;
  audioLevel: number;
  showMembers: boolean;
  onToggleMembers: () => void;
  onOpenMobileMenu: () => void;
  onOpenPermissions: () => void;
  onOpenChannelMedia: (initialTab?: 'media' | 'emojis') => void;
  pendingEmojiInsert?: { seq: number; name: string } | null;
  onSendMessage: (content: string, replyToId?: string, attachment?: MessageAttachment) => void;
  onReactMessage: (messageId: string, emoji: string) => void;
  onPinMessage: (messageId: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onTypingChange: (isTyping: boolean) => void;
  onJoinVoice: (channel: Channel) => void;
  onLeaveVoice: () => void;
  onToggleMicCapture: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('mn-MN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

function formatDateHeading(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('mn-MN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function ChatArea({
  server,
  channel,
  currentMember,
  messages,
  typingUsers,
  voiceParticipants,
  currentUserId,
  connectedVoiceChannelId,
  muted,
  deafened,
  micActive,
  micError,
  audioLevel,
  showMembers,
  onToggleMembers,
  onOpenMobileMenu,
  onOpenPermissions,
  onOpenChannelMedia,
  pendingEmojiInsert,
  onSendMessage,
  onReactMessage,
  onPinMessage,
  onDeleteMessage,
  onTypingChange,
  onJoinVoice,
  onLeaveVoice,
  onToggleMicCapture,
  onToggleMute,
  onToggleDeafen,
}: ChatAreaProps) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [attachment, setAttachment] = useState<MessageAttachment | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPinnedDrawer, setShowPinnedDrawer] = useState(false);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [reactionPickerFor, setReactionPickerFor] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const restrictionActive = Boolean(
    currentMember?.restriction &&
      new Date(currentMember.restriction.restrictedUntil).getTime() > Date.now()
  );

  const isStaffAdminOrOwner =
    currentMember?.tier === 'owner' || currentMember?.tier === 'admin';

  const canSendInChannel = useMemo(() => {
    if (!channel || !currentMember) return false;
    if (restrictionActive) return false;
    if (isStaffAdminOrOwner) return true;
    return Boolean(channel.permissions?.[currentMember.tier]?.canSend);
  }, [channel, currentMember, restrictionActive, isStaffAdminOrOwner]);

  const canModerateChannel = useMemo(() => {
    if (!channel || !currentMember) return false;
    if (
      currentMember.tier === 'owner' ||
      currentMember.tier === 'admin' ||
      currentMember.tier === 'moderator'
    ) {
      return true;
    }
    return Boolean(channel.permissions?.[currentMember.tier]?.canModerate);
  }, [channel, currentMember]);

  const channelMessages = useMemo(() => {
    if (!server || !channel) return [];
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (m.serverId !== server.id || m.channelId !== channel.id) return false;
      if (!q) return true;
      return (
        m.content.toLowerCase().includes(q) ||
        m.authorName.toLowerCase().includes(q)
      );
    });
  }, [messages, server, channel, searchQuery]);

  const pinnedMessages = useMemo(
    () => channelMessages.filter((m) => m.pinned),
    [channelMessages]
  );

  const channelVoiceParticipants = useMemo(() => {
    if (!server || !channel || channel.type !== 'voice') return [];
    return voiceParticipants.filter(
      (vp) => vp.serverId === server.id && vp.channelId === channel.id
    );
  }, [voiceParticipants, server, channel]);

  const activeTyping = useMemo(() => {
    if (!channel) return [];
    return typingUsers.filter(
      (t) => t.channelId === channel.id && t.userId !== currentUserId
    );
  }, [typingUsers, channel, currentUserId]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channelMessages.length, channel?.id]);

  useEffect(() => {
    setReplyTo(null);
    setAttachment(undefined);
    setShowPinnedDrawer(false);
    setReactionPickerFor(null);
  }, [channel?.id]);

  useEffect(() => {
    if (!pendingEmojiInsert) return;
    setDraft((prev) => {
      const spacer = prev && !prev.endsWith(' ') ? ' ' : '';
      return `${prev}${spacer}:${pendingEmojiInsert.name}: `;
    });
  }, [pendingEmojiInsert]);

  const customEmojis = channel?.customEmojis || [];

  const emojiAutocompleteMatches = useMemo(() => {
    if (customEmojis.length === 0) return [];
    const match = /(?:^|\s):([a-z0-9_]{1,24})$/i.exec(draft);
    if (!match) return [];
    const query = match[1].toLowerCase();
    return customEmojis
      .filter((ce) => ce.name.toLowerCase().includes(query))
      .slice(0, 6);
  }, [draft, customEmojis]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    onTypingChange(val.trim().length > 0);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    if (val.trim().length > 0) {
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 2500);
    }
  };

  const handleSubmit = () => {
    if (!canSendInChannel) return;
    const trimmed = draft.trim();
    if (!trimmed && !attachment) return;
    onSendMessage(trimmed, replyTo?.id, attachment);
    setDraft('');
    setReplyTo(null);
    setAttachment(undefined);
    setEmojiMenuOpen(false);
    onTypingChange(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      const isImage = file.type.startsWith('image/');
      const kb = Math.max(1, Math.round(file.size / 1024));
      setAttachment({
        name: file.name,
        type: isImage ? 'image' : 'file',
        url: result,
        sizeLabel: kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (!server || !channel) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center bg-[#23252A] px-6 text-center">
        <p className="font-display text-lg font-semibold text-white">Суваг сонгоно уу</p>
        <p className="mt-1 text-sm text-[#949BA4]">
          Танд нэвтрэх эрхтэй суваг олдсонгүй эсвэл сонгогдоогүй байна.
        </p>
      </main>
    );
  }

  const isConnectedToThisVoice =
    channel.type === 'voice' && connectedVoiceChannelId === channel.id;

  return (
    <main className="relative flex min-w-0 flex-1 flex-col bg-[#23252A]">
      {/* Top Channel Bar */}
      <header className="flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Цэс нээх"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#B5BAC1] hover:bg-white/[0.08] hover:text-white lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          {channel.profileImageUrl ? (
            <img
              src={channel.profileImageUrl}
              alt={channel.name}
              referrerPolicy="no-referrer"
              className="h-7 w-7 shrink-0 rounded-md object-cover"
            />
          ) : channel.type === 'text' ? (
            <Hash className="h-5 w-5 shrink-0 text-[#80848E]" />
          ) : (
            <Volume2 className="h-5 w-5 shrink-0 text-[#23A55A]" />
          )}

          <h1 className="truncate font-display text-[15px] font-bold text-white">
            {channel.name}
          </h1>

          {!canSendInChannel && (
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#F0B232]" aria-label="Зөвхөн унших" />
          )}

          {channel.topic && (
            <>
              <span aria-hidden="true" className="hidden text-[#4E5058] md:inline">
                ·
              </span>
              <p className="hidden truncate text-[13px] text-[#949BA4] md:block">
                {channel.topic}
              </p>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="relative hidden sm:block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#80848E]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Хайх..."
              aria-label="Зурвас хайх"
              className="h-8 w-32 rounded-md border border-white/[0.08] bg-[#18191C] pl-8 pr-6 text-xs text-white placeholder-[#80848E] outline-none transition-all focus:w-44 focus:border-[#5865F2]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Хайлт цэвэрлэх"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#80848E] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenChannelMedia('media')}
            title="Сувгийн зураг, баннер ба Custom Emoji"
            className="flex h-8 items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/[0.1]"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[#949CF7]" />
            <span className="hidden md:inline">Зураг & Emoji</span>
          </button>

          <button
            type="button"
            onClick={onOpenPermissions}
            className="flex h-8 items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/[0.1]"
          >
            <Shield className="h-3.5 w-3.5 text-[#949CF7]" />
            <span className="hidden xl:inline">Эрхийн удирдлага</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPinnedDrawer((prev) => !prev)}
            title="Бэхэлсэн зурвасууд"
            className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              showPinnedDrawer
                ? 'bg-white/[0.12] text-white'
                : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Pin className="h-3.5 w-3.5" />
            <span className="tabular-nums">{pinnedMessages.length}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMembers}
            title="Гишүүдийн жагсаалт"
            aria-label="Гишүүдийн жагсаалт"
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              showMembers
                ? 'bg-white/[0.12] text-white'
                : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Pinned Messages Drawer */}
      {showPinnedDrawer && (
        <div className="border-b border-white/[0.08] bg-[#18191C] px-5 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-white">
              Бэхэлсэн зурвасууд · <span className="tabular-nums">{pinnedMessages.length}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowPinnedDrawer(false)}
              className="text-xs text-[#949BA4] hover:text-white"
            >
              Хаах
            </button>
          </div>
          {pinnedMessages.length === 0 ? (
            <p className="text-xs text-[#949BA4]">Энэ сувагт бэхэлсэн зурвас алга.</p>
          ) : (
            <div className="max-h-44 space-y-2 overflow-y-auto">
              {pinnedMessages.map((pm) => (
                <div
                  key={pm.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-white/[0.06] bg-[#23252A] p-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-white">{pm.authorName}</span>
                      <span aria-hidden="true" className="text-[#80848E]">
                        ·
                      </span>
                      <time className="font-mono text-[11px] text-[#80848E]">
                        {formatTime(pm.createdAt)}
                      </time>
                    </div>
                    <p className="mt-1 text-xs text-[#DBDEE1]">
                      {renderRichMessageContent(pm.content, customEmojis)}
                    </p>
                  </div>
                  {canModerateChannel && (
                    <button
                      type="button"
                      onClick={() => onPinMessage(pm.id)}
                      className="shrink-0 text-[11px] text-[#949BA4] hover:text-white"
                    >
                      Тайлах
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Voice Room Stage */}
      {channel.type === 'voice' && (
        <section className="border-b border-white/[0.08] bg-[#18191C] px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#23A55A]">
                <Volume2 className="h-4 w-4" />
                <span>Дуут өрөө</span>
                <span aria-hidden="true" className="text-[#4E5058]">
                  ·
                </span>
                <span className="tabular-nums text-[#B5BAC1]">
                  {channelVoiceParticipants.length} оролцогч
                </span>
              </div>
              <h2 className="mt-1 font-display text-lg font-bold text-white">{channel.name}</h2>
              {channel.topic && <p className="text-xs text-[#949BA4]">{channel.topic}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isConnectedToThisVoice ? (
                <button
                  type="button"
                  disabled={restrictionActive}
                  onClick={() => onJoinVoice(channel)}
                  className="rounded-lg bg-[#23A55A] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#1E8E4C] disabled:opacity-40"
                >
                  Өрөөнд нэгдэх
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onToggleMicCapture}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      micActive
                        ? 'bg-[#23A55A]/20 text-[#23A55A] hover:bg-[#23A55A]/30'
                        : 'bg-[#5865F2] text-white hover:bg-[#4752C4]'
                    }`}
                  >
                    {micActive ? 'Микрофон идэвхтэй' : 'Микрофон холбох'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                      muted
                        ? 'bg-[#DA373C]/20 text-[#DA373C]'
                        : 'bg-white/[0.08] text-white hover:bg-white/[0.12]'
                    }`}
                  >
                    {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    <span>{muted ? 'Хаалттай' : 'Нээлттэй'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleDeafen}
                    className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                      deafened
                        ? 'bg-[#DA373C]/20 text-[#DA373C]'
                        : 'bg-white/[0.08] text-white hover:bg-white/[0.12]'
                    }`}
                  >
                    {deafened ? (
                      <HeadphoneOff className="h-3.5 w-3.5" />
                    ) : (
                      <Headphones className="h-3.5 w-3.5" />
                    )}
                    <span>Чихэвч</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveVoice}
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-[#DA373C] px-3 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B82D32]"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                    <span>Гарах</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {micError && <p className="mt-2 text-xs text-[#F0B232]">{micError}</p>}

          {isConnectedToThisVoice && micActive && (
            <div className="mt-3 flex items-center gap-2.5">
              <span className="text-[11px] text-[#949BA4]">Микрофоны дохио</span>
              <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full origin-left bg-[#23A55A] transition-transform duration-75"
                  style={{ transform: `scaleX(${Math.max(0.03, audioLevel)})` }}
                />
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {channelVoiceParticipants.length === 0 ? (
              <div className="col-span-full rounded-lg border border-white/[0.06] bg-[#23252A] px-4 py-4 text-xs text-[#949BA4]">
                Одоогоор энэ дуут өрөөнд хүн алга байна.
              </div>
            ) : (
              channelVoiceParticipants.map((vp) => (
                <div
                  key={vp.userId}
                  className={`flex flex-col items-center justify-center rounded-lg border px-3 py-4 transition-colors ${
                    vp.speaking
                      ? 'border-[#23A55A] bg-[#23A55A]/10'
                      : 'border-white/[0.06] bg-[#23252A]'
                  }`}
                >
                  <Avatar
                    name={vp.name}
                    src={vp.avatar}
                    size="lg"
                    ringColor={vp.speaking ? '#23A55A' : undefined}
                  />
                  <span className="mt-2.5 truncate text-sm font-medium text-white">{vp.name}</span>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#949BA4]">
                    {vp.muted ? (
                      <span className="flex items-center gap-1 text-[#DA373C]">
                        <MicOff className="h-3 w-3" /> Хаалттай
                      </span>
                    ) : vp.speaking ? (
                      <span className="text-[#23A55A]">Ярьж байна</span>
                    ) : (
                      <span>Холбогдсон</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {channel.bannerUrl ? (
          <div className="mb-6 overflow-hidden rounded-xl border border-white/[0.08] bg-[#18191C]">
            <div className="relative h-32 w-full sm:h-44">
              <img
                src={channel.bannerUrl}
                alt={`${channel.name} баннер`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#18191C] via-black/45 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                <div className="flex min-w-0 items-end gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#18191C] bg-[#23252A] text-white shadow-lg sm:h-16 sm:w-16">
                    {channel.profileImageUrl ? (
                      <img
                        src={channel.profileImageUrl}
                        alt={channel.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : channel.type === 'text' ? (
                      <Hash className="h-6 w-6" />
                    ) : (
                      <Volume2 className="h-6 w-6 text-[#23A55A]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-lg font-bold text-white sm:text-xl">
                      #{channel.name}
                    </h2>
                    <p className="truncate text-xs text-[#DBDEE1] sm:text-sm">
                      {channel.topic || 'Энэ сувгийн яриа эндээс эхэлж байна.'}
                    </p>
                  </div>
                </div>
                {isStaffAdminOrOwner && (
                  <button
                    type="button"
                    onClick={() => onOpenChannelMedia('media')}
                    className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.15] bg-black/50 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-black/70 sm:flex"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>Засах</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="mb-6 border-b border-white/[0.06] pb-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-white/[0.07] text-white">
                  {channel.profileImageUrl ? (
                    <img
                      src={channel.profileImageUrl}
                      alt={channel.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : channel.type === 'text' ? (
                    <Hash className="h-6 w-6" />
                  ) : (
                    <Volume2 className="h-6 w-6 text-[#23A55A]" />
                  )}
                </div>
                <h2 className="mt-3 font-display text-xl font-bold text-white">
                  #{channel.name} сувагт тавтай морил
                </h2>
                <p className="mt-1 text-sm text-[#949BA4]">
                  {channel.topic || 'Энэ сувгийн яриа эндээс эхэлж байна.'}
                </p>
              </div>
              {isStaffAdminOrOwner && (
                <button
                  type="button"
                  onClick={() => onOpenChannelMedia('media')}
                  className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#DBDEE1] hover:bg-white/[0.08] hover:text-white"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-[#949CF7]" />
                  <span>Зураг, баннер & Emoji нэмэх</span>
                </button>
              )}
            </div>
          </div>
        )}

        {channelMessages.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#949BA4]">
            {searchQuery
              ? `"${searchQuery}" хайлтад тохирох зурвас олдсонгүй.`
              : 'Одоогоор зурвас алга байна.'}
          </div>
        ) : (
          <div className="space-y-1">
            {channelMessages.map((msg, idx) => {
              const prev = idx > 0 ? channelMessages[idx - 1] : null;
              const sameDay =
                prev &&
                new Date(prev.createdAt).toDateString() === new Date(msg.createdAt).toDateString();
              const isGrouped =
                Boolean(prev) &&
                sameDay &&
                !msg.replyToId &&
                prev?.authorId === msg.authorId &&
                new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() <
                  5 * 60 * 1000;

              const repliedMsg = msg.replyToId
                ? messages.find((m) => m.id === msg.replyToId)
                : undefined;

              const canDeleteThisMsg = msg.authorId === currentUserId || canModerateChannel;

              return (
                <div key={msg.id}>
                  {!sameDay && (
                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-white/[0.07]" />
                      <span className="text-[11px] font-medium text-[#80848E]">
                        {formatDateHeading(msg.createdAt)}
                      </span>
                      <div className="h-px flex-1 bg-white/[0.07]" />
                    </div>
                  )}

                  <div
                    className={`group relative rounded-md px-2 py-1 transition-colors hover:bg-white/[0.03] ${
                      isGrouped ? 'mt-0' : 'mt-3'
                    }`}
                  >
                    {repliedMsg && (
                      <div className="mb-1 ml-12 flex items-center gap-2 rounded-md border border-white/[0.06] bg-white/[0.03] px-2.5 py-1 text-xs text-[#949BA4]">
                        <CornerUpLeft className="h-3 w-3 shrink-0 text-[#80848E]" />
                        <span className="font-semibold text-[#DBDEE1]">
                          {repliedMsg.authorName}
                        </span>
                        <span className="truncate">
                          {renderRichMessageContent(repliedMsg.content, customEmojis)}
                        </span>
                      </div>
                    )}

                    <div className="flex items-start gap-3.5">
                      {isGrouped ? (
                        <div className="w-10 shrink-0 pt-0.5 text-right font-mono text-[10px] text-[#80848E] opacity-0 group-hover:opacity-100">
                          {formatTime(msg.createdAt)}
                        </div>
                      ) : (
                        <Avatar name={msg.authorName} src={msg.authorAvatar} size="md" />
                      )}

                      <div className="min-w-0 flex-1">
                        {!isGrouped && (
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span
                              className="text-[15px] font-semibold"
                              style={{ color: msg.authorColor || '#FFFFFF' }}
                            >
                              {msg.authorName}
                            </span>
                            <time className="font-mono text-[11px] text-[#80848E]">
                              {formatTime(msg.createdAt)}
                            </time>
                            {msg.pinned && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-[#F0B232]">
                                <Pin className="h-3 w-3" />
                                Бэхэлсэн
                              </span>
                            )}
                          </div>
                        )}

                        {msg.content && (
                          <div className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#DBDEE1]">
                            {renderRichMessageContent(msg.content, customEmojis)}
                          </div>
                        )}

                        {msg.attachment && !msg.attachment.url.trim().toLowerCase().startsWith('javascript:') && (
                          <div className="mt-2">
                            {msg.attachment.type === 'image' ? (
                              <img
                                src={msg.attachment.url}
                                alt={msg.attachment.name}
                                className="max-h-72 rounded-lg border border-white/[0.08] object-contain"
                              />
                            ) : (
                              <a
                                href={msg.attachment.url}
                                download={msg.attachment.name}
                                className="inline-flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#18191C] px-3 py-2 text-xs text-[#DBDEE1] hover:border-[#5865F2]"
                              >
                                <FileText className="h-4 w-4 text-[#949CF7]" />
                                <span className="font-medium">{msg.attachment.name}</span>
                                <span className="font-mono text-[#80848E]">
                                  {msg.attachment.sizeLabel}
                                </span>
                              </a>
                            )}
                          </div>
                        )}

                        {msg.reactions.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {msg.reactions.map((rx) => {
                              const reacted = rx.userIds.includes(currentUserId);
                              return (
                                <button
                                  key={rx.emoji}
                                  type="button"
                                  onClick={() => onReactMessage(msg.id, rx.emoji)}
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs transition-colors ${
                                    reacted
                                      ? 'border-[#5865F2] bg-[#5865F2]/20 text-white'
                                      : 'border-white/[0.08] bg-white/[0.04] text-[#B5BAC1] hover:border-white/[0.18]'
                                  }`}
                                >
                                  <span>
                                    {renderReactionIcon(rx.emoji, customEmojis)}
                                  </span>
                                  <span className="font-mono text-[11px] tabular-nums">
                                    {rx.userIds.length}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Hover Message Action Bar */}
                    <div className="absolute -top-3 right-3 z-10 hidden items-center gap-0.5 rounded-md border border-white/[0.08] bg-[#18191C] p-0.5 shadow-lg group-hover:flex">
                      {QUICK_EMOJIS.slice(0, 3).map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => onReactMessage(msg.id, em)}
                          className="flex h-7 w-7 items-center justify-center rounded text-sm hover:bg-white/[0.08]"
                        >
                          {em}
                        </button>
                      ))}
                      <button
                        type="button"
                        title="Эможи нэмэх"
                        onClick={() =>
                          setReactionPickerFor((prevId) =>
                            prevId === msg.id ? null : msg.id
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded text-[#B5BAC1] hover:bg-white/[0.08] hover:text-white"
                      >
                        <Smile className="h-4 w-4" />
                      </button>
                      {canSendInChannel && (
                        <button
                          type="button"
                          title="Хариулах"
                          onClick={() => setReplyTo(msg)}
                          className="flex h-7 w-7 items-center justify-center rounded text-[#B5BAC1] hover:bg-white/[0.08] hover:text-white"
                        >
                          <CornerUpLeft className="h-4 w-4" />
                        </button>
                      )}
                      {canModerateChannel && (
                        <button
                          type="button"
                          title={msg.pinned ? 'Бэхлэлт тайлах' : 'Зурвас бэхлэх'}
                          onClick={() => onPinMessage(msg.id)}
                          className={`flex h-7 w-7 items-center justify-center rounded hover:bg-white/[0.08] ${
                            msg.pinned ? 'text-[#F0B232]' : 'text-[#B5BAC1] hover:text-white'
                          }`}
                        >
                          <Pin className="h-4 w-4" />
                        </button>
                      )}
                      {canDeleteThisMsg && (
                        <button
                          type="button"
                          title="Устгах"
                          onClick={() => onDeleteMessage(msg.id)}
                          className="flex h-7 w-7 items-center justify-center rounded text-[#B5BAC1] hover:bg-[#DA373C]/15 hover:text-[#DA373C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {reactionPickerFor === msg.id && (
                      <div className="absolute right-3 top-6 z-20 max-w-[260px] rounded-lg border border-white/[0.1] bg-[#111214] p-2 shadow-xl">
                        <div className="flex flex-wrap gap-1">
                          {QUICK_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                onReactMessage(msg.id, em);
                                setReactionPickerFor(null);
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded hover:bg-white/[0.1]"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                        {customEmojis.length > 0 && (
                          <div className="mt-1.5 border-t border-white/[0.08] pt-1.5">
                            <div className="mb-1 px-1 text-[10px] font-semibold text-[#949BA4]">
                              Сувгийн Emoji
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {customEmojis.map((ce) => (
                                <button
                                  key={ce.id}
                                  type="button"
                                  title={`:${ce.name}:`}
                                  onClick={() => {
                                    onReactMessage(msg.id, `custom:${ce.id}:${ce.name}`);
                                    setReactionPickerFor(null);
                                  }}
                                  className="flex h-8 w-8 items-center justify-center rounded hover:bg-white/[0.1]"
                                >
                                  <img
                                    src={ce.imageUrl}
                                    alt={`:${ce.name}:`}
                                    referrerPolicy="no-referrer"
                                    className="h-5 w-5 object-contain"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={feedEndRef} />
          </div>
        )}
      </div>

      {/* Typing Indicator + Composer / Permission Notice */}
      <div className="shrink-0 px-4 pb-4 pt-1 sm:px-6">
        <div className="mb-1.5 min-h-[18px] text-xs text-[#949BA4]">
          {activeTyping.length > 0 && (
            <span>{activeTyping.map((t) => t.name).join(', ')} бичиж байна...</span>
          )}
        </div>

        {!canSendInChannel ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#1B1D21] px-4 py-3 text-xs text-[#B5BAC1]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[#F0B232]" />
              <span>
                {restrictionActive
                  ? `Таны эрх хязгаарлагдсан байна (${currentMember?.restriction?.reason || 'Модерацын хязгаарлалт'}).`
                  : `#${channel.name} сувагт та зөвхөн унших зөвшөөрөлтэй байна.`}
              </span>
            </div>
          </div>
        ) : (
          <>
            {replyTo && (
              <div className="flex items-center justify-between rounded-t-lg border border-b-0 border-white/[0.08] bg-[#18191C] px-3 py-2 text-xs text-[#B5BAC1]">
                <span className="truncate">
                  <strong className="text-white">{replyTo.authorName}</strong> руу хариулж байна:{' '}
                  <span className="text-[#949BA4]">{replyTo.content}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="ml-2 shrink-0 text-[#949BA4] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {attachment && (
              <div className="flex items-center justify-between border border-b-0 border-white/[0.08] bg-[#18191C] px-3 py-2 text-xs text-white">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-[#949CF7]" />
                  <span className="truncate">{attachment.name}</span>
                  <span className="font-mono text-[#80848E]">{attachment.sizeLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachment(undefined)}
                  className="ml-2 text-[#949BA4] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {emojiAutocompleteMatches.length > 0 && (
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#18191C] px-2.5 py-1.5">
                <span className="text-[11px] text-[#949BA4]">Custom Emoji:</span>
                {emojiAutocompleteMatches.map((ce) => (
                  <button
                    key={ce.id}
                    type="button"
                    onClick={() => {
                      const next = draft.replace(/:([a-z0-9_]{1,24})$/i, `:${ce.name}: `);
                      setDraft(next);
                    }}
                    className="flex items-center gap-1.5 rounded-md bg-white/[0.05] px-2 py-1 text-xs text-white hover:bg-[#5865F2]"
                  >
                    <img
                      src={ce.imageUrl}
                      alt={`:${ce.name}:`}
                      referrerPolicy="no-referrer"
                      className="h-4 w-4 object-contain"
                    />
                    <span className="font-mono">:{ce.name}:</span>
                  </button>
                ))}
              </div>
            )}

            <div
              className={`relative flex items-end gap-2 border border-white/[0.08] bg-[#2B2D31] px-3 py-2 ${
                replyTo || attachment ? 'rounded-b-lg' : 'rounded-lg'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFilePick}
                className="hidden"
                accept="image/*,.pdf,.txt,.json,.zip"
              />
              <button
                type="button"
                title="Файл эсвэл зураг хавсаргах"
                aria-label="Файл хавсаргах"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#B5BAC1] transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              <textarea
                rows={1}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`#${channel.name} сувагт зурвас бичих...`}
                className="max-h-36 min-h-[32px] flex-1 resize-none bg-transparent py-1 text-[15px] text-white placeholder-[#80848E] outline-none"
              />

              <div className="relative flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="Эможи"
                  aria-label="Эможи"
                  onClick={() => setEmojiMenuOpen((prev) => !prev)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#B5BAC1] transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <Smile className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  title="Илгээх"
                  aria-label="Зурвас илгээх"
                  onClick={handleSubmit}
                  disabled={!draft.trim() && !attachment}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-[#5865F2] text-white transition-colors hover:bg-[#4752C4] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>

                {emojiMenuOpen && (
                  <div className="absolute bottom-11 right-0 z-20 w-72 rounded-xl border border-white/[0.1] bg-[#111214] p-2.5 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between border-b border-white/[0.06] pb-1.5">
                      <span className="text-[11px] font-semibold text-[#B5BAC1]">
                        Сувгийн Custom Emoji ({customEmojis.length})
                      </span>
                      {isStaffAdminOrOwner && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmojiMenuOpen(false);
                            onOpenChannelMedia('emojis');
                          }}
                          className="text-[11px] font-medium text-[#949CF7] hover:underline"
                        >
                          Удирдах
                        </button>
                      )}
                    </div>

                    {customEmojis.length > 0 ? (
                      <div className="mb-2.5 flex max-h-32 flex-wrap gap-1 overflow-y-auto">
                        {customEmojis.map((ce) => (
                          <button
                            key={ce.id}
                            type="button"
                            title={`:${ce.name}:`}
                            onClick={() => {
                              setDraft((prev) => {
                                const spacer = prev && !prev.endsWith(' ') ? ' ' : '';
                                return `${prev}${spacer}:${ce.name}: `;
                              });
                              setEmojiMenuOpen(false);
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-white/[0.1]"
                          >
                            <img
                              src={ce.imageUrl}
                              alt={`:${ce.name}:`}
                              referrerPolicy="no-referrer"
                              className="h-6 w-6 object-contain"
                            />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="mb-2.5 text-[11px] text-[#80848E]">
                        Одоогоор Custom Emoji алга байна.
                      </p>
                    )}

                    <div className="border-t border-white/[0.06] pt-2">
                      <div className="mb-1 text-[11px] font-semibold text-[#B5BAC1]">
                        Стандарт Emoji
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {QUICK_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              setDraft((prev) => `${prev}${em}`);
                              setEmojiMenuOpen(false);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded hover:bg-white/[0.1]"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
