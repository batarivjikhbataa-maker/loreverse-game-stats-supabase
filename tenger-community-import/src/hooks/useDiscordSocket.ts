import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type {
  AuditLogEntry,
  ChatMessage,
  ClientEvent,
  DiscordServer,
  OnlinePresence,
  PresenceStatus,
  ServerEvent,
  TypingState,
  VoiceParticipant,
} from '../types';

export interface LocalUser {
  userId: string;
  name: string;
  avatar?: string;
  status: PresenceStatus;
  email?: string;
}

const STORAGE_KEYS = {
  name: 'loreverse_user_name',
  avatar: 'loreverse_user_avatar',
  status: 'loreverse_user_status',
};

function deriveLocalUser(session: Session | null): LocalUser {
  const savedName = localStorage.getItem(STORAGE_KEYS.name);
  const savedAvatar = localStorage.getItem(STORAGE_KEYS.avatar);
  const savedStatus = (localStorage.getItem(STORAGE_KEYS.status) as PresenceStatus) || 'online';

  if (!session?.user) {
    return {
      userId: '',
      name: savedName || 'Гишүүн',
      avatar: savedAvatar || undefined,
      status: savedStatus,
    };
  }

  const meta = (session.user.user_metadata || {}) as Record<string, unknown>;
  const metaName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    (session.user.email ? session.user.email.split('@')[0] : '') ||
    'LOREVERSE Гишүүн';

  const metaAvatar = typeof meta.avatar_url === 'string' ? meta.avatar_url : undefined;

  return {
    userId: session.user.id,
    name: savedName || metaName,
    avatar: savedAvatar || metaAvatar || '/src/assets/images/avatar_user_one_1796405321851.jpg',
    status: savedStatus,
    email: session.user.email,
  };
}

export function useDiscordSocket() {
  const [authReady, setAuthReady] = useState(false);
  const [siteAuthVerified, setSiteAuthVerified] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [localUser, setLocalUser] = useState<LocalUser>(() => deriveLocalUser(null));

  const [migrationApplied, setMigrationApplied] = useState<boolean>(true);
  const [migrationError, setMigrationError] = useState<string | undefined>(undefined);

  const [servers, setServers] = useState<DiscordServer[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlinePresence[]>([]);
  const [voiceParticipants, setVoiceParticipants] = useState<VoiceParticipant[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingState[]>([]);
  const [activeServerId, setActiveServerId] = useState<string>('');
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [connected, setConnected] = useState<boolean>(false);
  const [initialized, setInitialized] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const errorTimerRef = useRef<number | null>(null);
  const activeServerRef = useRef<string>('');
  const activeChannelRef = useRef<string>('');
  const localUserRef = useRef<LocalUser>(localUser);
  const sessionRef = useRef<Session | null>(session);

  activeServerRef.current = activeServerId;
  activeChannelRef.current = activeChannelId;
  localUserRef.current = localUser;
  sessionRef.current = session;

  // Community access is granted only after the main LOREVERSE API verifies the same bearer token.
  useEffect(() => {
    let active = true;
    let validationRun = 0;

    const applySession = async (nextSession: Session | null) => {
      const run = ++validationRun;
      setSiteAuthVerified(false);
      setSession(null);
      if (!nextSession || nextSession.user.is_anonymous) {
        if (active && run === validationRun) {
          setLocalUser(deriveLocalUser(null));
          setServers([]);
          setMessages([]);
          setAuditLogs([]);
          setInitialized(false);
          setAuthReady(true);
        }
        return;
      }

      try {
        const response = await fetch('/api/me', {
          method: 'GET',
          headers: { Authorization: `Bearer ${nextSession.access_token}` },
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            await supabase.auth.signOut();
          }
          throw new Error(`Main site auth verification failed: ${response.status}`);
        }
        const payload = await response.json() as { user?: { id?: string } };
        if (!payload.user?.id || payload.user.id !== nextSession.user.id) {
          await supabase.auth.signOut();
          throw new Error('Main site user mismatch');
        }
        if (!active || run !== validationRun) return;
        setSession(nextSession);
        setLocalUser(deriveLocalUser(nextSession));
        setSiteAuthVerified(true);
        setAuthReady(true);
      } catch {
        if (!active || run !== validationRun) return;
        setSession(null);
        setSiteAuthVerified(false);
        setLocalUser(deriveLocalUser(null));
        setServers([]);
        setMessages([]);
        setAuditLogs([]);
        setInitialized(false);
        setAuthReady(true);
      }
    };

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setAuthReady(true);
        return;
      }
      void applySession(data.session ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      // Defer network validation outside the Supabase auth callback to avoid holding its lock.
      Promise.resolve().then(() => applySession(nextSession));
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !session?.user?.is_anonymous) return;
    void supabase.auth.signOut();
  }, [authReady, session?.user?.is_anonymous]);

  const clearError = useCallback(() => {
    setServerError(null);
  }, []);

  useEffect(() => {
    if (!session?.user?.id) return;
    let active = true;
    const loadSiteProfileAvatar = async () => {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('display_name, avatar_url')
        .eq('user_id', session.user.id)
        .maybeSingle();
      if (!active || error || !data) return;
      const siteAvatar = typeof data.avatar_url === 'string' ? data.avatar_url : '';
      if (siteAvatar) localStorage.setItem(STORAGE_KEYS.avatar, siteAvatar);
      else localStorage.removeItem(STORAGE_KEYS.avatar);
      setLocalUser((prev) => ({
        ...prev,
        name: typeof data.display_name === 'string' && data.display_name.trim() ? data.display_name : prev.name,
        avatar: siteAvatar || undefined,
      }));
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'user:presence',
          payload: {
            name: typeof data.display_name === 'string' && data.display_name.trim() ? data.display_name : localUserRef.current.name,
            avatar: siteAvatar || undefined,
            status: localUserRef.current.status,
          },
        }));
      }
    };
    void loadSiteProfileAvatar();
    return () => { active = false; };
  }, [session?.user?.id]);

  const sendEvent = useCallback((event: ClientEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }, []);

  const registerOnSocket = useCallback((ws: WebSocket, currentSession: Session) => {
    const u = localUserRef.current;
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('server') || undefined;

    ws.send(
      JSON.stringify({
        type: 'user:register',
        payload: {
          accessToken: currentSession.access_token,
          name: u.name,
          avatar: u.avatar,
          status: u.status,
          activeServerId: activeServerRef.current,
          activeChannelId: activeChannelRef.current,
          inviteCode,
        },
      } satisfies ClientEvent)
    );
  }, []);

  useEffect(() => {
    if (!authReady || !siteAuthVerified || !session || session.user.is_anonymous) {
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
      return;
    }

    let unmounted = false;

    function connect() {
      if (unmounted || !sessionRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted || !sessionRef.current) return;
        setConnected(true);
        registerOnSocket(ws, sessionRef.current);
      };

      ws.onmessage = (msgEvent) => {
        let parsed: ServerEvent;
        try {
          parsed = JSON.parse(msgEvent.data as string) as ServerEvent;
        } catch {
          return;
        }

        switch (parsed.type) {
          case 'init': {
            const {
              migrationApplied: migOk,
              migrationError: migErr,
              servers: initialServers,
              messages: initialMessages,
              auditLogs: initialAuditLogs,
              onlineUsers: initialOnline,
              voiceParticipants: initialVoice,
            } = parsed.payload;

            setMigrationApplied(migOk);
            setMigrationError(migErr);
            setServers(initialServers);
            setMessages(initialMessages);
            setAuditLogs(initialAuditLogs || []);
            setOnlineUsers(initialOnline);
            setVoiceParticipants(initialVoice);

            const params = new URLSearchParams(window.location.search);
            const requestedCode = params.get('server');
            const matchedServer = requestedCode
              ? initialServers.find(
                  (s) => s.id === requestedCode || s.inviteCode === requestedCode
                )
              : undefined;

            const currentSrv =
              matchedServer ||
              initialServers.find((s) => s.id === activeServerRef.current) ||
              initialServers[0];

            if (currentSrv) {
              setActiveServerId(currentSrv.id);
              const existingCh = currentSrv.channels.find(
                (c) => c.id === activeChannelRef.current
              );
              const firstText =
                existingCh ||
                currentSrv.channels.find((c) => c.type === 'text') ||
                currentSrv.channels[0];
              if (firstText) {
                setActiveChannelId(firstText.id);
              }
            }
            setInitialized(true);
            break;
          }

          case 'presence:update':
            setOnlineUsers(parsed.payload);
            break;

          case 'voice:update':
            setVoiceParticipants(parsed.payload);
            break;

          case 'typing:update':
            setTypingUsers(parsed.payload);
            break;

          case 'message:created':
            setMessages((prev) => {
              if (prev.some((m) => m.id === parsed.payload.id)) return prev;
              return [...prev, parsed.payload];
            });
            break;

          case 'message:updated':
            setMessages((prev) =>
              prev.map((m) => (m.id === parsed.payload.id ? parsed.payload : m))
            );
            break;

          case 'message:deleted':
            setMessages((prev) => prev.filter((m) => m.id !== parsed.payload.messageId));
            break;

          case 'server:created':
            setServers((prev) => {
              if (prev.some((s) => s.id === parsed.payload.id)) return prev;
              return [...prev, parsed.payload];
            });
            break;

          case 'server:updated': {
            const updatedSrv = parsed.payload;
            setServers((prev) =>
              prev.map((s) => (s.id === updatedSrv.id ? updatedSrv : s))
            );
            if (
              updatedSrv.id === activeServerRef.current &&
              !updatedSrv.channels.some((c) => c.id === activeChannelRef.current)
            ) {
              const fallback =
                updatedSrv.channels.find((c) => c.type === 'text') ||
                updatedSrv.channels[0];
              if (fallback) setActiveChannelId(fallback.id);
            }
            break;
          }

          case 'server:deleted': {
            const deletedId = parsed.payload.serverId;
            setServers((prev) => {
              const remaining = prev.filter((s) => s.id !== deletedId);
              if (activeServerRef.current === deletedId) {
                if (remaining[0]) {
                  setActiveServerId(remaining[0].id);
                  const firstCh =
                    remaining[0].channels.find((c) => c.type === 'text') ||
                    remaining[0].channels[0];
                  setActiveChannelId(firstCh ? firstCh.id : '');
                } else {
                  setActiveServerId('');
                  setActiveChannelId('');
                }
              }
              return remaining;
            });
            setMessages((prev) => prev.filter((m) => m.serverId !== deletedId));
            setAuditLogs((prev) => prev.filter((l) => l.serverId !== deletedId));
            break;
          }

          case 'audit:created':
            setAuditLogs((prev) => {
              if (prev.some((a) => a.id === parsed.payload.id)) return prev;
              return [parsed.payload, ...prev];
            });
            break;

          case 'error':
            setServerError(parsed.payload.message);
            if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
            errorTimerRef.current = window.setTimeout(() => {
              setServerError(null);
            }, 4500);
            break;
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 1800);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
      wsRef.current?.close();
    };
  }, [authReady, siteAuthVerified, session?.access_token, registerOnSocket]);

  const refreshConnection = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && sessionRef.current) {
      registerOnSocket(wsRef.current, sessionRef.current);
    }
  }, [registerOnSocket]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const updateLocalProfile = useCallback(
    (updates: Partial<Pick<LocalUser, 'name' | 'avatar' | 'status'>>) => {
      setLocalUser((prev) => {
        const next: LocalUser = {
          ...prev,
          ...updates,
        };
        localStorage.setItem(STORAGE_KEYS.name, next.name);
        if (next.avatar) {
          localStorage.setItem(STORAGE_KEYS.avatar, next.avatar);
        } else {
          localStorage.removeItem(STORAGE_KEYS.avatar);
        }
        localStorage.setItem(STORAGE_KEYS.status, next.status);

        sendEvent({
          type: 'user:presence',
          payload: {
            name: next.name,
            avatar: next.avatar,
            status: next.status,
          },
        });
        return next;
      });
    },
    [sendEvent]
  );

  const selectServer = useCallback(
    (serverId: string) => {
      const target = servers.find((s) => s.id === serverId);
      if (!target) return;
      setActiveServerId(serverId);
      const firstText = target.channels.find((c) => c.type === 'text') || target.channels[0];
      const nextChId = firstText ? firstText.id : '';
      setActiveChannelId(nextChId);
      sendEvent({
        type: 'user:presence',
        payload: { activeServerId: serverId, activeChannelId: nextChId },
      });
    },
    [servers, sendEvent]
  );

  const selectChannel = useCallback(
    (channelId: string) => {
      setActiveChannelId(channelId);
      sendEvent({
        type: 'user:presence',
        payload: { activeChannelId: channelId },
      });
    },
    [sendEvent]
  );

  return {
    authReady,
    session,
    sessionToken: session?.access_token || '',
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
    connected,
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
  };
}
