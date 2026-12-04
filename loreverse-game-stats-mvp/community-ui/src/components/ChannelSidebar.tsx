import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  HeadphoneOff,
  Headphones,
  Megaphone,
  Mic,
  MicOff,
  MonitorUp,
  Music,
  PhoneOff,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Signal,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import type {
  DirectMessageThread,
  Server,
  UserProfile,
  VoiceConnection,
} from '../types';
import { formatDuration, statusLabel } from '../utils/format';
import { AppTag, UserAvatar } from './UserAvatar';

interface ChannelSidebarProps {
  mode: 'server' | 'dm';
  server: Server | null;
  activeChannelId: string | null;
  activeDmId: string | null;
  showFriends: boolean;
  dmThreads: DirectMessageThread[];
  users: Record<string, UserProfile>;
  currentUser: UserProfile;
  mutedChannelIds: string[];
  voice: VoiceConnection | null;
  speakingUserId: string | null;
  micMuted: boolean;
  deafened: boolean;
  incomingRequestsCount: number;
  onSelectChannel: (channelId: string) => void;
  onJoinVoice: (channelId: string) => void;
  onOpenVoiceStage: () => void;
  onDisconnectVoice: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onOpenSoundboard: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onToggleCategory: (categoryId: string) => void;
  onOpenCreateChannel: (categoryId?: string) => void;
  onOpenInvite: () => void;
  onOpenQuickSwitcher: () => void;
  onSelectFriends: () => void;
  onSelectDm: (dmId: string) => void;
  onCloseDm: (dmId: string) => void;
  onToggleMic: () => void;
  onToggleDeafen: () => void;
  onOpenStatusMenu: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  onUserClick: (user: UserProfile, e: React.MouseEvent<HTMLElement>) => void;
}

export const ChannelSidebar: React.FC<ChannelSidebarProps> = ({
  mode,
  server,
  activeChannelId,
  activeDmId,
  showFriends,
  dmThreads,
  users,
  currentUser,
  mutedChannelIds,
  voice,
  speakingUserId,
  micMuted,
  deafened,
  incomingRequestsCount,
  onSelectChannel,
  onJoinVoice,
  onOpenVoiceStage,
  onDisconnectVoice,
  onToggleVideo,
  onToggleScreenShare,
  onOpenSoundboard,
  onToggleCategory,
  onOpenCreateChannel,
  onOpenInvite,
  onOpenQuickSwitcher,
  onSelectFriends,
  onSelectDm,
  onCloseDm,
  onToggleMic,
  onToggleDeafen,
  onOpenStatusMenu,
  onOpenSettings,
  onOpenAdmin,
  onUserClick,
}) => {
  const [serverMenuOpen, setServerMenuOpen] = useState(false);
  const [voiceElapsed, setVoiceElapsed] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!serverMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setServerMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [serverMenuOpen]);

  useEffect(() => {
    if (!voice) {
      setVoiceElapsed(0);
      return;
    }
    const update = () => setVoiceElapsed(Math.max(0, Math.floor((Date.now() - voice.connectedAt) / 1000)));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [voice]);

  return (
    <aside className="community-channel-sidebar w-[240px] shrink-0 h-full bg-[var(--dc-sidebar)] flex flex-col min-h-0 border-r border-[var(--dc-border)]">
      {/* Top Header */}
      {mode === 'server' && server ? (
        <div className="relative shrink-0" ref={menuRef}>
          {server.bannerUrl ? (
            <button
              type="button"
              onClick={() => setServerMenuOpen((v) => !v)}
              className="relative w-full h-[112px] overflow-hidden text-left block group"
            >
              <img
                src={server.bannerUrl}
                alt={server.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/25 to-black/75" />
              <div className="absolute top-0 left-0 right-0 h-12 px-4 flex items-center justify-between gap-2 text-white">
                <span className="font-display font-bold text-[15px] truncate drop-shadow-sm">
                  {server.name}
                </span>
                {serverMenuOpen ? (
                  <X className="w-4 h-4 shrink-0 opacity-90" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0 opacity-90" />
                )}
              </div>
              <div className="absolute bottom-2.5 left-4 right-4 flex items-center gap-2 text-[11px] text-white/85 tabular-nums">
                <span>{server.onlineCount.toLocaleString()} онлайн</span>
                <span aria-hidden="true">·</span>
                <span>{server.memberCount.toLocaleString()} гишүүн</span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setServerMenuOpen((v) => !v)}
              className="w-full h-12 px-4 flex items-center justify-between gap-2 hover:bg-[var(--dc-hover)] transition-colors text-[var(--dc-text-primary)]"
              style={{ boxShadow: 'var(--dc-header-shadow)' }}
            >
              <span className="font-display font-bold text-[15px] truncate">{server.name}</span>
              {serverMenuOpen ? (
                <X className="w-4 h-4 shrink-0 text-[var(--dc-icon)]" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0 text-[var(--dc-icon)]" />
              )}
            </button>
          )}

          {/* Server Dropdown Menu */}
          {serverMenuOpen && (
            <div
              className="absolute top-12 left-2.5 right-2.5 z-40 p-1.5 rounded-md bg-[var(--dc-elevated)] text-[13px] font-medium dc-pop-in"
              style={{ boxShadow: 'var(--dc-popout-shadow)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setServerMenuOpen(false);
                  onOpenInvite();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[4px] text-[#949cf7] hover:bg-[var(--dc-blurple)] hover:text-white transition-colors"
              >
                <span>Найз урих</span>
                <UserPlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setServerMenuOpen(false);
                  onOpenCreateChannel();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[4px] text-[var(--dc-text-normal)] hover:bg-[var(--dc-blurple)] hover:text-white transition-colors"
              >
                <span>Суваг үүсгэх</span>
                <Plus className="w-4 h-4" />
              </button>
              <div className="my-1 h-px bg-[var(--dc-divider)]" />
              {server.ownerId === currentUser.id && (
                <button
                  type="button"
                  onClick={() => {
                    setServerMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-[4px] text-[var(--dc-text-normal)] hover:bg-[var(--dc-blurple)] hover:text-white transition-colors"
                >
                  <span>Админ удирдлага</span>
                  <ShieldCheck className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setServerMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[4px] text-[var(--dc-text-normal)] hover:bg-[var(--dc-blurple)] hover:text-white transition-colors"
              >
                <span>Харагдах тохиргоо</span>
                <Settings className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className="h-12 px-2.5 flex items-center shrink-0"
          style={{ boxShadow: 'var(--dc-header-shadow)' }}
        >
          <button
            type="button"
            onClick={onOpenQuickSwitcher}
            className="w-full h-7 px-2 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-muted)] hover:text-[var(--dc-text-normal)] text-[12.5px] flex items-center justify-between gap-2 transition-colors"
          >
            <span className="truncate flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 shrink-0" />
              Яриа хайх эсвэл эхлүүлэх
            </span>
            <kbd className="text-[10px] font-mono opacity-75 shrink-0">Ctrl K</kbd>
          </button>
        </div>
      )}

      {/* Middle Scrollable List */}
      <div className="community-channel-scroll flex-1 overflow-y-auto dc-scroll-thin px-2 py-3 space-y-4 min-h-0">
        {mode === 'server' && server ? (
          server.categories.map((cat) => {
            const catChannels = server.channels.filter((c) => c.categoryId === cat.id);
            const isCollapsed = Boolean(cat.collapsed);

            return (
              <div key={cat.id} className="community-channel-category space-y-1">
                <div className="community-channel-category-heading flex items-center justify-between px-2 py-1.5 group">
                  <button
                    type="button"
                    onClick={() => onToggleCategory(cat.id)}
                    className="community-channel-category-toggle flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)] transition-colors min-w-0"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    )}
                    <span className="truncate">{cat.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCreateChannel(cat.id)}
                    title="Суваг нэмэх"
                    aria-label={`${cat.name} хэсэгт суваг нэмэх`}
                    className="community-channel-add p-1 rounded-md text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)] opacity-70 hover:opacity-100 transition-opacity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {catChannels.map((ch) => {
                  const isActive = ch.id === activeChannelId;
                  const isMuted = mutedChannelIds.includes(ch.id);
                  const isVoiceConnected = voice?.channelId === ch.id;

                  if (isCollapsed && !isActive && !ch.unread && !isVoiceConnected) {
                    return null;
                  }

                  if (ch.type === 'voice') {
                    const participants = [...(ch.voiceUserIds ?? [])];
                    if (isVoiceConnected && !participants.includes(currentUser.id)) {
                      participants.push(currentUser.id);
                    }

                    return (
                      <div key={ch.id} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isVoiceConnected) {
                              onOpenVoiceStage();
                            } else {
                              onJoinVoice(ch.id);
                            }
                          }}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[5px] text-[14px] font-medium transition-colors group ${
                            isVoiceConnected
                              ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)]'
                              : 'text-[var(--dc-text-muted)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-normal)]'
                          }`}
                        >
                          <Volume2
                            className={`w-[18px] h-[18px] shrink-0 ${
                              isVoiceConnected ? 'text-[var(--dc-green)]' : 'text-[var(--dc-text-muted)]'
                            }`}
                          />
                          <span className="truncate flex-1 text-left">{ch.name}</span>
                          {ch.userLimit && (
                            <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[var(--dc-rail)] text-[var(--dc-text-muted)]">
                              {participants.length}/{ch.userLimit}
                            </span>
                          )}
                        </button>

                        {participants.length > 0 && (
                          <div className="pl-7 pr-1 py-0.5 space-y-0.5">
                            {participants.map((uid) => {
                              const member = uid === currentUser.id ? currentUser : users[uid];
                              if (!member) return null;
                              const isSpeaking =
                                (uid === currentUser.id && isVoiceConnected && !micMuted && speakingUserId === uid) ||
                                (uid !== currentUser.id && speakingUserId === uid);

                              return (
                                <button
                                  key={uid}
                                  type="button"
                                  onClick={(e) => onUserClick(member, e)}
                                  className="w-full flex items-center gap-2 px-1.5 py-1 rounded-[4px] hover:bg-[var(--dc-hover)] text-left transition-colors"
                                >
                                  <UserAvatar
                                    user={member}
                                    size="xs"
                                    speaking={isSpeaking}
                                  />
                                  <span
                                    className={`text-[13px] truncate flex-1 ${
                                      isSpeaking
                                        ? 'text-[var(--dc-text-primary)] font-medium'
                                        : 'text-[var(--dc-text-secondary)]'
                                    }`}
                                  >
                                    {member.displayName}
                                  </span>
                                  {uid === currentUser.id && micMuted && (
                                    <MicOff className="w-3.5 h-3.5 text-[var(--dc-text-muted)] shrink-0" />
                                  )}
                                  {uid === currentUser.id && deafened && (
                                    <HeadphoneOff className="w-3.5 h-3.5 text-[var(--dc-text-muted)] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const Icon = ch.type === 'announcement' ? Megaphone : Hash;

                  return (
                    <div key={ch.id} className="community-channel-row relative flex items-center group">
                      {ch.unread && !isActive && !isMuted && (
                        <span className="absolute -left-2 w-1 h-2 rounded-r-full bg-[var(--dc-text-primary)]" />
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectChannel(ch.id)}
                        className={`community-channel-button w-full flex items-center gap-2 px-2.5 py-2 rounded-[7px] text-[14px] transition-colors ${
                          isActive
                            ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)] font-semibold'
                            : ch.unread && !isMuted
                              ? 'text-[var(--dc-text-primary)] font-semibold hover:bg-[var(--dc-hover)]'
                              : isMuted
                                ? 'text-[var(--dc-text-muted)] opacity-55 hover:bg-[var(--dc-hover)] hover:opacity-85'
                                : 'text-[var(--dc-text-muted)] font-medium hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-normal)]'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0 text-[var(--dc-text-muted)]" />
                        <span className="truncate flex-1 text-left">{ch.name}</span>
                        {ch.mentions && ch.mentions > 0 && !isActive ? (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--dc-red)] text-white text-[11px] font-bold flex items-center justify-center tabular-nums leading-none">
                            {ch.mentions}
                          </span>
                        ) : null}
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })
        ) : (
          /* Direct Messages Sidebar */
          <div className="space-y-3">
            <button
              type="button"
              onClick={onSelectFriends}
              className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-[5px] text-[15px] font-medium transition-colors ${
                showFriends
                  ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)] font-semibold'
                  : 'text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
              }`}
            >
              <Users className="w-5 h-5 shrink-0" />
              <span className="flex-1 text-left">Найзууд</span>
              {incomingRequestsCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--dc-red)] text-white text-[11px] font-bold flex items-center justify-center tabular-nums leading-none">
                  {incomingRequestsCount}
                </span>
              )}
            </button>

            <div className="pt-1">
              <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)]">
                <span>ШУУД ЗУРВАС</span>
                <button
                  type="button"
                  onClick={onOpenQuickSwitcher}
                  title="Шинэ яриа эхлүүлэх"
                  className="hover:text-[var(--dc-text-primary)] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-0.5 mt-1">
                {dmThreads
                  .filter((d) => !d.hidden)
                  .map((dm) => {
                    const user = users[dm.participantId];
                    if (!user) return null;
                    const isActive = !showFriends && activeDmId === dm.id;
                    return (
                      <div
                        key={dm.id}
                        className={`group flex items-center gap-2.5 px-2 py-1.5 rounded-[5px] transition-colors ${
                          isActive
                            ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)]'
                            : 'text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectDm(dm.id)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                        >
                          <UserAvatar
                            user={user}
                            size="sm"
                            showStatus
                            cutoutColor={isActive ? 'var(--dc-active)' : 'var(--dc-sidebar)'}
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-[14px] truncate leading-tight flex items-center ${
                                isActive || dm.unread ? 'font-semibold text-[var(--dc-text-primary)]' : 'font-medium'
                              }`}
                            >
                              <span className="truncate">{user.displayName}</span>
                              {user.isBot && <AppTag />}
                            </div>
                            {(user.customStatus || user.activity) && (
                              <div className="text-[11.5px] text-[var(--dc-text-muted)] truncate leading-tight mt-0.5">
                                {user.customStatus || user.activity}
                              </div>
                            )}
                          </div>
                        </button>
                        {dm.mentions && dm.mentions > 0 && !isActive ? (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--dc-red)] text-white text-[11px] font-bold flex items-center justify-center tabular-nums leading-none">
                            {dm.mentions}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCloseDm(dm.id)}
                            title="Яриа нуух"
                            aria-label={`${user.displayName} яриаг хаах`}
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)] transition-opacity"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Connected Voice Bar */}
      {voice && (
        <div className="px-2.5 py-2 bg-[var(--dc-panel)] border-t border-[var(--dc-divider)] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenVoiceStage}
              className="min-w-0 text-left group flex-1"
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--dc-green)] leading-tight">
                <Signal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Дуу холбогдсон</span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--dc-text-muted)] font-normal">
                  {formatDuration(voiceElapsed)}
                </span>
              </div>
              <div className="text-[11.5px] text-[var(--dc-text-muted)] group-hover:underline truncate leading-tight mt-0.5">
                {voice.channelName} / {voice.serverName}
              </div>
            </button>
            <button
              type="button"
              onClick={onDisconnectVoice}
              title="Дуут өрөөнөөс гарах"
              aria-label="Салгах"
              className="w-8 h-8 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-red)]/15 hover:text-[var(--dc-red)] transition-colors shrink-0"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5 mt-2">
            <button
              type="button"
              onClick={onToggleVideo}
              title="Камер"
              className={`h-8 rounded-[4px] flex items-center justify-center transition-colors ${
                voice.videoOn
                  ? 'bg-[var(--dc-green)] text-white'
                  : 'bg-[var(--dc-input)] text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
              }`}
            >
              {voice.videoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleScreenShare}
              title="Дэлгэц хуваалцах"
              className={`h-8 rounded-[4px] flex items-center justify-center transition-colors ${
                voice.screenSharing
                  ? 'bg-[var(--dc-green)] text-white'
                  : 'bg-[var(--dc-input)] text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
              }`}
            >
              <MonitorUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenSoundboard}
              title="Дууны самбар (Soundboard)"
              className="h-8 rounded-[4px] bg-[var(--dc-input)] text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)] flex items-center justify-center transition-colors"
            >
              <Music className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom User Control Bar */}
      <div className="h-[52px] px-2 bg-[var(--dc-panel)] border-t border-[var(--dc-divider)] flex items-center justify-between gap-1 shrink-0">
        <button
          type="button"
          onClick={onOpenStatusMenu}
          className="flex items-center gap-2 pl-0.5 pr-1.5 py-1 rounded-[5px] hover:bg-[var(--dc-hover)] transition-colors min-w-0 flex-1 text-left"
        >
          <UserAvatar
            user={currentUser}
            size="sm"
            showStatus
            cutoutColor="var(--dc-panel)"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-[var(--dc-text-primary)] truncate leading-tight">
              {currentUser.displayName}
            </div>
            <div className="text-[11px] text-[var(--dc-text-muted)] truncate leading-tight">
              {currentUser.customStatus || statusLabel(currentUser.status)}
            </div>
          </div>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleMic}
            title={micMuted ? 'Микрофон асаах' : 'Микрофон хаах'}
            aria-label={micMuted ? 'Микрофон асаах' : 'Микрофон хаах'}
            className={`w-8 h-8 rounded-[4px] flex items-center justify-center transition-colors ${
              micMuted
                ? 'text-[var(--dc-red)] bg-[var(--dc-red)]/12 hover:bg-[var(--dc-red)]/20'
                : 'text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)]'
            }`}
          >
            {micMuted ? <MicOff className="w-[18px] h-[18px]" /> : <Mic className="w-[18px] h-[18px]" />}
          </button>
          <button
            type="button"
            onClick={onToggleDeafen}
            title={deafened ? 'Чихэвч нээх' : 'Чихэвч хаах'}
            aria-label={deafened ? 'Чихэвч нээх' : 'Чихэвч хаах'}
            className={`w-8 h-8 rounded-[4px] flex items-center justify-center transition-colors ${
              deafened
                ? 'text-[var(--dc-red)] bg-[var(--dc-red)]/12 hover:bg-[var(--dc-red)]/20'
                : 'text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)]'
            }`}
          >
            {deafened ? (
              <HeadphoneOff className="w-[18px] h-[18px]" />
            ) : (
              <Headphones className="w-[18px] h-[18px]" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Хэрэглэгчийн тохиргоо"
            aria-label="Тохиргоо"
            className="w-8 h-8 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)] transition-colors"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
    </aside>
  );
};
