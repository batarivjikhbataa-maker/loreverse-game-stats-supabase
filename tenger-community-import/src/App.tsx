import { AlertCircle, Plus, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { ChannelMediaModal } from './components/ChannelMediaModal';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatArea } from './components/ChatArea';
import { MemberList } from './components/MemberList';
import { MigrationNotice } from './components/MigrationNotice';
import {
  CreateChannelModal,
  CreateServerModal,
  InviteModal,
  ProfileModal,
  ServerSettingsModal,
} from './components/Modals';
import { PermissionsModal } from './components/PermissionsModal';
import { ServerRail } from './components/ServerRail';
import { useDiscordSocket } from './hooks/useDiscordSocket';
import { useVoiceMic } from './hooks/useVoiceMic';
import type { Channel, ChannelType, MessageAttachment } from './types';

export default function App() {
  const {
    authReady,
    session,
    sessionToken,
    localUser,
    migrationApplied,
    migrationError,
    servers,
    messages,
    auditLogs,
    onlineUsers,
    voiceParticipants,
    typingUsers,
    activeServerId,
    activeChannelId,
    initialized,
    serverError,
    clearError,
    sendEvent,
    refreshConnection,
    signOut,
    updateLocalProfile,
    selectServer,
    selectChannel,
    setActiveServerId,
    setActiveChannelId,
  } = useDiscordSocket();

  const [showMembers, setShowMembers] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [createChannelConfig, setCreateChannelConfig] = useState<{
    open: boolean;
    category: string;
    type: ChannelType;
  }>({ open: false, category: 'Харилцаа', type: 'text' });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [channelMediaConfig, setChannelMediaConfig] = useState<{
    open: boolean;
    tab: 'media' | 'emojis';
  }>({ open: false, tab: 'media' });
  const [pendingEmojiInsert, setPendingEmojiInsert] = useState<{
    seq: number;
    name: string;
  } | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sessionExpiring, setSessionExpiring] = useState(false);
  const pendingServerMediaRef = useRef<{ existingIds: Set<string>; iconFile: File | null; bannerFile: File | null } | null>(null);
  const inactivityTimersRef = useRef<{
    warning?: ReturnType<typeof setTimeout>;
    logout?: ReturnType<typeof setTimeout>;
  }>({});

  const resetInactivityTimer = useCallback(() => {
    const timers = inactivityTimersRef.current;
    if (timers.warning) clearTimeout(timers.warning);
    if (timers.logout) clearTimeout(timers.logout);
    setSessionExpiring(false);
    timers.warning = setTimeout(() => {
      setSessionExpiring(true);
      timers.logout = setTimeout(() => {
        void signOut();
      }, 60 * 1000);
    }, 29 * 60 * 1000);
  }, [signOut]);

  useEffect(() => {
    if (!session || session.user.is_anonymous) return;
    const activityEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'wheel',
      'scroll',
    ];
    const handleActivity = () => resetInactivityTimer();
    resetInactivityTimer();
    activityEvents.forEach((eventName) =>
      window.addEventListener(eventName, handleActivity, { passive: true })
    );
    return () => {
      activityEvents.forEach((eventName) =>
        window.removeEventListener(eventName, handleActivity)
      );
      const timers = inactivityTimersRef.current;
      if (timers.warning) clearTimeout(timers.warning);
      if (timers.logout) clearTimeout(timers.logout);
    };
  }, [session?.user?.id, resetInactivityTimer]);

  const [connectedVoiceChannelId, setConnectedVoiceChannelId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);

  const [unreadChannels, setUnreadChannels] = useState<Record<string, number>>({});
  const lastSeenMsgCountRef = useRef<number>(0);

  const createServer = (data: { name: string; description: string; template: 'gaming' | 'tech' | 'friends' | 'blank'; accentColor: string; iconFile?: File | null; bannerFile?: File | null }) => {
    const { iconFile = null, bannerFile = null, ...serverData } = data;
    pendingServerMediaRef.current = { existingIds: new Set(servers.map((server) => server.id)), iconFile, bannerFile };
    sendEvent({ type: 'server:create', payload: serverData });
  };

  useEffect(() => {
    const pending = pendingServerMediaRef.current;
    if (!pending) return;
    const createdServer = servers.find((server) => !pending.existingIds.has(server.id));
    if (!createdServer) return;
    pendingServerMediaRef.current = null;
    if (!sessionToken || (!pending.iconFile && !pending.bannerFile)) return;
    const upload = async (file: File, kind: 'icon' | 'banner') => {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const comma = result.indexOf(',');
          if (comma < 0) reject(new Error('Зургийн файл уншиж чадсангүй.'));
          else resolve(result.slice(comma + 1));
        };
        reader.onerror = () => reject(new Error('Зургийн файл уншихад алдаа гарлаа.'));
        reader.readAsDataURL(file);
      });
      const response = await fetch(`/api/servers/${createdServer.id}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify({ kind, fileName: file.name, mimeType: file.type, dataBase64 }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Серверийн зураг хадгалж чадсангүй.');
    };
    void (async () => {
      try {
        if (pending.iconFile) await upload(pending.iconFile, 'icon');
        if (pending.bannerFile) await upload(pending.bannerFile, 'banner');
        refreshConnection();
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Серверийн зураг хадгалахад алдаа гарлаа.');
      }
    })();
  }, [servers, sessionToken, refreshConnection]);

  const activeServer = useMemo(
    () => servers.find((s) => s.id === activeServerId) || servers[0],
    [servers, activeServerId]
  );

  const currentMember = useMemo(
    () => activeServer?.members.find((m) => m.id === localUser.userId),
    [activeServer, localUser.userId]
  );

  const currentTier = currentMember?.tier || 'member';

  const activeChannel = useMemo(
    () =>
      activeServer?.channels.find((c) => c.id === activeChannelId) ||
      activeServer?.channels[0],
    [activeServer, activeChannelId]
  );

  const handleSpeakingChange = useCallback(
    (speaking: boolean) => {
      if (!connectedVoiceChannelId) return;
      sendEvent({
        type: 'voice:state',
        payload: { muted, deafened, speaking },
      });
    },
    [connectedVoiceChannelId, muted, deafened, sendEvent]
  );

  const { micActive, micError, audioLevel, startMic, stopMic } = useVoiceMic({
    muted,
    deafened,
    onSpeakingChange: handleSpeakingChange,
  });

  useEffect(() => {
    if (!initialized) return;
    if (lastSeenMsgCountRef.current === 0) {
      lastSeenMsgCountRef.current = messages.length;
      return;
    }
    if (messages.length > lastSeenMsgCountRef.current) {
      const newOnes = messages.slice(lastSeenMsgCountRef.current);
      setUnreadChannels((prev) => {
        const next = { ...prev };
        for (const msg of newOnes) {
          if (msg.channelId !== activeChannelId && msg.authorId !== localUser.userId) {
            next[msg.channelId] = (next[msg.channelId] || 0) + 1;
          }
        }
        return next;
      });
    }
    lastSeenMsgCountRef.current = messages.length;
  }, [messages, initialized, activeChannelId, localUser.userId]);

  useEffect(() => {
    if (!activeChannelId) return;
    setUnreadChannels((prev) => {
      if (!prev[activeChannelId]) return prev;
      const next = { ...prev };
      delete next[activeChannelId];
      return next;
    });
  }, [activeChannelId]);

  const handleSelectChannel = (ch: Channel) => {
    selectChannel(ch.id);
    setMobileMenuOpen(false);
  };

  const handleJoinVoice = (ch: Channel) => {
    if (!activeServer) return;
    setConnectedVoiceChannelId(ch.id);
    sendEvent({
      type: 'voice:join',
      payload: {
        serverId: activeServer.id,
        channelId: ch.id,
        muted,
        deafened,
      },
    });
  };

  const handleLeaveVoice = () => {
    stopMic();
    setConnectedVoiceChannelId(null);
    sendEvent({ type: 'voice:leave', payload: {} });
  };

  const handleToggleMicCapture = () => {
    if (micActive) {
      stopMic();
    } else {
      startMic();
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (connectedVoiceChannelId) {
      sendEvent({
        type: 'voice:state',
        payload: { muted: nextMuted, deafened, speaking: false },
      });
    }
  };

  const handleToggleDeafen = () => {
    const nextDeafened = !deafened;
    const nextMuted = nextDeafened ? true : muted;
    setDeafened(nextDeafened);
    if (nextDeafened) setMuted(true);
    if (connectedVoiceChannelId) {
      sendEvent({
        type: 'voice:state',
        payload: { muted: nextMuted, deafened: nextDeafened, speaking: false },
      });
    }
  };

  const handleSendMessage = (
    content: string,
    replyToId?: string,
    attachment?: MessageAttachment
  ) => {
    if (!activeServer || !activeChannel) return;
    sendEvent({
      type: 'message:send',
      payload: {
        id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        serverId: activeServer.id,
        channelId: activeChannel.id,
        content,
        replyToId,
        attachment,
      },
    });
  };

  const prevServerIdsRef = useRef<string[]>([]);
  useEffect(() => {
    const prevIds = prevServerIdsRef.current;
    if (servers.length > prevIds.length) {
      const newlyCreated = servers.find((s) => !prevIds.includes(s.id));
      if (newlyCreated && newlyCreated.ownerId === localUser.userId) {
        setActiveServerId(newlyCreated.id);
        const firstCh =
          newlyCreated.channels.find((c) => c.type === 'text') ||
          newlyCreated.channels[0];
        if (firstCh) setActiveChannelId(firstCh.id);
      }
    }
    prevServerIdsRef.current = servers.map((s) => s.id);
  }, [servers, localUser.userId, setActiveServerId, setActiveChannelId]);

  if (!authReady) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#111214] text-sm text-[#949BA4]">
        Supabase нэвтрэлт шалгаж байна...
      </div>
    );
  }

  if (!session || session.user.is_anonymous) {
    return <AuthGate />;
  }

  if (!initialized) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#111214] text-sm text-[#949BA4]">
        LOREVERSE Community-тай холбогдож байна...
      </div>
    );
  }

  if (!migrationApplied) {
    return (
      <MigrationNotice
        errorMessage={migrationError}
        onRetry={refreshConnection}
        onSignOut={signOut}
      />
    );
  }

  if (servers.length === 0) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#111214] p-4">
        <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#1B1D21] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#5865F2] text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-lg font-bold text-white">
            LOREVERSE Community сервер үүсгэх
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#949BA4]">
            Та Supabase-д амжилттай нэвтэрлээ. Одоогоор таны гишүүнчлэлтэй сервер алга байна.
            Шинэ сервер үүсгэснээр та шууд Owner эрхтэй болно.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                sendEvent({
                  type: 'server:create',
                  payload: {
                    name: 'LOREVERSE Community',
                    description: 'LOREVERSE хамт олны албан ёсны Discord загварын сервер.',
                    template: 'gaming',
                    accentColor: '#5865F2',
                  },
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5865F2] py-2.5 text-sm font-semibold text-white hover:bg-[#4752C4]"
            >
              <Plus className="h-4 w-4" />
              <span>LOREVERSE Community үүсгэх</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateServerOpen(true)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] py-2 text-xs font-medium text-[#DBDEE1] hover:bg-white/[0.06]"
            >
              Өөр загвараар үүсгэх
            </button>
            <button
              type="button"
              onClick={signOut}
              className="mt-1 text-xs text-[#949BA4] hover:text-white"
            >
              Өөр бүртгэлээр нэвтрэх
            </button>
          </div>
        </div>

        {createServerOpen && (
          <CreateServerModal
            open={createServerOpen}
            onClose={() => setCreateServerOpen(false)}
            onCreate={createServer}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[#111214] text-[#F2F3F5]">
      {/* Server Error Toast */}
      {serverError && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border border-[#DA373C]/50 bg-[#1B1D21] px-4 py-3 text-xs text-white shadow-2xl"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#DA373C]" />
          <span className="flex-1">{serverError}</span>
          <button
            type="button"
            onClick={clearError}
            aria-label="Алдаа хаах"
            className="text-[#949BA4] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Desktop Left Navigation */}
      <div className="hidden h-full shrink-0 lg:flex">
        <ServerRail
          servers={servers}
          activeServerId={activeServer?.id || ''}
          onSelectServer={selectServer}
          onOpenCreateServer={() => setCreateServerOpen(true)}
          onOpenInvite={() => setInviteOpen(true)}
        />
        <ChannelSidebar
          server={activeServer}
          currentTier={currentTier}
          activeChannelId={activeChannel?.id || ''}
          unreadChannels={unreadChannels}
          voiceParticipants={voiceParticipants}
          localUser={localUser}
          connectedVoiceChannelId={connectedVoiceChannelId}
          muted={muted}
          deafened={deafened}
          micActive={micActive}
          onSelectChannel={handleSelectChannel}
          onJoinVoice={handleJoinVoice}
          onLeaveVoice={handleLeaveVoice}
          onToggleMicCapture={handleToggleMicCapture}
          onToggleMute={handleToggleMute}
          onToggleDeafen={handleToggleDeafen}
          onOpenCreateChannel={(category = 'Харилцаа', type = 'text') =>
            setCreateChannelConfig({ open: true, category, type })
          }
          onOpenServerSettings={() => setServerSettingsOpen(true)}
          onOpenPermissions={() => setPermissionsOpen(true)}
          onOpenInvite={() => setInviteOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
        />
      </div>

      {/* Mobile Left Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="flex h-full shrink-0 shadow-2xl">
            <ServerRail
              servers={servers}
              activeServerId={activeServer?.id || ''}
              onSelectServer={selectServer}
              onOpenCreateServer={() => {
                setMobileMenuOpen(false);
                setCreateServerOpen(true);
              }}
              onOpenInvite={() => {
                setMobileMenuOpen(false);
                setInviteOpen(true);
              }}
            />
            <ChannelSidebar
              server={activeServer}
              currentTier={currentTier}
              activeChannelId={activeChannel?.id || ''}
              unreadChannels={unreadChannels}
              voiceParticipants={voiceParticipants}
              localUser={localUser}
              connectedVoiceChannelId={connectedVoiceChannelId}
              muted={muted}
              deafened={deafened}
              micActive={micActive}
              onSelectChannel={handleSelectChannel}
              onJoinVoice={handleJoinVoice}
              onLeaveVoice={handleLeaveVoice}
              onToggleMicCapture={handleToggleMicCapture}
              onToggleMute={handleToggleMute}
              onToggleDeafen={handleToggleDeafen}
              onOpenCreateChannel={(category = 'Харилцаа', type = 'text') => {
                setMobileMenuOpen(false);
                setCreateChannelConfig({ open: true, category, type });
              }}
              onOpenServerSettings={() => {
                setMobileMenuOpen(false);
                setServerSettingsOpen(true);
              }}
              onOpenPermissions={() => {
                setMobileMenuOpen(false);
                setPermissionsOpen(true);
              }}
              onOpenInvite={() => {
                setMobileMenuOpen(false);
                setInviteOpen(true);
              }}
              onOpenProfile={() => {
                setMobileMenuOpen(false);
                setProfileOpen(true);
              }}
            />
          </div>
          <button
            type="button"
            aria-label="Цэс хаах"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Main Chat & Voice Viewport */}
      <ChatArea
        server={activeServer}
        channel={activeChannel}
        currentMember={currentMember}
        messages={messages}
        typingUsers={typingUsers}
        voiceParticipants={voiceParticipants}
        currentUserId={localUser.userId}
        connectedVoiceChannelId={connectedVoiceChannelId}
        muted={muted}
        deafened={deafened}
        micActive={micActive}
        micError={micError}
        audioLevel={audioLevel}
        showMembers={showMembers}
        onToggleMembers={() => setShowMembers((prev) => !prev)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onOpenPermissions={() => setPermissionsOpen(true)}
        onOpenChannelMedia={(tab = 'media') =>
          setChannelMediaConfig({ open: true, tab })
        }
        pendingEmojiInsert={pendingEmojiInsert}
        onSendMessage={handleSendMessage}
        onReactMessage={(messageId, emoji) => {
          if (!activeServer || !activeChannel) return;
          sendEvent({
            type: 'message:react',
            payload: {
              serverId: activeServer.id,
              channelId: activeChannel.id,
              messageId,
              emoji,
            },
          });
        }}
        onPinMessage={(messageId) => {
          if (!activeServer || !activeChannel) return;
          sendEvent({
            type: 'message:pin',
            payload: {
              serverId: activeServer.id,
              channelId: activeChannel.id,
              messageId,
            },
          });
        }}
        onDeleteMessage={(messageId) => {
          if (!activeServer || !activeChannel) return;
          sendEvent({
            type: 'message:delete',
            payload: {
              serverId: activeServer.id,
              channelId: activeChannel.id,
              messageId,
            },
          });
        }}
        onTypingChange={(isTyping) => {
          if (!activeServer || !activeChannel) return;
          sendEvent({
            type: 'typing:set',
            payload: {
              serverId: activeServer.id,
              channelId: activeChannel.id,
              isTyping,
            },
          });
        }}
        onJoinVoice={handleJoinVoice}
        onLeaveVoice={handleLeaveVoice}
        onToggleMicCapture={handleToggleMicCapture}
        onToggleMute={handleToggleMute}
        onToggleDeafen={handleToggleDeafen}
      />

      {/* Right Member List (Desktop) */}
      {showMembers && (
        <div className="hidden h-full shrink-0 md:flex">
          <MemberList
            server={activeServer}
            onlineUsers={onlineUsers}
            currentMember={currentMember}
            onAssignRole={(memberId, roleTier) => {
              if (!activeServer) return;
              sendEvent({
                type: 'role:assign',
                payload: { serverId: activeServer.id, memberId, roleTier },
              });
            }}
            onRestrictMember={(memberId, durationMinutes, reason) => {
              if (!activeServer) return;
              sendEvent({
                type: 'member:restrict',
                payload: { serverId: activeServer.id, memberId, durationMinutes, reason },
              });
            }}
            onUnrestrictMember={(memberId) => {
              if (!activeServer) return;
              sendEvent({
                type: 'member:unrestrict',
                payload: { serverId: activeServer.id, memberId },
              });
            }}
            onOpenPermissions={() => setPermissionsOpen(true)}
          />
        </div>
      )}

      {/* Right Member List (Mobile Drawer) */}
      {showMembers && (
        <div className="fixed inset-0 z-40 flex justify-end md:hidden">
          <button
            type="button"
            aria-label="Гишүүдийн жагсаалт хаах"
            onClick={() => setShowMembers(false)}
            className="flex-1 bg-black/60"
          />
          <div className="flex h-full shrink-0 shadow-2xl">
            <MemberList
              server={activeServer}
              onlineUsers={onlineUsers}
              currentMember={currentMember}
              onAssignRole={(memberId, roleTier) => {
                if (!activeServer) return;
                sendEvent({
                  type: 'role:assign',
                  payload: { serverId: activeServer.id, memberId, roleTier },
                });
              }}
              onRestrictMember={(memberId, durationMinutes, reason) => {
                if (!activeServer) return;
                sendEvent({
                  type: 'member:restrict',
                  payload: { serverId: activeServer.id, memberId, durationMinutes, reason },
                });
              }}
              onUnrestrictMember={(memberId) => {
                if (!activeServer) return;
                sendEvent({
                  type: 'member:unrestrict',
                  payload: { serverId: activeServer.id, memberId },
                });
              }}
              onOpenPermissions={() => {
                setShowMembers(false);
                setPermissionsOpen(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Modals */}
      {createServerOpen && (
        <CreateServerModal
          open={createServerOpen}
          onClose={() => setCreateServerOpen(false)}
          onCreate={(data) => sendEvent({ type: 'server:create', payload: data })}
        />
      )}

      {createChannelConfig.open && (
        <CreateChannelModal
          open={createChannelConfig.open}
          defaultCategory={createChannelConfig.category}
          defaultType={createChannelConfig.type}
          onClose={() => setCreateChannelConfig((prev) => ({ ...prev, open: false }))}
          onCreate={(data) => {
            if (!activeServer) return;
            sendEvent({
              type: 'channel:create',
              payload: { serverId: activeServer.id, ...data },
            });
          }}
        />
      )}

      {inviteOpen && (
        <InviteModal
          open={inviteOpen}
          server={activeServer}
          currentTier={currentTier}
          sessionToken={sessionToken}
          onClose={() => setInviteOpen(false)}
        />
      )}

      {serverSettingsOpen && (
        <ServerSettingsModal
          open={serverSettingsOpen}
          server={activeServer}
          onClose={() => setServerSettingsOpen(false)}
          onUpdateServer={async (name, description, iconFile, bannerFile) => {
            if (!activeServer || !sessionToken) throw new Error('Нэвтрэлт баталгаажаагүй байна.');
            const uploadServerImage = async (file: File, kind: 'icon' | 'banner') => {
              const dataBase64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => {
                  const result = String(reader.result || '');
                  const comma = result.indexOf(',');
                  if (comma < 0) reject(new Error('Зургийн файл уншиж чадсангүй.'));
                  else resolve(result.slice(comma + 1));
                };
                reader.onerror = () => reject(new Error('Зургийн файл уншихад алдаа гарлаа.'));
                reader.readAsDataURL(file);
              });
              const response = await fetch(`/api/servers/${activeServer.id}/media`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
                body: JSON.stringify({ kind, fileName: file.name, mimeType: file.type, dataBase64 }),
              });
              const payload = await response.json().catch(() => ({}));
              if (!response.ok) throw new Error(payload.error || 'Зураг хадгалж чадсангүй.');
            };
            if (iconFile) await uploadServerImage(iconFile, 'icon');
            if (bannerFile) await uploadServerImage(bannerFile, 'banner');
            sendEvent({ type: 'server:update', payload: { serverId: activeServer.id, name, description } });
          }}
          onDeleteChannel={(channelId) => {
            if (!activeServer) return;
            sendEvent({
              type: 'channel:delete',
              payload: { serverId: activeServer.id, channelId },
            });
          }}
          onOpenPermissions={() => setPermissionsOpen(true)}
        />
      )}

      {permissionsOpen && activeServer && currentMember && (
        <PermissionsModal
          open={permissionsOpen}
          server={activeServer}
          currentMember={currentMember}
          auditLogs={auditLogs}
          totalServersCount={servers.length}
          onClose={() => setPermissionsOpen(false)}
          onAssignRole={(memberId, roleTier) =>
            sendEvent({
              type: 'role:assign',
              payload: { serverId: activeServer.id, memberId, roleTier },
            })
          }
          onRestrictMember={(memberId, durationMinutes, reason) =>
            sendEvent({
              type: 'member:restrict',
              payload: { serverId: activeServer.id, memberId, durationMinutes, reason },
            })
          }
          onUnrestrictMember={(memberId) =>
            sendEvent({
              type: 'member:unrestrict',
              payload: { serverId: activeServer.id, memberId },
            })
          }
          onUpdateChannelPermissions={(channelId, permissions) =>
            sendEvent({
              type: 'channel:update_permissions',
              payload: { serverId: activeServer.id, channelId, permissions },
            })
          }
          onTransferOwnership={(targetMemberId) =>
            sendEvent({
              type: 'server:transfer_ownership',
              payload: { serverId: activeServer.id, targetMemberId },
            })
          }
          onDeleteServer={(confirmName) =>
            sendEvent({
              type: 'server:delete',
              payload: { serverId: activeServer.id, confirmName },
            })
          }
        />
      )}

      {channelMediaConfig.open && activeServer && activeChannel && currentMember && (
        <ChannelMediaModal
          open={channelMediaConfig.open}
          server={activeServer}
          channel={activeChannel}
          currentMember={currentMember}
          sessionToken={sessionToken}
          initialTab={channelMediaConfig.tab}
          onClose={() => setChannelMediaConfig((prev) => ({ ...prev, open: false }))}
          onInsertEmojiToken={(name) =>
            setPendingEmojiInsert((prev) => ({
              seq: (prev?.seq || 0) + 1,
              name,
            }))
          }
        />
      )}

      {profileOpen && (
        <ProfileModal
          open={profileOpen}
          localUser={localUser}
          onClose={() => setProfileOpen(false)}
          onSave={updateLocalProfile}
          onSignOut={signOut}
        />
      )}

      {sessionExpiring && session && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="session-expiring-title"
            className="w-full max-w-sm rounded-xl border border-white/[0.08] bg-[#1E1F22] p-5 shadow-2xl"
          >
            <h2 id="session-expiring-title" className="text-base font-bold text-white">
              Идэвхгүй хугацаа дуусах гэж байна
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#B5BAC1]">
              Та 30 минут идэвхгүй байсан тул 1 минутын дараа бүртгэлээс автоматаар гарна.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void signOut()}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-[#DA373C] hover:bg-[#DA373C]/15"
              >
                Одоо гарах
              </button>
              <button
                type="button"
                onClick={resetInactivityTimer}
                className="rounded-lg bg-[#5865F2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4752C4]"
              >
                Үргэлжлүүлэх
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
