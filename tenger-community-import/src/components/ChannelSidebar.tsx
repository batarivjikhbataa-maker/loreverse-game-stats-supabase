import {
  ChevronDown,
  ExternalLink,
  ChevronRight,
  Hash,
  Headphones,
  HeadphoneOff,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Settings,
  Shield,
  UserPlus,
  Volume2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LocalUser } from '../hooks/useDiscordSocket';
import type { Channel, DiscordServer, RoleTier, VoiceParticipant } from '../types';
import { Avatar } from './Avatar';

interface ChannelSidebarProps {
  server?: DiscordServer;
  currentTier: RoleTier;
  activeChannelId: string;
  unreadChannels: Record<string, number>;
  voiceParticipants: VoiceParticipant[];
  localUser: LocalUser;
  connectedVoiceChannelId: string | null;
  muted: boolean;
  deafened: boolean;
  micActive: boolean;
  onSelectChannel: (channel: Channel) => void;
  onJoinVoice: (channel: Channel) => void;
  onLeaveVoice: () => void;
  onToggleMicCapture: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onOpenCreateChannel: (defaultCategory?: string, defaultType?: 'text' | 'voice') => void;
  onOpenServerSettings: () => void;
  onOpenPermissions: () => void;
  onOpenInvite: () => void;
  onOpenProfile: () => void;
}

const TIER_LABEL: Record<RoleTier, string> = {
  owner: 'Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  member: 'Member',
};

export function ChannelSidebar({
  server,
  currentTier,
  activeChannelId,
  unreadChannels,
  voiceParticipants,
  localUser,
  connectedVoiceChannelId,
  muted,
  deafened,
  micActive,
  onSelectChannel,
  onJoinVoice,
  onLeaveVoice,
  onToggleMicCapture,
  onToggleMute,
  onToggleDeafen,
  onOpenCreateChannel,
  onOpenServerSettings,
  onOpenPermissions,
  onOpenInvite,
  onOpenProfile,
}: ChannelSidebarProps) {
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [menuOpen, setMenuOpen] = useState(false);

  const canManageServer = currentTier === 'owner' || currentTier === 'admin';

  const groupedChannels = useMemo(() => {
    if (!server) return [];
    const map = new Map<string, Channel[]>();
    for (const ch of server.channels) {
      const cat = ch.category || 'Бусад';
      const arr = map.get(cat) || [];
      arr.push(ch);
      map.set(cat, arr);
    }
    return Array.from(map.entries());
  }, [server]);

  const connectedVoiceChannel = useMemo(() => {
    if (!server || !connectedVoiceChannelId) return null;
    return server.channels.find((c) => c.id === connectedVoiceChannelId) || null;
  }, [server, connectedVoiceChannelId]);

  const toggleCategory = (cat: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  return (
    <aside
      aria-label="Сувгуудын цэс"
      className="flex h-full w-[252px] shrink-0 flex-col border-r border-white/[0.06] bg-[#1B1D21]"
    >
      {/* Server Header */}
      <div className="relative shrink-0">
        {server?.bannerUrl ? (
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="group relative block h-[112px] w-full overflow-hidden border-b border-white/[0.06] text-left"
          >
            <img
              src={server.bannerUrl}
              alt={`${server.name} баннер`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/15 to-black/75" />
            <div className="absolute inset-x-0 top-0 flex h-12 items-center justify-between gap-2 px-4 text-white">
              <span className="truncate font-display text-[15px] font-bold tracking-tight drop-shadow">
                {server.name}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-white/90 transition-transform duration-150 ${menuOpen ? 'rotate-180' : ''}`}
              />
            </div>
            {server.description && (
              <span className="absolute bottom-2.5 left-4 right-4 truncate text-[10px] text-white/80 drop-shadow">
                {server.description}
              </span>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex h-[52px] w-full items-center justify-between border-b border-white/[0.06] px-4 text-left transition-colors hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <div className="truncate font-display text-[15px] font-bold tracking-tight text-white">
                {server?.name || 'LOREVERSE'}
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#B5BAC1] transition-transform duration-150 ${menuOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}

        {menuOpen && server && (
          <div className={`absolute left-2.5 right-2.5 ${server.bannerUrl ? 'top-[116px]' : 'top-[56px]'} z-30 rounded-lg border border-white/[0.08] bg-[#111214] p-1.5 shadow-xl`}>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                window.location.assign('https://loreversegame.wordpress.com/?section=profiles&returnTo=%2Fcommunity-app%2F');
              }}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm text-[#DBDEE1] transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <span className="whitespace-nowrap">Нэвтрэх / LOREVERSE профайл</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenInvite();
              }}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm text-[#949CF7] transition-colors hover:bg-[#5865F2] hover:text-white"
            >
              <span className="whitespace-nowrap">Хүмүүс урих</span>
              <UserPlus className="h-4 w-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenPermissions();
              }}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm text-[#DBDEE1] transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <span className="whitespace-nowrap">Эрхийн удирдлага</span>
              <Shield className="h-4 w-4 shrink-0" />
            </button>

            {canManageServer && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenCreateChannel();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm text-[#DBDEE1] transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <span className="whitespace-nowrap">Шинэ суваг үүсгэх</span>
                  <Plus className="h-4 w-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenServerSettings();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm text-[#DBDEE1] transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <span className="whitespace-nowrap">Серверийн тохиргоо</span>
                  <Settings className="h-4 w-4 shrink-0" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Channels List */}
      <div className="flex-1 overflow-y-auto px-2 py-3">
        {groupedChannels.map(([category, channels]) => {
          const collapsed = Boolean(collapsedCategories[category]);
          const defaultType = channels.every((c) => c.type === 'voice') ? 'voice' : 'text';

          return (
            <div key={category} className="mb-4">
              <div className="group flex items-center justify-between px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => toggleCategory(category)}
                  className="flex min-w-0 flex-1 items-center gap-1 text-left text-[11px] font-semibold tracking-wide text-[#949BA4] transition-colors hover:text-[#DBDEE1]"
                >
                  {collapsed ? (
                    <ChevronRight className="h-3 w-3 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3 w-3 shrink-0" />
                  )}
                  <span className="truncate">{category}</span>
                </button>
                {canManageServer && (
                  <button
                    type="button"
                    title={`${category} дотор суваг нэмэх`}
                    aria-label={`${category} дотор суваг нэмэх`}
                    onClick={() => onOpenCreateChannel(category, defaultType)}
                    className="rounded p-0.5 text-[#949BA4] opacity-70 transition-opacity hover:bg-white/[0.08] hover:text-white group-hover:opacity-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!collapsed && (
                <div className="mt-0.5 space-y-0.5">
                  {channels.map((ch) => {
                    const isActive = ch.id === activeChannelId;
                    const unread = unreadChannels[ch.id] || 0;
                    const isRestrictedForMembers =
                      !ch.permissions?.member?.canView || !ch.permissions?.member?.canSend;

                    const chVoiceUsers =
                      ch.type === 'voice'
                        ? voiceParticipants.filter(
                            (vp) => vp.serverId === server?.id && vp.channelId === ch.id
                          )
                        : [];

                    return (
                      <div key={ch.id}>
                        <button
                          type="button"
                          onClick={() => {
                            if (ch.type === 'voice') {
                              onJoinVoice(ch);
                            }
                            onSelectChannel(ch);
                          }}
                          className={`group flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm transition-colors ${
                            isActive
                              ? 'bg-white/[0.09] font-medium text-white'
                              : unread > 0
                                ? 'font-medium text-white hover:bg-white/[0.05]'
                                : 'text-[#949BA4] hover:bg-white/[0.05] hover:text-[#DBDEE1]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {ch.profileImageUrl ? (
                              <img
                                src={ch.profileImageUrl}
                                alt={ch.name}
                                referrerPolicy="no-referrer"
                                className="h-5 w-5 shrink-0 rounded object-cover"
                              />
                            ) : ch.type === 'text' ? (
                              <Hash className="h-4 w-4 shrink-0 text-[#80848E]" />
                            ) : (
                              <Volume2
                                className={`h-4 w-4 shrink-0 ${
                                  connectedVoiceChannelId === ch.id
                                    ? 'text-[#23A55A]'
                                    : 'text-[#80848E]'
                                }`}
                              />
                            )}
                            <span className="truncate">{ch.name}</span>
                          </span>

                          <span className="ml-2 flex shrink-0 items-center gap-1.5">
                            {isRestrictedForMembers && (
                              <Lock className="h-3 w-3 text-[#80848E]" aria-label="Хязгаарлалттай суваг" />
                            )}
                            {unread > 0 && !isActive && (
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#949CF7]">
                                {unread}
                              </span>
                            )}
                          </span>
                        </button>

                        {chVoiceUsers.length > 0 && (
                          <div className="ml-5 mt-0.5 space-y-0.5 border-l border-white/[0.08] pl-2.5">
                            {chVoiceUsers.map((vp) => (
                              <div
                                key={vp.userId}
                                className="flex items-center justify-between rounded px-1.5 py-1 text-xs text-[#DBDEE1]"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <Avatar
                                    name={vp.name}
                                    src={vp.avatar}
                                    size="xs"
                                    ringColor={vp.speaking ? '#23A55A' : undefined}
                                  />
                                  <span className="truncate">{vp.name}</span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1 text-[#949BA4]">
                                  {vp.muted && <MicOff className="h-3 w-3 text-[#DA373C]" />}
                                  {vp.deafened && <HeadphoneOff className="h-3 w-3 text-[#DA373C]" />}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Connected Voice Bar */}
      {connectedVoiceChannel && (
        <div className="border-t border-white/[0.06] bg-[#16181C] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#23A55A]">
                <Volume2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Дуут холболт идэвхтэй</span>
              </div>
              <p className="truncate text-xs text-[#949BA4]">{connectedVoiceChannel.name}</p>
            </div>
            <button
              type="button"
              title="Дуут өрөөнөөс гарах"
              aria-label="Дуут өрөөнөөс гарах"
              onClick={onLeaveVoice}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#B5BAC1] transition-colors hover:bg-[#DA373C]/15 hover:text-[#DA373C]"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={onToggleMicCapture}
            className={`mt-2 w-full rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              micActive
                ? 'bg-[#23A55A]/15 text-[#23A55A] hover:bg-[#23A55A]/25'
                : 'bg-white/[0.06] text-[#DBDEE1] hover:bg-white/[0.1]'
            }`}
          >
            {micActive ? 'Микрофон сонсож байна · Унтраах' : 'Бодит микрофон холбох'}
          </button>
        </div>
      )}

      {/* User Control Dock */}
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] bg-[#141518] px-2.5 py-2">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-white/[0.06]"
        >
          <Avatar
            name={localUser.name}
            src={localUser.avatar}
            size="sm"
            status={localUser.status}
            showStatus
          />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-white">{localUser.name}</div>
            <div className="truncate text-[11px] text-[#949BA4]">{TIER_LABEL[currentTier]}</div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <a
            href="https://loreversegame.wordpress.com/?section=profiles&returnTo=%2Fcommunity-app%2F"
            title="LOREVERSE профайл / Нэвтрэх"
            aria-label="LOREVERSE профайл / Нэвтрэх"
            className="flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[#B5BAC1] transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Профайл</span>
          </a>
          <button
            type="button"
            title={muted ? 'Микрофон нээх' : 'Микрофон хаах'}
            aria-label={muted ? 'Микрофон нээх' : 'Микрофон хаах'}
            onClick={onToggleMute}
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              muted
                ? 'bg-[#DA373C]/15 text-[#DA373C] hover:bg-[#DA373C]/25'
                : 'text-[#B5BAC1] hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            title={deafened ? 'Чихэвч нээх' : 'Чихэвч хаах'}
            aria-label={deafened ? 'Чихэвч нээх' : 'Чихэвч хаах'}
            onClick={onToggleDeafen}
            className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              deafened
                ? 'bg-[#DA373C]/15 text-[#DA373C] hover:bg-[#DA373C]/25'
                : 'text-[#B5BAC1] hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {deafened ? <HeadphoneOff className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
          </button>
          <button
            type="button"
            title="Профайл тохиргоо"
            aria-label="Профайл тохиргоо"
            onClick={onOpenProfile}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#B5BAC1] transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
