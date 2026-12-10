import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

declare global { interface Window { loreverseGetAccessToken?: () => string | null } }
import { connectLoreverse, uploadLoreverseServerMedia, updateLoreverseServerDetails, loadLoreverseWorkspace, loadDirectWorkspace, getOrCreateDirectConversation, sendLoreverseDirectMessage, sendLoreverseMessage, createLoreverseServer, createLoreverseChannel, joinLoreverseServer, subscribeLoreverseMessages, updateLoreversePresence, sendLoreverseFriendRequest, respondLoreverseFriendRequest, loadLoreverseServerMembers, setLoreverseServerMemberRole } from './lib/loreverse-backend';
import {
  ArrowDown,
  Hash,
  ImagePlus,
  Megaphone,
  X,
} from 'lucide-react';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatHeader } from './components/ChatHeader';
import { DiscoverView } from './components/DiscoverView';
import { FriendsView } from './components/FriendsView';
import { MemberList } from './components/MemberList';
import { MessageComposer } from './components/MessageComposer';
import { MessageItem } from './components/MessageItem';
import {
  CreateChannelModal,
  CreatePollModal,
  CreateServerModal,
  ImageLightbox,
  InviteModal,
  QuickSwitcherModal,
  ServerAdminModal,
  ServerSettingsModal,
  UserSettingsModal,
} from './components/Modals';
import {
  EmojiPickerPopover,
  InboxPopover,
  PinnedMessagesPopover,
  SearchDrawer,
  SoundboardPopover,
  StatusPopover,
  StickerPickerPopover,
  UserProfilePopout,
} from './components/Popovers';
import { ServerRail } from './components/ServerRail';
import { UserAvatar } from './components/UserAvatar';
import { VoiceStageView } from './components/VoiceStageView';
import { LoreverseAiAssistant } from './components/LoreverseAiAssistant';
import {
  createInitialState,
  loadPersistedState,
  pickSimulatedReply,
  SLASH_COMMANDS,
  STORAGE_KEY,
} from './data/seed';
import type {
  AppSettings,
  ChannelType,
  ChatMessage,
  MessageAttachment,
  PersistedState,
  Server,
  UserProfile,
  UserStatus,
  VoiceConnection,
} from './types';
import {
  formatDateDivider,
  generateId,
  isSameCalendarDay,
} from './utils/format';
import {
  playDeafenSound,
  playIncomingSound,
  playMessageSound,
  playMuteSound,
  playSoundboard,
  playVoiceJoinSound,
  playVoiceLeaveSound,
  type SoundboardKey,
} from './utils/sounds';

const FIVE_MINUTES = 5 * 60 * 1000;

export function App() {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const backendUserIdRef = useRef<string | null>(null);
  const backendReadyRef = useRef(false);
  const [backendConnected, setBackendConnected] = useState(false);

  // Navigation state
  const [activeView, setActiveView] = useState<'server' | 'dm' | 'discover'>('server');
  const [activeServerId, setActiveServerId] = useState<string>('srv_dev');
  const [activeChannelByServer, setActiveChannelByServer] = useState<Record<string, string>>({
    srv_dev: 'ch_dev_general',
    srv_game: 'ch_game_lobby',
    srv_design: 'ch_ds_inspo',
    srv_lofi: 'ch_lf_chat',
  });
  const [showFriends, setShowFriends] = useState(true);
  const [activeDmId, setActiveDmId] = useState<string>('dm_u_bataa');
  const [showVoiceStage, setShowVoiceStage] = useState(false);

  // Mobile drawers
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);

  // Voice & audio state
  const [voice, setVoice] = useState<VoiceConnection | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [speakingUserId, setSpeakingUserId] = useState<string | null>(null);

  // Chat interaction state
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<MessageAttachment[]>([]);
  const [typingByChannel, setTypingByChannel] = useState<Record<string, string[]>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Popovers & Modals
  const [profilePopout, setProfilePopout] = useState<{
    userId: string;
    anchor: { x: number; y: number };
  } | null>(null);
  const [statusAnchor, setStatusAnchor] = useState<{ x: number; y: number } | null>(null);
  const [emojiPicker, setEmojiPicker] = useState<{
    target: 'composer' | string;
    anchor: { x: number; y: number };
  } | null>(null);
  const [stickerAnchor, setStickerAnchor] = useState<{ x: number; y: number } | null>(null);
  const [soundboardAnchor, setSoundboardAnchor] = useState<{ x: number; y: number } | null>(null);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);

  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [createChannelCat, setCreateChannelCat] = useState<string | null | undefined>(undefined);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [serverAdminOpen, setServerAdminOpen] = useState(false);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement>(null);
  const insertEmojiRef = useRef<((emoji: string) => void) | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const replyTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);


  // Connect this UI to the existing LOREVERSE Supabase project and authenticated parent session.
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    let refreshTimer = 0;
    const start = async () => {
      try {
        const connected = await connectLoreverse();
        if (!active) return;
        backendUserIdRef.current = connected.userId;
        const [workspace, directWorkspace] = await Promise.all([loadLoreverseWorkspace(connected.userId, connected.user), loadDirectWorkspace(connected.userId)]);
        if (!active) return;
        setState((prev) => ({ ...prev, ...workspace, ...directWorkspace, users: { ...workspace.users, ...directWorkspace.users }, messages: { ...workspace.messages, ...directWorkspace.messages }, settings: { ...prev.settings, autoReplyEnabled: false } }));
        const firstServer = workspace.servers[0];
        const firstChannel = firstServer?.channels.find((c) => c.type !== 'voice');
        if (firstServer) setActiveServerId(firstServer.id);
        if (firstChannel) setActiveChannelByServer({ [firstServer.id]: firstChannel.id });
        setActiveView('server');
        setShowFriends(false);
        backendReadyRef.current = true;
        setBackendConnected(true);
        unsubscribe = subscribeLoreverseMessages((message) => {
          if (!active) return;
          setState((prev) => {
            const list = prev.messages[message.channelId] ?? [];
            if (list.some((item) => item.id === message.id)) return prev;
            const users = prev.users[message.authorId] ? prev.users : { ...prev.users, [message.authorId]: { id: message.authorId, displayName: 'LOREVERSE хэрэглэгч', username: 'user', status: 'online' as UserStatus, avatarBg: '#5865f2', avatarAccent: '#8ea1ff', initials: 'LU', bannerColor: '#4752c4', role: 'member' as UserProfile['role'], roles: [], bio: '', joinedAt: '' } };
            return { ...prev, users, messages: { ...prev.messages, [message.channelId]: [...list, message] } };
          });
        });
      } catch (error) {
        if (active) {
          backendReadyRef.current = false;
          setBackendConnected(false);
          console.error('LOREVERSE Community connection:', error);
        }
      }
    };
    void start();
    refreshTimer = window.setInterval(() => {
      const token = window.parent?.loreverseGetAccessToken?.();
      if (token && backendUserIdRef.current && token !== lastToken) {
        lastToken = token;
        void start();
      }
    }, 30000);
    let lastToken = window.parent?.loreverseGetAccessToken?.() ?? null;
    return () => { active = false; window.clearInterval(refreshTimer); unsubscribe(); };
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      replyTimersRef.current.forEach((t) => window.clearTimeout(t));
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-dark', 'theme-onyx', 'theme-light');
    if (state.settings.theme === 'light') {
      root.classList.add('theme-light');
    } else if (state.settings.theme === 'onyx') {
      root.classList.add('dark', 'theme-onyx');
    } else {
      root.classList.add('dark', 'theme-dark');
    }
  }, [state.settings.theme]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors (e.g. huge pasted images)
    }
  }, [state]);

  // Cross-tab real-time sync via BroadcastChannel
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel('cordmn_sync_v1');
    broadcastRef.current = bc;
    bc.onmessage = (event) => {
      const payload = event.data as { type: string; channelId?: string; message?: ChatMessage };
      if (payload?.type === 'NEW_MESSAGE' && payload.channelId && payload.message) {
        const chId = payload.channelId;
        const incoming = payload.message;
        setState((prev) => {
          const existing = prev.messages[chId] ?? [];
          if (existing.some((m) => m.id === incoming.id)) return prev;
          return {
            ...prev,
            messages: {
              ...prev.messages,
              [chId]: [...existing, incoming],
            },
          };
        });
      }
    };
    return () => {
      bc.close();
      broadcastRef.current = null;
    };
  }, []);

  // Ctrl+K / Cmd+K Quick Switcher
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSwitcherOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Active server / channel / DM resolution
  const activeServer = useMemo(
    () => state.servers.find((s) => s.id === activeServerId) ?? state.servers[0] ?? null,
    [state.servers, activeServerId],
  );

  const activeChannel = useMemo(() => {
    if (activeView !== 'server' || !activeServer) return null;
    const savedId = activeChannelByServer[activeServer.id];
    const found = activeServer.channels.find((c) => c.id === savedId && c.type !== 'voice');
    return found ?? activeServer.channels.find((c) => c.type !== 'voice') ?? null;
  }, [activeView, activeServer, activeChannelByServer]);

  const activeDmThread = useMemo(() => {
    if (activeView !== 'dm' || showFriends) return null;
    return state.dmThreads.find((d) => d.id === activeDmId) ?? null;
  }, [activeView, showFriends, state.dmThreads, activeDmId]);

  const activeDmUser = activeDmThread ? state.users[activeDmThread.participantId] ?? null : null;

  const activeConversationId =
    activeView === 'server'
      ? activeChannel?.id ?? null
      : activeView === 'dm' && !showFriends
        ? activeDmThread?.id ?? null
        : null;

  const activeMessages = useMemo(
    () => (activeConversationId ? state.messages[activeConversationId] ?? [] : []),
    [state.messages, activeConversationId],
  );

  const allUsersMap = useMemo(
    () => ({ ...state.users, [state.currentUser.id]: state.currentUser }),
    [state.users, state.currentUser],
  );

  const activeServerMembers = useMemo(() => {
    if (!activeServer) return [];
    return activeServer.memberIds
      .map((id) => allUsersMap[id])
      .filter((u): u is UserProfile => Boolean(u));
  }, [activeServer, allUsersMap]);

  const dmUnreadTotal = useMemo(
    () => state.dmThreads.reduce((sum, d) => sum + (d.mentions ?? 0), 0),
    [state.dmThreads],
  );

  const incomingRequestsCount = useMemo(
    () => state.friendRequests.filter((r) => r.direction === 'incoming').length,
    [state.friendRequests],
  );

  // Voice participants & simulated speaking ring
  const voiceParticipants = useMemo(() => {
    if (!voice) return [];
    if (voice.serverId === 'dm') {
      const targetId = voice.channelId.replace(/^dm_/, '');
      const other = allUsersMap[targetId];
      return other ? [state.currentUser, other] : [state.currentUser];
    }
    const srv = state.servers.find((s) => s.id === voice.serverId);
    const ch = srv?.channels.find((c) => c.id === voice.channelId);
    const ids = Array.from(new Set([...(ch?.voiceUserIds ?? []), state.currentUser.id]));
    return ids.map((id) => allUsersMap[id]).filter((u): u is UserProfile => Boolean(u));
  }, [voice, state.servers, state.currentUser, allUsersMap]);

  useEffect(() => {
    if (!voice || voiceParticipants.length === 0) {
      setSpeakingUserId(null);
      return;
    }
    const id = window.setInterval(() => {
      const pool = voiceParticipants.filter((u) => !(u.id === state.currentUser.id && micMuted));
      if (pool.length === 0 || Math.random() < 0.35) {
        setSpeakingUserId(null);
      } else {
        setSpeakingUserId(pool[Math.floor(Math.random() * pool.length)].id);
      }
    }, 1500);
    return () => window.clearInterval(id);
  }, [voice, voiceParticipants, micMuted, state.currentUser.id]);

  // Scroll to bottom when conversation switches
  const scrollToBottom = useCallback((smooth = false) => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  useEffect(() => {
    setReplyTo(null);
    setEditingMsgId(null);
    setSearchQuery('');
    setPinsOpen(false);
    setPendingAttachments([]);
    requestAnimationFrame(() => scrollToBottom(false));
  }, [activeConversationId, scrollToBottom]);

  // Scroll when new messages arrive if near bottom
  const prevLenRef = useRef(0);
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 180;
    if (activeMessages.length > prevLenRef.current && isNearBottom) {
      requestAnimationFrame(() => scrollToBottom(true));
    }
    prevLenRef.current = activeMessages.length;
  }, [activeMessages.length, scrollToBottom]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 260);
  };

  // Mark channel read helper
  const clearChannelUnread = useCallback((serverId: string, channelId: string) => {
    setState((prev) => ({
      ...prev,
      servers: prev.servers.map((s) =>
        s.id === serverId
          ? {
              ...s,
              channels: s.channels.map((c) =>
                c.id === channelId ? { ...c, unread: false, mentions: 0 } : c,
              ),
            }
          : s,
      ),
    }));
  }, []);

  const handleSelectServer = (serverId: string) => {
    setActiveView('server');
    setActiveServerId(serverId);
    setShowVoiceStage(false);
    const srv = state.servers.find((s) => s.id === serverId);
    if (srv) {
      const chId =
        activeChannelByServer[serverId] ??
        srv.channels.find((c) => c.type !== 'voice')?.id;
      if (chId) clearChannelUnread(serverId, chId);
    }
  };

  const handleSelectChannel = (channelId: string) => {
    if (!activeServer) return;
    setActiveView('server');
    setShowVoiceStage(false);
    setActiveChannelByServer((prev) => ({ ...prev, [activeServer.id]: channelId }));
    clearChannelUnread(activeServer.id, channelId);
    setMobileMenuOpen(false);
  };

  const handleSelectChannelInServer = (serverId: string, channelId: string) => {
    setActiveView('server');
    setActiveServerId(serverId);
    setShowVoiceStage(false);
    setActiveChannelByServer((prev) => ({ ...prev, [serverId]: channelId }));
    clearChannelUnread(serverId, channelId);
    setMobileMenuOpen(false);
  };

  const openOrCreateDm = useCallback(async (userId: string) => {
    if (!backendReadyRef.current || !backendUserIdRef.current) { showToast('LOREVERSE бүртгэлээр нэвтэрнэ үү.'); return ''; }
    let dmId: string;
    try { dmId = await getOrCreateDirectConversation(backendUserIdRef.current, userId); }
    catch (error) { showToast(error instanceof Error ? error.message : 'Шууд чат нээж чадсангүй.'); return ''; }
    setState((prev) => {
      const exists = prev.dmThreads.find((d) => d.id === dmId);
      const nextThreads = exists
        ? prev.dmThreads.map((d) =>
            d.id === dmId ? { ...d, hidden: false, unread: false, mentions: 0 } : d,
          )
        : [{ id: dmId, participantId: userId }, ...prev.dmThreads];
      return { ...prev, dmThreads: nextThreads };
    });
    setActiveView('dm');
    setShowFriends(false);
    setShowVoiceStage(false);
    setActiveDmId(dmId);
    setMobileMenuOpen(false);
    return dmId;
  }, [showToast]);

  // Append a message cleanly + broadcast across tabs
  const appendMessage = useCallback((channelId: string, msg: ChatMessage, broadcast = true) => {
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [channelId]: [...(prev.messages[channelId] ?? []), msg],
      },
    }));
    if (broadcast) {
      broadcastRef.current?.postMessage({ type: 'NEW_MESSAGE', channelId, message: msg });
    }
  }, []);

  // Simulated contextual community member reply
  const scheduleSimulatedReply = useCallback(
    (
      channelId: string,
      userText: string,
      userMsgId: string,
      isDm: boolean,
      dmParticipantId: string | undefined,
      memberIds: string[],
    ) => {
      if (!state.settings.autoReplyEnabled) return;
      const suggestion = pickSimulatedReply(
        userText,
        channelId,
        isDm,
        dmParticipantId,
        allUsersMap,
        memberIds,
      );
      if (!suggestion) return;

      const startDelay = 650 + Math.floor(Math.random() * 600);
      const typingDuration = 1200 + Math.floor(Math.random() * 1100);

      const t1 = window.setTimeout(() => {
        setTypingByChannel((prev) => ({
          ...prev,
          [channelId]: Array.from(new Set([...(prev[channelId] ?? []), suggestion.authorId])),
        }));

        if (suggestion.reaction) {
          setState((prev) => ({
            ...prev,
            messages: {
              ...prev.messages,
              [channelId]: (prev.messages[channelId] ?? []).map((m) => {
                if (m.id !== userMsgId) return m;
                const existing = m.reactions.find((r) => r.emoji === suggestion.reaction);
                if (existing) {
                  if (existing.userIds.includes(suggestion.authorId)) return m;
                  return {
                    ...m,
                    reactions: m.reactions.map((r) =>
                      r.emoji === suggestion.reaction
                        ? { ...r, userIds: [...r.userIds, suggestion.authorId] }
                        : r,
                    ),
                  };
                }
                return {
                  ...m,
                  reactions: [
                    ...m.reactions,
                    { emoji: suggestion.reaction!, userIds: [suggestion.authorId] },
                  ],
                };
              }),
            },
          }));
        }
      }, startDelay);

      const t2 = window.setTimeout(() => {
        setTypingByChannel((prev) => ({
          ...prev,
          [channelId]: (prev[channelId] ?? []).filter((id) => id !== suggestion.authorId),
        }));
        const replyMsg: ChatMessage = {
          id: generateId('m'),
          channelId,
          authorId: suggestion.authorId,
          content: suggestion.content,
          timestamp: Date.now(),
          reactions: [],
        };
        appendMessage(channelId, replyMsg, false);
        playIncomingSound(state.settings.soundEnabled && !deafened);
      }, startDelay + typingDuration);

      replyTimersRef.current.push(t1, t2);
    },
    [state.settings.autoReplyEnabled, state.settings.soundEnabled, allUsersMap, appendMessage, deafened],
  );

  // Send message & slash command processing
  const handleSendMessage = (rawText: string) => {
    if (!activeConversationId) return;
    // Require a verified backend session for every command and message.
    if (!backendReadyRef.current || !backendUserIdRef.current) {
      showToast('LOREVERSE бүртгэлээр нэвтэрч Community ашиглана уу.');
      return;
    }
    const trimmed = rawText.trim();
    const isDm = activeView === 'dm';

    // Handle slash commands
    if (trimmed.startsWith('/')) {
      const [cmd, ...restParts] = trimmed.split(' ');
      const rest = restParts.join(' ').trim();

      if (cmd.toLowerCase() === '/help') {
        const list = SLASH_COMMANDS.map((c) => `• \`${c.usage}\` — ${c.description}`).join('\n');
        appendMessage(
          activeConversationId,
          {
            id: generateId('m'),
            channelId: activeConversationId,
            authorId: 'u_bot',
            content: `**Боломжит командууд:**\n${list}`,
            timestamp: Date.now(),
            reactions: [],
          },
          false,
        );
        playIncomingSound(state.settings.soundEnabled);
        return;
      }

      if (cmd.toLowerCase() === '/dice') {
        const roll = Math.floor(Math.random() * 6) + 1;
        appendMessage(
          activeConversationId,
          {
            id: generateId('m'),
            channelId: activeConversationId,
            authorId: 'u_bot',
            content: `🎲 **${state.currentUser.displayName}** шоо хаяад **${roll}** буулгалаа!`,
            timestamp: Date.now(),
            reactions: [],
          },
          false,
        );
        playMessageSound(state.settings.soundEnabled);
        return;
      }

      if (cmd.toLowerCase() === '/flip') {
        const side = Math.random() < 0.5 ? 'Сүлд 🪙' : 'Тоо 🪙';
        appendMessage(
          activeConversationId,
          {
            id: generateId('m'),
            channelId: activeConversationId,
            authorId: 'u_bot',
            content: `**${state.currentUser.displayName}** зоос шидээд **${side}** гарлаа!`,
            timestamp: Date.now(),
            reactions: [],
          },
          false,
        );
        playMessageSound(state.settings.soundEnabled);
        return;
      }

      if (cmd.toLowerCase() === '/clear') {
        setState((prev) => ({
          ...prev,
          messages: {
            ...prev.messages,
            [activeConversationId]: (prev.messages[activeConversationId] ?? []).filter(
              (m) => m.authorId !== prev.currentUser.id,
            ),
          },
        }));
        showToast('Энэ сувгийн таны зурвасууд цэвэрлэгдлээ');
        return;
      }

      if (cmd.toLowerCase() === '/poll' && rest.includes('|')) {
        const parts = rest
          .split('|')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length >= 3) {
          handleCreatePoll(parts[0], parts.slice(1, 6));
          return;
        }
      }

      if (cmd.toLowerCase() === '/shrug') {
        const content = rest ? `${rest} ¯\\_(ツ)_/¯` : '¯\\_(ツ)_/¯';
        const msg: ChatMessage = {
          id: generateId('m'),
          channelId: activeConversationId,
          authorId: state.currentUser.id,
          content,
          timestamp: Date.now(),
          replyToId: replyTo?.id,
          reactions: [],
        };
        appendMessage(activeConversationId, msg);
        setReplyTo(null);
        playMessageSound(state.settings.soundEnabled);
        requestAnimationFrame(() => scrollToBottom(true));
        return;
      }
    }

    if (!backendReadyRef.current || !backendUserIdRef.current) {
      showToast('LOREVERSE бүртгэлээр нэвтэрч Community ашиглана уу.');
      return;
    }
    if (pendingAttachments.length) {
      showToast('Файл хавсралтын холболт дараагийн алхамд хийгдэнэ.');
      return;
    }
    const send = activeView === 'dm'
      ? sendLoreverseDirectMessage(activeConversationId, backendUserIdRef.current, trimmed)
      : sendLoreverseMessage(activeConversationId, backendUserIdRef.current, trimmed);
    void send.then((newMsg) => {
      setState((prev) => {
        const list = prev.messages[activeConversationId] ?? [];
        if (list.some((m) => m.id === newMsg.id)) return prev;
        return { ...prev, messages: { ...prev.messages, [activeConversationId]: [...list, newMsg] } };
      });
      setReplyTo(null);
      playMessageSound(state.settings.soundEnabled);
      requestAnimationFrame(() => scrollToBottom(true));
    }).catch((error) => showToast(error instanceof Error ? error.message : 'Мессеж илгээж чадсангүй.'));
  };

  const handleSendSticker = (stickerId: string) => {
    if (!activeConversationId) return;
    const msg: ChatMessage = {
      id: generateId('m'),
      channelId: activeConversationId,
      authorId: state.currentUser.id,
      content: '',
      timestamp: Date.now(),
      replyToId: replyTo?.id,
      attachments: [
        {
          id: generateId('stk'),
          type: 'sticker',
          stickerId,
          name: stickerId,
        },
      ],
      reactions: [],
    };
    appendMessage(activeConversationId, msg);
    setReplyTo(null);
    playMessageSound(state.settings.soundEnabled);
    requestAnimationFrame(() => scrollToBottom(true));
  };

  const handleCreatePoll = (question: string, options: string[]) => {
    if (!activeConversationId) return;
    const msg: ChatMessage = {
      id: generateId('m'),
      channelId: activeConversationId,
      authorId: state.currentUser.id,
      content: '',
      timestamp: Date.now(),
      poll: {
        question,
        options: options.map((label, idx) => ({
          id: `opt_${Date.now()}_${idx}`,
          label,
          voterIds: [],
        })),
      },
      reactions: [],
    };
    appendMessage(activeConversationId, msg);
    playMessageSound(state.settings.soundEnabled);
    requestAnimationFrame(() => scrollToBottom(true));
  };

  const handleVotePoll = (msgId: string, optionId: string) => {
    if (!activeConversationId) return;
    const myId = state.currentUser.id;
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [activeConversationId]: (prev.messages[activeConversationId] ?? []).map((m) => {
          if (m.id !== msgId || !m.poll) return m;
          const alreadyVotedThis = m.poll.options
            .find((o) => o.id === optionId)
            ?.voterIds.includes(myId);
          return {
            ...m,
            poll: {
              ...m.poll,
              options: m.poll.options.map((o) => {
                const withoutMe = o.voterIds.filter((id) => id !== myId);
                if (o.id === optionId && !alreadyVotedThis) {
                  return { ...o, voterIds: [...withoutMe, myId] };
                }
                return { ...o, voterIds: withoutMe };
              }),
            },
          };
        }),
      },
    }));
  };

  const handleSaveEdit = (msgId: string, newContent: string) => {
    if (!activeConversationId) return;
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [activeConversationId]: (prev.messages[activeConversationId] ?? []).map((m) =>
          m.id === msgId ? { ...m, content: newContent, editedAt: Date.now() } : m,
        ),
      },
    }));
    setEditingMsgId(null);
  };

  const handleDeleteMessage = (msgId: string) => {
    if (!activeConversationId) return;
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [activeConversationId]: (prev.messages[activeConversationId] ?? []).filter(
          (m) => m.id !== msgId,
        ),
      },
    }));
  };

  const handleTogglePin = (msgId: string) => {
    if (!activeConversationId) return;
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [activeConversationId]: (prev.messages[activeConversationId] ?? []).map((m) =>
          m.id === msgId ? { ...m, pinned: !m.pinned } : m,
        ),
      },
    }));
  };

  const handleToggleReaction = (msgId: string, emoji: string) => {
    if (!activeConversationId) return;
    const myId = state.currentUser.id;
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [activeConversationId]: (prev.messages[activeConversationId] ?? []).map((m) => {
          if (m.id !== msgId) return m;
          const existing = m.reactions.find((r) => r.emoji === emoji);
          if (!existing) {
            return { ...m, reactions: [...m.reactions, { emoji, userIds: [myId] }] };
          }
          const hasMe = existing.userIds.includes(myId);
          const nextIds = hasMe
            ? existing.userIds.filter((id) => id !== myId)
            : [...existing.userIds, myId];
          return {
            ...m,
            reactions:
              nextIds.length === 0
                ? m.reactions.filter((r) => r.emoji !== emoji)
                : m.reactions.map((r) => (r.emoji === emoji ? { ...r, userIds: nextIds } : r)),
          };
        }),
      },
    }));
  };

  const handleJumpToMessage = (msgId: string) => {
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(msgId);
      window.setTimeout(() => setHighlightedMsgId(null), 1500);
    }
  };

  const handleQuickDm = async (userId: string, text: string) => {
    const dmId = await openOrCreateDm(userId);
    if (!dmId || !backendUserIdRef.current) return;
    const msg: ChatMessage = {
      id: generateId('m'),
      channelId: dmId,
      authorId: state.currentUser.id,
      content: text,
      timestamp: Date.now(),
      reactions: [],
    };
    void sendLoreverseDirectMessage(dmId, backendUserIdRef.current, text).then((saved) => appendMessage(dmId, saved, false)).catch((error) => showToast(error instanceof Error ? error.message : 'Шууд мессеж илгээж чадсангүй.'));
    playMessageSound(state.settings.soundEnabled);
  };

  // Voice handlers
  const handleJoinVoice = (channelId: string) => {
    if (!activeServer) return;
    const ch = activeServer.channels.find((c) => c.id === channelId);
    if (!ch) return;
    setVoice({
      channelId: ch.id,
      serverId: activeServer.id,
      channelName: ch.name,
      serverName: activeServer.name,
      connectedAt: Date.now(),
      videoOn: false,
      screenSharing: false,
    });
    playVoiceJoinSound(state.settings.soundEnabled);
    showToast(`🔊 ${ch.name} дуут өрөөнд холбогдлоо`);
  };

  const handleStartDmCall = (userId: string) => {
    const user = allUsersMap[userId];
    if (!user) return;
    setVoice({
      channelId: `dm_${userId}`,
      serverId: 'dm',
      channelName: user.displayName,
      serverName: 'Шууд дуудлага',
      connectedAt: Date.now(),
      videoOn: false,
      screenSharing: false,
    });
    setShowVoiceStage(true);
    playVoiceJoinSound(state.settings.soundEnabled);
  };

  const handleDisconnectVoice = () => {
    setVoice(null);
    setShowVoiceStage(false);
    playVoiceLeaveSound(state.settings.soundEnabled);
  };

  const handleToggleMic = () => {
    setMicMuted((prev) => {
      const next = !prev;
      if (!next && deafened) setDeafened(false);
      playMuteSound(next, state.settings.soundEnabled);
      return next;
    });
  };

  const handleToggleDeafen = () => {
    setDeafened((prev) => {
      const next = !prev;
      if (next) setMicMuted(true);
      playDeafenSound(next, state.settings.soundEnabled);
      return next;
    });
  };

  const handlePlaySoundboard = (key: SoundboardKey, label: string) => {
    playSoundboard(key, state.settings.soundEnabled && !deafened);
    showToast(`🎵 Дуу тоглууллаа: ${label}`);
  };

  // Server & Channel creation
  const handleCreateServer = async (
    name: string,
    color: { bg: string; accent: string },
    description: string,
    iconFile?: File,
    bannerFile?: File,
  ) => {
    if (!backendReadyRef.current) throw new Error('LOREVERSE бүртгэлээр нэвтэрч сервер үүсгэнэ үү.');
    const serverId = await createLoreverseServer(name, description);
    await uploadLoreverseServerMedia(serverId, iconFile, bannerFile);
    const connected = await connectLoreverse();
    const workspace = await loadLoreverseWorkspace(connected.userId, connected.user);
    setState((prev) => ({ ...prev, ...workspace }));
    const created = workspace.servers.find((server) => server.id === serverId);
    const firstChannel = created?.channels.find((channel) => channel.type !== 'voice');
    if (created) setActiveServerId(created.id);
    if (firstChannel) setActiveChannelByServer((prev) => ({ ...prev, [serverId]: firstChannel.id }));
    setActiveView('server');
    setShowFriends(false);
    setShowVoiceStage(false);
    showToast(`“${name}” сервер үүслээ`);
  };

  const handleCreateChannel = (
    name: string,
    type: ChannelType,
    categoryId: string,
    topic: string,
  ) => {
    if (!activeServer || !backendReadyRef.current) return;
    void createLoreverseChannel(activeServer.id, name, type, topic).then(async () => {
      const connected = await connectLoreverse();
      const workspace = await loadLoreverseWorkspace(connected.userId, connected.user);
      setState((prev) => ({ ...prev, ...workspace }));
      const refreshed = workspace.servers.find((s) => s.id === activeServer.id);
      const created = refreshed?.channels.find((c) => c.name === name && c.type === type);
      if (created && type !== 'voice') setActiveChannelByServer((prev) => ({ ...prev, [activeServer.id]: created.id }));
      showToast('Суваг Supabase-д хадгалагдлаа');
    }).catch((error) => showToast(error instanceof Error ? error.message : 'Суваг үүсгэж чадсангүй.'));
    return;
    const chId = generateId('ch');
    setState((prev) => ({
      ...prev,
      servers: prev.servers.map((s) =>
        s.id === activeServer.id
          ? {
              ...s,
              channels: [
                ...s.channels,
                {
                  id: chId,
                  serverId: s.id,
                  categoryId,
                  name,
                  type,
                  topic: topic || undefined,
                  voiceUserIds: type === 'voice' ? [] : undefined,
                },
              ],
            }
          : s,
      ),
      messages: type === 'voice' ? prev.messages : { ...prev.messages, [chId]: [] },
    }));

    if (type !== 'voice') {
      setActiveChannelByServer((prev) => ({ ...prev, [activeServer.id]: chId }));
      setShowVoiceStage(false);
    }
    showToast(`${type === 'voice' ? '🔊' : '#'} ${name} суваг үүслээ`);
  };

  const handleJoinDiscoverServer = (srv: Server) => {
    if (!backendReadyRef.current) return;
    void joinLoreverseServer(srv.id).then(async () => {
      const connected = await connectLoreverse();
      const workspace = await loadLoreverseWorkspace(connected.userId, connected.user);
      setState((prev) => ({ ...prev, ...workspace }));
      setActiveServerId(srv.id);
      const firstChannel = workspace.servers.find((server) => server.id === srv.id)?.channels.find((channel) => channel.type !== 'voice');
      if (firstChannel) setActiveChannelByServer((prev) => ({ ...prev, [srv.id]: firstChannel.id }));
      setActiveView('server');
      setShowFriends(false);
      setShowVoiceStage(false);
      showToast('Серверт амжилттай нэгдлээ');
    }).catch((error) => showToast(error instanceof Error ? error.message : 'Серверт нэгдэж чадсангүй.'));
  };

  // Drag & Drop image files onto chat
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 4);
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPendingAttachments((prev) => [
            ...prev,
            { id: generateId('att'), type: 'image', url: reader.result as string, name: file.name },
          ]);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Mentions inbox
  const inboxItems = useMemo(() => {
    const meName = `@${state.currentUser.displayName.toLowerCase()}`;
    const meUser = `@${state.currentUser.username.toLowerCase()}`;
    const list: Array<{
      message: ChatMessage;
      channelLabel: string;
      serverId?: string;
      isDm?: boolean;
    }> = [];

    for (const srv of state.servers) {
      for (const ch of srv.channels) {
        const msgs = state.messages[ch.id] ?? [];
        for (const m of msgs) {
          if (m.authorId === state.currentUser.id) continue;
          const lower = m.content.toLowerCase();
          if (lower.includes(meName) || lower.includes(meUser)) {
            list.push({
              message: m,
              channelLabel: `${srv.name} · #${ch.name}`,
              serverId: srv.id,
            });
          }
        }
      }
    }
    return list.sort((a, b) => b.message.timestamp - a.message.timestamp);
  }, [state.servers, state.messages, state.currentUser.displayName, state.currentUser.username, state.currentUser.id]);

  const pinnedMessages = useMemo(
    () => activeMessages.filter((m) => m.pinned),
    [activeMessages],
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return activeMessages
      .filter((m) => m.content.toLowerCase().includes(q))
      .slice()
      .reverse();
  }, [activeMessages, searchQuery]);

  const typingUsers = useMemo(() => {
    if (!activeConversationId) return [];
    return (typingByChannel[activeConversationId] ?? [])
      .map((id) => allUsersMap[id])
      .filter((u): u is UserProfile => Boolean(u));
  }, [activeConversationId, typingByChannel, allUsersMap]);

  const openUserPopout = (user: UserProfile, e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setProfilePopout({
      userId: user.id,
      anchor: { x: rect.right + 10, y: rect.top },
    });
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const updateProfile = (patch: Partial<UserProfile>) => {
    setState((prev) => {
      const updated = { ...prev.currentUser, ...patch };
      return {
        ...prev,
        currentUser: updated,
        users: { ...prev.users, [updated.id]: updated },
      };
    });
  };

  const handleChangeStatus = (status: UserStatus) => {
    updateProfile({ status });
    if (backendReadyRef.current) void updateLoreversePresence(status, state.currentUser).catch((error) => showToast(error instanceof Error ? error.message : 'Төлөв хадгалж чадсангүй.'));
  };

  const handleToggleCategory = (categoryId: string) => {
    if (!activeServer) return;
    setState((prev) => ({
      ...prev,
      servers: prev.servers.map((s) =>
        s.id === activeServer.id
          ? {
              ...s,
              categories: s.categories.map((c) =>
                c.id === categoryId ? { ...c, collapsed: !c.collapsed } : c,
              ),
            }
          : s,
      ),
    }));
  };

  const handleToggleChannelMute = () => {
    if (!activeChannel) return;
    const isMuted = state.mutedChannelIds.includes(activeChannel.id);
    setState((prev) => ({
      ...prev,
      mutedChannelIds: isMuted
        ? prev.mutedChannelIds.filter((id) => id !== activeChannel.id)
        : [...prev.mutedChannelIds, activeChannel.id],
    }));
    showToast(isMuted ? `#${activeChannel.name} мэдэгдэл нээгдлээ` : `#${activeChannel.name} дуугүй боллоо`);
  };

  const handleSendFriendRequest = async (username: string) => {
    try {
      const target = await sendLoreverseFriendRequest(username);
      setState((prev) => ({
        ...prev,
        users: { ...prev.users, [target.id]: target },
        friendRequests: [{ id: generateId('fr'), userId: target.id, direction: 'outgoing', createdAt: 'Саяхан' }, ...prev.friendRequests],
      }));
      return { ok: true, message: `${target.displayName} (@${target.username}) руу найзын хүсэлт илгээлээ.` };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'Найзын хүсэлт илгээж чадсангүй.' };
    }
  };

  const sidebarProps = {
    mode: (activeView === 'server' ? 'server' : 'dm') as 'server' | 'dm',
    server: activeServer,
    activeChannelId: activeChannel?.id ?? null,
    activeDmId: activeDmThread?.id ?? null,
    showFriends,
    dmThreads: state.dmThreads,
    users: allUsersMap,
    currentUser: state.currentUser,
    mutedChannelIds: state.mutedChannelIds,
    voice,
    speakingUserId,
    micMuted,
    deafened,
    incomingRequestsCount,
    onSelectChannel: handleSelectChannel,
    onJoinVoice: handleJoinVoice,
    onOpenVoiceStage: () => {
      setShowVoiceStage(true);
      setMobileMenuOpen(false);
    },
    onDisconnectVoice: handleDisconnectVoice,
    onToggleVideo: () => setVoice((v) => (v ? { ...v, videoOn: !v.videoOn } : null)),
    onToggleScreenShare: () =>
      setVoice((v) => (v ? { ...v, screenSharing: !v.screenSharing } : null)),
    onOpenSoundboard: (e: React.MouseEvent<HTMLButtonElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      setSoundboardAnchor({ x: r.left, y: r.top });
    },
    onToggleCategory: handleToggleCategory,
    onOpenCreateChannel: (catId?: string) => setCreateChannelCat(catId ?? null),
    onOpenInvite: () => setInviteOpen(true),
    onOpenQuickSwitcher: () => setQuickSwitcherOpen(true),
    onSelectFriends: () => {
      setActiveView('dm');
      setShowFriends(true);
      setShowVoiceStage(false);
      setMobileMenuOpen(false);
    },
    onSelectDm: (dmId: string) => {
      setActiveView('dm');
      setShowFriends(false);
      setShowVoiceStage(false);
      setActiveDmId(dmId);
      setState((prev) => ({
        ...prev,
        dmThreads: prev.dmThreads.map((d) =>
          d.id === dmId ? { ...d, unread: false, mentions: 0 } : d,
        ),
      }));
      setMobileMenuOpen(false);
    },
    onCloseDm: (dmId: string) => {
      setState((prev) => ({
        ...prev,
        dmThreads: prev.dmThreads.map((d) => (d.id === dmId ? { ...d, hidden: true } : d)),
      }));
      if (activeDmId === dmId) setShowFriends(true);
    },
    onToggleMic: handleToggleMic,
    onToggleDeafen: handleToggleDeafen,
    onOpenStatusMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      setStatusAnchor({ x: r.left, y: r.top });
    },
    onOpenSettings: () => setServerSettingsOpen(true),
    onOpenAdmin: () => setServerAdminOpen(true),
    onUserClick: openUserPopout,
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[var(--dc-rail)] text-[var(--dc-text-normal)]">
      {/* Desktop Left Navigation: Server Rail + Channel/DM Sidebar */}
      <div className="hidden md:flex h-full shrink-0">
        <ServerRail
          servers={state.servers}
          activeView={activeView}
          activeServerId={activeServer?.id ?? null}
          dmUnreadTotal={dmUnreadTotal}
          onSelectHome={() => {
            setActiveView('dm');
            setShowVoiceStage(false);
          }}
          onSelectServer={handleSelectServer}
          onOpenCreateServer={() => setCreateServerOpen(true)}
          onOpenDiscover={() => {
            setActiveView('discover');
            setShowVoiceStage(false);
          }}
        />
        {activeView !== 'discover' && <ChannelSidebar {...sidebarProps} />}
      </div>

      {/* Mobile Left Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/60 flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="flex h-full shadow-2xl">
            <ServerRail
              servers={state.servers}
              activeView={activeView}
              activeServerId={activeServer?.id ?? null}
              dmUnreadTotal={dmUnreadTotal}
              onSelectHome={() => {
                setActiveView('dm');
                setShowVoiceStage(false);
              }}
              onSelectServer={handleSelectServer}
              onOpenCreateServer={() => {
                setMobileMenuOpen(false);
                setCreateServerOpen(true);
              }}
              onOpenDiscover={() => {
                setActiveView('discover');
                setShowVoiceStage(false);
                setMobileMenuOpen(false);
              }}
            />
            {activeView !== 'discover' && <ChannelSidebar {...sidebarProps} />}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      {showVoiceStage && voice ? (
        <VoiceStageView
          voice={voice}
          participants={voiceParticipants}
          currentUserId={state.currentUser.id}
          speakingUserId={speakingUserId}
          micMuted={micMuted}
          deafened={deafened}
          onToggleMic={handleToggleMic}
          onToggleDeafen={handleToggleDeafen}
          onToggleVideo={() => setVoice((v) => (v ? { ...v, videoOn: !v.videoOn } : null))}
          onToggleScreenShare={() =>
            setVoice((v) => (v ? { ...v, screenSharing: !v.screenSharing } : null))
          }
          onOpenSoundboard={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setSoundboardAnchor({ x: r.left - 80, y: r.top });
          }}
          onDisconnect={handleDisconnectVoice}
          onBackToChat={() => setShowVoiceStage(false)}
        />
      ) : activeView === 'discover' ? (
        <DiscoverView
          joinedServers={state.servers}
          discoverServers={state.discoverServers}
          onJoinServer={handleJoinDiscoverServer}
          onOpenServer={handleSelectServer}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
      ) : activeView === 'dm' && showFriends ? (
        <FriendsView
          users={allUsersMap}
          friendIds={state.friendIds}
          friendRequests={state.friendRequests}
          onStartDm={(uid) => openOrCreateDm(uid)}
          onStartCall={handleStartDmCall}
          onAcceptRequest={(reqId) => {
            void respondLoreverseFriendRequest(reqId, 'accepted').then(() => {
              const req = state.friendRequests.find((r) => r.id === reqId);
              if (!req) return;
              setState((prev) => ({ ...prev, friendIds: Array.from(new Set([...prev.friendIds, req.userId])), friendRequests: prev.friendRequests.filter((r) => r.id !== reqId) }));
              showToast(`${allUsersMap[req.userId]?.displayName ?? 'Хэрэглэгч'} найз боллоо`);
            }).catch((error) => showToast(error instanceof Error ? error.message : 'Хүсэлт зөвшөөрч чадсангүй.'));
          }}
          onDeclineRequest={(reqId) => {
            void respondLoreverseFriendRequest(reqId, 'rejected').then(() => setState((prev) => ({ ...prev, friendRequests: prev.friendRequests.filter((r) => r.id !== reqId) })))
              .catch((error) => showToast(error instanceof Error ? error.message : 'Хүсэлт татгалзаж чадсангүй.'));
          }}
          onSendFriendRequest={handleSendFriendRequest}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onUserClick={openUserPopout}
        />
      ) : (
        <main
          className="flex-1 flex flex-col min-w-0 h-full bg-[var(--dc-chat)] relative"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              setIsDraggingFile(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDraggingFile(false);
          }}
          onDrop={handleDrop}
        >
          {/* Drag-and-drop image overlay */}
          {isDraggingFile && (
            <div className="absolute inset-3 z-40 rounded-xl bg-[var(--dc-blurple)]/20 border-2 border-dashed border-[var(--dc-blurple)] backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 pointer-events-none">
              <ImagePlus className="w-12 h-12 text-[var(--dc-blurple)]" />
              <div className="font-display font-bold text-lg text-[var(--dc-text-primary)]">
                Зургаа энд тавьж илгээнэ үү
              </div>
              <div className="text-[13px] text-[var(--dc-text-secondary)]">
                {activeView === 'server' && activeChannel
                  ? `#${activeChannel.name} суваг руу байршуулах`
                  : `@${activeDmUser?.displayName ?? ''} руу илгээх`}
              </div>
            </div>
          )}

          {/* Top Bar */}
          <ChatHeader
            mode={activeView === 'server' ? 'channel' : 'dm'}
            channel={activeChannel}
            dmUser={activeDmUser}
            isMuted={activeChannel ? state.mutedChannelIds.includes(activeChannel.id) : false}
            showMemberList={state.settings.showMemberList}
            pinnedCount={pinnedMessages.length}
            inboxCount={inboxItems.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onToggleMute={handleToggleChannelMute}
            onTogglePins={() => {
              setPinsOpen((v) => !v);
              setInboxOpen(false);
            }}
            onToggleMembers={() => {
              if (window.innerWidth < 1024) {
                setMobileMembersOpen((v) => !v);
              } else {
                updateSettings({ showMemberList: !state.settings.showMemberList });
              }
            }}
            onToggleInbox={() => {
              setInboxOpen((v) => !v);
              setPinsOpen(false);
            }}
            onStartDmCall={
              activeDmUser ? () => handleStartDmCall(activeDmUser.id) : undefined
            }
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onUserClick={openUserPopout}
          />

          {/* Center Feed + Optional Right Member List / Search Drawer */}
          <div className="flex-1 flex min-h-0 overflow-hidden relative">
            <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
              {/* Scrollable Messages */}
              <div
                ref={feedRef}
                onScroll={handleFeedScroll}
                className="flex-1 overflow-y-auto dc-scroll pb-4 min-h-0"
              >
                {/* Welcome Header */}
                {activeView === 'server' && activeChannel ? (
                  <div className="px-4 pt-10 pb-5 mb-2 border-b border-[var(--dc-divider)]">
                    <div className="w-16 h-16 rounded-full bg-[var(--dc-active)] flex items-center justify-center mb-3 text-[var(--dc-text-primary)]">
                      {activeChannel.type === 'announcement' ? (
                        <Megaphone className="w-8 h-8" />
                      ) : (
                        <Hash className="w-9 h-9" />
                      )}
                    </div>
                    <h2 className="font-display font-extrabold text-[26px] sm:text-[30px] text-[var(--dc-text-primary)] tracking-tight leading-tight text-balance">
                      #{activeChannel.name} сувагт тавтай морил!
                    </h2>
                    <p className="text-[14.5px] text-[var(--dc-text-muted)] mt-1.5 max-w-2xl">
                      {activeChannel.topic ||
                        `Энэ бол #${activeChannel.name} сувгийн эхлэл хэсэг юм.`}
                    </p>
                  </div>
                ) : activeDmUser ? (
                  <div className="px-4 pt-10 pb-5 mb-2 border-b border-[var(--dc-divider)]">
                    <UserAvatar
                      user={activeDmUser}
                      size="xl"
                      showStatus
                      cutoutColor="var(--dc-chat)"
                      className="mb-3"
                    />
                    <h2 className="font-display font-extrabold text-[26px] text-[var(--dc-text-primary)] tracking-tight leading-tight">
                      {activeDmUser.displayName}
                    </h2>
                    <div className="text-[14px] text-[var(--dc-text-muted)] font-mono mt-0.5">
                      @{activeDmUser.username}
                    </div>
                    <p className="text-[14px] text-[var(--dc-text-secondary)] mt-2 max-w-xl">
                      Энэ бол <strong>{activeDmUser.displayName}</strong>-тай өрнүүлсэн таны шууд
                      зурвасын түүхийн эхлэл юм.
                    </p>
                  </div>
                ) : null}

                {/* Message List with Date Dividers & Smart Grouping */}
                <div>
                  {activeMessages.map((msg, idx) => {
                    const prev = activeMessages[idx - 1];
                    const showDateDivider =
                      !prev || !isSameCalendarDay(prev.timestamp, msg.timestamp);
                    const grouped =
                      Boolean(prev) &&
                      !showDateDivider &&
                      prev.authorId === msg.authorId &&
                      !prev.systemText &&
                      !msg.systemText &&
                      msg.timestamp - prev.timestamp < FIVE_MINUTES;

                    const author = allUsersMap[msg.authorId] ?? state.currentUser;
                    const replyTarget = msg.replyToId
                      ? activeMessages.find((m) => m.id === msg.replyToId)
                      : undefined;
                    const replyAuthor = replyTarget
                      ? allUsersMap[replyTarget.authorId]
                      : undefined;

                    return (
                      <React.Fragment key={msg.id}>
                        {showDateDivider && (
                          <div className="flex items-center gap-3 px-4 my-4 select-none">
                            <div className="flex-1 h-px bg-[var(--dc-divider)]" />
                            <span className="text-[11.5px] font-semibold text-[var(--dc-text-muted)] tabular-nums">
                              {formatDateDivider(msg.timestamp)}
                            </span>
                            <div className="flex-1 h-px bg-[var(--dc-divider)]" />
                          </div>
                        )}
                        <MessageItem
                          message={msg}
                          author={author}
                          replyTarget={replyTarget}
                          replyAuthor={replyAuthor}
                          currentUser={state.currentUser}
                          users={allUsersMap}
                          channels={activeServer?.channels ?? []}
                          grouped={grouped}
                          density={state.settings.density}
                          highlighted={highlightedMsgId === msg.id}
                          isEditing={editingMsgId === msg.id}
                          searchQuery={searchQuery}
                          onStartEdit={(m) => setEditingMsgId(m.id)}
                          onSaveEdit={handleSaveEdit}
                          onCancelEdit={() => setEditingMsgId(null)}
                          onDelete={handleDeleteMessage}
                          onReply={(m) => setReplyTo(m)}
                          onTogglePin={handleTogglePin}
                          onToggleReaction={handleToggleReaction}
                          onOpenReactionPicker={(msgId, e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            setEmojiPicker({
                              target: msgId,
                              anchor: { x: r.left, y: r.bottom + 280 },
                            });
                          }}
                          onVotePoll={handleVotePoll}
                          onJumpToMessage={handleJumpToMessage}
                          onUserClick={openUserPopout}
                          onChannelClick={(chId) => handleSelectChannel(chId)}
                          onOpenImage={(url, name) => setLightbox({ url, name })}
                        />
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Jump to latest button */}
              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => scrollToBottom(true)}
                  className="absolute bottom-22 right-6 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] text-white text-[12px] font-semibold shadow-lg transition-transform active:scale-95"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  Сүүлийн зурвас
                </button>
              )}

              {/* Message Composer */}
              <MessageComposer
                placeholder={
                  activeView === 'server' && activeChannel
                    ? `#${activeChannel.name} сувагт зурвас бичих...`
                    : activeDmUser
                      ? `@${activeDmUser.displayName} руу зурвас бичих...`
                      : 'Зурвас бичих...'
                }
                replyTo={
                  replyTo
                    ? {
                        message: replyTo,
                        author: allUsersMap[replyTo.authorId] ?? state.currentUser,
                      }
                    : null
                }
                members={
                  activeView === 'server'
                    ? activeServerMembers
                    : activeDmUser
                      ? [activeDmUser, state.currentUser]
                      : []
                }
                typingUsers={typingUsers}
                pendingAttachments={pendingAttachments}
                onAddAttachments={(atts) => setPendingAttachments((prev) => [...prev, ...atts])}
                onRemoveAttachment={(id) =>
                  setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
                }
                onClearReply={() => setReplyTo(null)}
                onSend={handleSendMessage}
                onEditLastMessage={() => {
                  const lastOwn = [...activeMessages]
                    .reverse()
                    .find((m) => m.authorId === state.currentUser.id && m.content);
                  if (lastOwn) setEditingMsgId(lastOwn.id);
                }}
                onOpenEmojiPicker={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setEmojiPicker({ target: 'composer', anchor: { x: r.right, y: r.top } });
                }}
                onOpenStickerPicker={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setStickerAnchor({ x: r.right, y: r.top });
                }}
                onOpenPollModal={() => setPollModalOpen(true)}
                insertEmojiRef={insertEmojiRef}
              />
            </div>

            {/* Right Pane: Search Results OR Member List */}
            {searchQuery.trim() ? (
              <SearchDrawer
                query={searchQuery}
                results={searchResults}
                users={allUsersMap}
                onJump={handleJumpToMessage}
                onClose={() => setSearchQuery('')}
              />
            ) : (
              activeView === 'server' &&
              state.settings.showMemberList && (
                <div className="hidden lg:flex h-full shrink-0">
                  <MemberList members={activeServerMembers} onUserClick={openUserPopout} />
                </div>
              )
            )}
          </div>
        </main>
      )}

      {/* Mobile Member List Slide-over */}
      {mobileMembersOpen && activeView === 'server' && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60 flex justify-end"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMembersOpen(false);
          }}
        >
          <div className="relative h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMembersOpen(false)}
              aria-label="Хаах"
              className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-[var(--dc-panel)] text-[var(--dc-text-muted)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            <MemberList
              members={activeServerMembers}
              onUserClick={(u, e) => {
                setMobileMembersOpen(false);
                openUserPopout(u, e);
              }}
            />
          </div>
        </div>
      )}

      {/* Floating Popovers */}
      {profilePopout && allUsersMap[profilePopout.userId] && (
        <UserProfilePopout
          user={allUsersMap[profilePopout.userId]}
          isCurrentUser={profilePopout.userId === state.currentUser.id}
          anchor={profilePopout.anchor}
          note={state.userNotes[profilePopout.userId] ?? ''}
          onSaveNote={(uid, note) =>
            setState((prev) => ({
              ...prev,
              userNotes: { ...prev.userNotes, [uid]: note },
            }))
          }
          onQuickDm={handleQuickDm}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => setProfilePopout(null)}
        />
      )}

      {statusAnchor && (
        <StatusPopover
          currentUser={state.currentUser}
          anchor={statusAnchor}
          onChangeStatus={handleChangeStatus}
          onChangeCustomStatus={(text) => updateProfile({ customStatus: text })}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => setStatusAnchor(null)}
        />
      )}

      {emojiPicker && (
        <EmojiPickerPopover
          anchor={emojiPicker.anchor}
          onSelect={(emoji) => {
            if (emojiPicker.target === 'composer') {
              insertEmojiRef.current?.(emoji);
            } else {
              handleToggleReaction(emojiPicker.target, emoji);
            }
          }}
          onClose={() => setEmojiPicker(null)}
        />
      )}

      {stickerAnchor && (
        <StickerPickerPopover
          anchor={stickerAnchor}
          onSelect={handleSendSticker}
          onClose={() => setStickerAnchor(null)}
        />
      )}

      {soundboardAnchor && (
        <SoundboardPopover
          anchor={soundboardAnchor}
          onPlay={handlePlaySoundboard}
          onClose={() => setSoundboardAnchor(null)}
        />
      )}

      {pinsOpen && (
        <PinnedMessagesPopover
          messages={pinnedMessages}
          users={allUsersMap}
          onJump={handleJumpToMessage}
          onUnpin={handleTogglePin}
          onClose={() => setPinsOpen(false)}
        />
      )}

      {inboxOpen && (
        <InboxPopover
          items={inboxItems}
          users={allUsersMap}
          onNavigate={(item) => {
            if (item.serverId) {
              handleSelectChannelInServer(item.serverId, item.message.channelId);
              window.setTimeout(() => handleJumpToMessage(item.message.id), 120);
            }
          }}
          onClose={() => setInboxOpen(false)}
        />
      )}

      {/* Modals */}
      {createServerOpen && (
        <CreateServerModal
          onCreate={handleCreateServer}
          onClose={() => setCreateServerOpen(false)}
        />
      )}

      {createChannelCat !== undefined && activeServer && (
        <CreateChannelModal
          server={activeServer}
          defaultCategoryId={createChannelCat ?? undefined}
          onCreate={handleCreateChannel}
          onClose={() => setCreateChannelCat(undefined)}
        />
      )}

      {inviteOpen && activeServer && (
        <InviteModal
          server={activeServer}
          friends={state.friendIds
            .map((id) => allUsersMap[id])
            .filter((u): u is UserProfile => Boolean(u))}
          onClose={() => setInviteOpen(false)}
        />
      )}

      {pollModalOpen && (
        <CreatePollModal
          onCreate={handleCreatePoll}
          onClose={() => setPollModalOpen(false)}
        />
      )}

      {quickSwitcherOpen && (
        <QuickSwitcherModal
          servers={state.servers}
          users={allUsersMap}
          onSelectChannel={handleSelectChannelInServer}
          onSelectDm={(uid) => openOrCreateDm(uid)}
          onClose={() => setQuickSwitcherOpen(false)}
        />
      )}

      {lightbox && (
        <ImageLightbox
          url={lightbox.url}
          name={lightbox.name}
          onClose={() => setLightbox(null)}
        />
      )}

      {serverSettingsOpen && activeServer && activeServer.ownerId === state.currentUser.id && (
        <ServerSettingsModal
          server={activeServer}
          onSave={async (name, description, iconFile, bannerFile) => {
            await updateLoreverseServerDetails(activeServer.id, name, description);
            await uploadLoreverseServerMedia(activeServer.id, iconFile, bannerFile);
            const connected = await connectLoreverse();
            const workspace = await loadLoreverseWorkspace(connected.userId, connected.user);
            setState(prev => ({ ...prev, ...workspace }));
            showToast('Серверийн тохиргоо хадгалагдлаа');
          }}
          onClose={() => setServerSettingsOpen(false)}
        />
      )}

      {serverAdminOpen && activeServer && (
        <ServerAdminModal
          server={activeServer}
          currentUserId={state.currentUser.id}
          onLoadMembers={loadLoreverseServerMembers}
          onSetRole={async (serverId, userId, role) => {
            await setLoreverseServerMemberRole(serverId, userId, role);
            showToast(role === 'admin' ? 'Админ эрх олголоо' : role === 'moderator' ? 'Модераторын эрх олголоо' : 'Админ / модераторын эрхийг цуцаллаа');
          }}
          onClose={() => setServerAdminOpen(false)}
        />
      )}

      {settingsOpen && (
        <UserSettingsModal
          currentUser={state.currentUser}
          settings={state.settings}
          onUpdateProfile={updateProfile}
          onUpdateSettings={updateSettings}
          onTestSound={() => playIncomingSound(true)}
          onResetDemo={() => {
            localStorage.removeItem(STORAGE_KEY);
            setState(createInitialState());
            setActiveView('server');
            setActiveServerId('srv_dev');
            setShowVoiceStage(false);
            setVoice(null);
            showToast('Жишээ өгөгдөл сэргээгдлээ');
          }}
          canManageServer={Boolean(activeServer && activeServer.ownerId === state.currentUser.id)}
          server={activeServer}
          currentUserId={state.currentUser.id}
          onLoadMembers={loadLoreverseServerMembers}
          onSetRole={async (serverId, userId, role) => {
            await setLoreverseServerMemberRole(serverId, userId, role);
            showToast(role === 'admin' ? 'Админ эрх олголоо' : role === 'moderator' ? 'Модераторын эрх олголоо' : 'Админ / модераторын эрхийг цуцаллаа');
          }}
          onOpenAdmin={() => setServerAdminOpen(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <LoreverseAiAssistant />

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-lg bg-[var(--dc-elevated)] text-[var(--dc-text-primary)] border border-[var(--dc-divider)] text-[13px] font-medium shadow-xl dc-pop-in pointer-events-none whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
