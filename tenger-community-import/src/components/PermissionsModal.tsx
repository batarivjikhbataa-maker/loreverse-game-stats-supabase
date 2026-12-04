import {
  AlertTriangle,
  Crown,
  Hash,
  History,
  Lock,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Volume2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AuditActionType,
  AuditLogEntry,
  ChannelPermissionsMap,
  DiscordServer,
  RoleTier,
  ServerMember,
} from '../types';
import { Avatar } from './Avatar';

interface PermissionsModalProps {
  open: boolean;
  server: DiscordServer;
  currentMember: ServerMember;
  auditLogs: AuditLogEntry[];
  totalServersCount: number;
  initialTab?: 'roles' | 'channels' | 'governance' | 'audit';
  onClose: () => void;
  onAssignRole: (memberId: string, roleTier: RoleTier) => void;
  onRestrictMember: (memberId: string, durationMinutes: number, reason: string) => void;
  onUnrestrictMember: (memberId: string) => void;
  onUpdateChannelPermissions: (channelId: string, permissions: ChannelPermissionsMap) => void;
  onTransferOwnership: (targetMemberId: string) => void;
  onDeleteServer: (confirmName: string) => void;
}

const TIER_META: Record<
  RoleTier,
  { label: string; color: string; desc: string; rank: number }
> = {
  owner: {
    label: 'Owner',
    color: '#F59E0B',
    desc: 'Бүх эрх, админ томилох, сувгийн зураг/баннер/emoji удирдах, эзэмшигч шилжүүлэх, сервер устгах',
    rank: 4,
  },
  admin: {
    label: 'Admin',
    color: '#EF4444',
    desc: 'Сервер, суваг, зураг/баннер/emoji, тусгай зөвшөөрөл, Moderator/Member удирдах',
    rank: 3,
  },
  moderator: {
    label: 'Moderator',
    color: '#3B82F6',
    desc: 'Мессеж устгах, зурвас бэхлэх, гишүүн хязгаарлах, Custom Emoji ашиглах (upload/устгах эрхгүй)',
    rank: 2,
  },
  member: {
    label: 'Member',
    color: '#94A3B8',
    desc: 'Зөвшөөрөгдсөн сувгуудад чатлах, Custom Emoji ашиглах (upload/устгах эрхгүй)',
    rank: 1,
  },
};

const ACTION_LABELS: Record<AuditActionType, string> = {
  ADMIN_GRANTED: 'Админ эрх олгосон',
  ADMIN_REVOKED: 'Админ эрх хассан',
  ROLE_CHANGED: 'Үүрэг өөрчилсөн',
  OWNERSHIP_TRANSFERRED: 'Эзэмшигч шилжүүлсэн',
  SERVER_DELETED: 'Сервер устгасан',
  SERVER_UPDATED: 'Сервер зассан',
  CHANNEL_CREATED: 'Суваг үүсгэсэн',
  CHANNEL_DELETED: 'Суваг устгасан',
  CHANNEL_PERMISSION_UPDATED: 'Сувгийн зөвшөөрөл өөрчилсөн',
  CHANNEL_MEDIA_UPDATED: 'Сувгийн зураг/баннер шинэчилсэн',
  CHANNEL_MEDIA_DELETED: 'Сувгийн зураг/баннер устгасан',
  CHANNEL_EMOJI_CREATED: 'Custom Emoji нэмсэн',
  CHANNEL_EMOJI_DELETED: 'Custom Emoji устгасан',
  MEMBER_RESTRICTED: 'Гишүүн хязгаарласан',
  MEMBER_UNRESTRICTED: 'Хязгаарлалт цуцалсан',
  MESSAGE_DELETED: 'Мессеж устгасан',
};

function formatAuditTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('mn-MN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

export function PermissionsModal({
  open,
  server,
  currentMember,
  auditLogs,
  totalServersCount,
  initialTab = 'roles',
  onClose,
  onAssignRole,
  onRestrictMember,
  onUnrestrictMember,
  onUpdateChannelPermissions,
  onTransferOwnership,
  onDeleteServer,
}: PermissionsModalProps) {
  const [activeTab, setActiveTab] = useState<'roles' | 'channels' | 'governance' | 'audit'>(
    initialTab
  );
  const [memberSearch, setMemberSearch] = useState('');
  const [restrictTarget, setRestrictTarget] = useState<ServerMember | null>(null);
  const [restrictDuration, setRestrictDuration] = useState<number>(60);
  const [restrictReason, setRestrictReason] = useState('Чатын журам зөрчсөн');

  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    server.channels[0]?.id || ''
  );

  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [deleteConfirmName, setDeleteConfirmName] = useState<string>('');
  const [auditFilter, setAuditFilter] = useState<'all' | 'roles' | 'channels' | 'mod'>('all');

  const isOwner = currentMember.tier === 'owner' && server.ownerId === currentMember.id;
  const isAdminPlus = TIER_META[currentMember.tier].rank >= TIER_META.admin.rank;
  const isModPlus = TIER_META[currentMember.tier].rank >= TIER_META.moderator.rank;

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return [...server.members]
      .filter((m) => !q || m.name.toLowerCase().includes(q))
      .sort((a, b) => TIER_META[b.tier].rank - TIER_META[a.tier].rank);
  }, [server.members, memberSearch]);

  const selectedChannel = useMemo(
    () => server.channels.find((c) => c.id === selectedChannelId) || server.channels[0],
    [server.channels, selectedChannelId]
  );

  const serverAuditLogs = useMemo(() => {
    return auditLogs
      .filter((l) => l.serverId === server.id)
      .filter((l) => {
        if (auditFilter === 'all') return true;
        if (auditFilter === 'roles') {
          return ['ADMIN_GRANTED', 'ADMIN_REVOKED', 'ROLE_CHANGED', 'OWNERSHIP_TRANSFERRED'].includes(
            l.action
          );
        }
        if (auditFilter === 'channels') {
          return [
            'CHANNEL_CREATED',
            'CHANNEL_DELETED',
            'CHANNEL_PERMISSION_UPDATED',
            'CHANNEL_MEDIA_UPDATED',
            'CHANNEL_MEDIA_DELETED',
            'CHANNEL_EMOJI_CREATED',
            'CHANNEL_EMOJI_DELETED',
          ].includes(l.action);
        }
        return ['MEMBER_RESTRICTED', 'MEMBER_UNRESTRICTED', 'MESSAGE_DELETED'].includes(l.action);
      });
  }, [auditLogs, server.id, auditFilter]);

  const transferCandidates = useMemo(
    () => server.members.filter((m) => m.id !== currentMember.id && !m.isSystemSeed),
    [server.members, currentMember.id]
  );

  const allTransferCandidates = useMemo(
    () => server.members.filter((m) => m.id !== currentMember.id),
    [server.members, currentMember.id]
  );

  if (!open) return null;

  const toggleChannelPerm = (
    tier: 'moderator' | 'member',
    key: 'canView' | 'canSend' | 'canModerate'
  ) => {
    if (!selectedChannel || !isAdminPlus) return;
    const current = selectedChannel.permissions;
    const prevTierPerm = current[tier];
    const nextValue = !prevTierPerm[key];

    const updatedTierPerm = {
      ...prevTierPerm,
      [key]: nextValue,
    };
    if (key === 'canView' && !nextValue) {
      updatedTierPerm.canSend = false;
      updatedTierPerm.canModerate = false;
    }
    if ((key === 'canSend' || key === 'canModerate') && nextValue) {
      updatedTierPerm.canView = true;
    }

    onUpdateChannelPermissions(selectedChannel.id, {
      ...current,
      [tier]: updatedTierPerm,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#1A1B1F] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#949BA4]">
              <span>{server.name}</span>
              <span aria-hidden="true">·</span>
              <span style={{ color: TIER_META[currentMember.tier].color }}>
                Таны эрх: {TIER_META[currentMember.tier].label}
              </span>
            </div>
            <h2 className="mt-0.5 truncate font-display text-lg font-bold text-white">
              Серверийн Эрхийн Удирдлага
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Хаах"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#141518] px-5 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('roles')}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'roles'
                ? 'bg-[#5865F2] text-white'
                : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Эрх ба Гишүүд</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('channels')}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'channels'
                ? 'bg-[#5865F2] text-white'
                : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Сувгийн зөвшөөрөл</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('governance')}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'governance'
                ? 'bg-[#5865F2] text-white'
                : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            <span>Эзэмшил ба Сервер</span>
          </button>

          {isModPlus && (
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'audit'
                  ? 'bg-[#5865F2] text-white'
                  : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Өөрчлөлтийн түүх ({serverAuditLogs.length})</span>
            </button>
          )}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* TAB 1: ROLES & MEMBERS */}
          {activeTab === 'roles' && (
            <div className="space-y-6">
              {/* 4-Tier Reference Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(['owner', 'admin', 'moderator', 'member'] as const).map((tier) => {
                  const meta = TIER_META[tier];
                  const count = server.members.filter((m) => m.tier === tier).length;
                  return (
                    <div
                      key={tier}
                      className="rounded-lg border border-white/[0.07] bg-[#141518] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-display text-sm font-bold"
                          style={{ color: meta.color }}
                        >
                          {meta.label}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#949BA4]">
                          {count} гишүүн
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#949BA4]">{meta.desc}</p>
                    </div>
                  );
                })}
              </div>

              {/* Member Roster & Role Actions */}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm font-bold text-white">
                    Гишүүдийн эрх ба хязгаарлалт
                  </h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#80848E]" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Гишүүн хайх..."
                      className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#141518] pl-8 pr-3 text-xs text-white placeholder-[#80848E] outline-none focus:border-[#5865F2]"
                    />
                  </div>
                </div>

                <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.07] bg-[#141518]">
                  {filteredMembers.map((member) => {
                    const meta = TIER_META[member.tier];
                    const isSelf = member.id === currentMember.id;
                    const restricted =
                      member.restriction &&
                      new Date(member.restriction.restrictedUntil).getTime() > Date.now();
                    const canChangeRole =
                      !isSelf &&
                      member.tier !== 'owner' &&
                      (isOwner || (isAdminPlus && member.tier !== 'admin'));
                    const canRestrict =
                      !isSelf &&
                      isModPlus &&
                      TIER_META[currentMember.tier].rank > TIER_META[member.tier].rank;

                    return (
                      <div
                        key={member.id}
                        className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={member.name} src={member.avatar} size="md" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="truncate text-sm font-semibold"
                                style={{ color: meta.color }}
                              >
                                {member.name}
                              </span>
                              <span className="text-xs text-[#949BA4]">
                                · {meta.label}
                              </span>
                              {isSelf && <span className="text-xs text-[#949CF7]">· Та</span>}
                              {restricted && (
                                <span className="text-xs font-medium text-[#DA373C]">
                                  · Хязгаарлагдсан
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-[#80848E]">
                              {restricted
                                ? `Шалтгаан: ${member.restriction?.reason}`
                                : member.bio || 'LOREVERSE гишүүн'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {/* Owner-only Grant / Revoke Admin toggle */}
                          {isOwner && !isSelf && member.tier !== 'owner' && (
                            <button
                              type="button"
                              onClick={() =>
                                onAssignRole(
                                  member.id,
                                  member.tier === 'admin' ? 'member' : 'admin'
                                )
                              }
                              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                                member.tier === 'admin'
                                  ? 'bg-[#EF4444]/15 text-[#EF4444] hover:bg-[#EF4444]/25'
                                  : 'bg-[#5865F2]/20 text-[#949CF7] hover:bg-[#5865F2] hover:text-white'
                              }`}
                            >
                              {member.tier === 'admin' ? 'Админ эрх хасах' : 'Админ эрх өгөх'}
                            </button>
                          )}

                          {/* Role Tier Selector */}
                          {canChangeRole && (
                            <select
                              aria-label={`${member.name} үүрэг`}
                              value={member.tier}
                              onChange={(e) =>
                                onAssignRole(member.id, e.target.value as RoleTier)
                              }
                              className="h-8 rounded-md border border-white/[0.1] bg-[#1E1F22] px-2.5 text-xs text-white outline-none focus:border-[#5865F2]"
                            >
                              {isOwner && <option value="admin">Admin</option>}
                              <option value="moderator">Moderator</option>
                              <option value="member">Member</option>
                            </select>
                          )}

                          {/* Restrict / Unrestrict */}
                          {canRestrict &&
                            (restricted ? (
                              <button
                                type="button"
                                onClick={() => onUnrestrictMember(member.id)}
                                className="flex items-center gap-1 rounded-md bg-[#23A55A]/15 px-2.5 py-1.5 text-xs font-medium text-[#23A55A] whitespace-nowrap hover:bg-[#23A55A]/25"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Цуцлах</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setRestrictTarget(member)}
                                className="flex items-center gap-1 rounded-md bg-[#DA373C]/15 px-2.5 py-1.5 text-xs font-medium text-[#DA373C] whitespace-nowrap hover:bg-[#DA373C]/25"
                              >
                                <UserX className="h-3.5 w-3.5" />
                                <span>Хязгаарлах</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Inline Restrict Member Form */}
              {restrictTarget && (
                <div className="rounded-lg border border-[#DA373C]/40 bg-[#141518] p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <ShieldAlert className="h-4 w-4 text-[#DA373C]" />
                      <span>{restrictTarget.name} гишүүнийг хязгаарлах</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRestrictTarget(null)}
                      className="text-xs text-[#949BA4] hover:text-white"
                    >
                      Болих
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs text-[#B5BAC1]">Хугацаа</label>
                      <select
                        value={restrictDuration}
                        onChange={(e) => setRestrictDuration(Number(e.target.value))}
                        className="h-9 w-full rounded-md border border-white/[0.1] bg-[#1E1F22] px-2.5 text-xs text-white outline-none"
                      >
                        <option value={10}>10 минут</option>
                        <option value={60}>1 цаг</option>
                        <option value={1440}>24 цаг</option>
                        <option value={0}>Хугацаагүй</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-[#B5BAC1]">Шалтгаан</label>
                      <input
                        type="text"
                        value={restrictReason}
                        onChange={(e) => setRestrictReason(e.target.value)}
                        className="h-9 w-full rounded-md border border-white/[0.1] bg-[#1E1F22] px-3 text-xs text-white outline-none"
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        onRestrictMember(restrictTarget.id, restrictDuration, restrictReason);
                        setRestrictTarget(null);
                      }}
                      className="rounded-md bg-[#DA373C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B82D32]"
                    >
                      Хязгаарлалт баталгаажуулах
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PER-CHANNEL PERMISSIONS */}
          {activeTab === 'channels' && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div className="space-y-1 rounded-lg border border-white/[0.07] bg-[#141518] p-2.5">
                <div className="px-2 py-1 text-xs font-semibold text-[#949BA4]">
                  Сувгууд ({server.channels.length})
                </div>
                {server.channels.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedChannelId(ch.id)}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      selectedChannel?.id === ch.id
                        ? 'bg-[#5865F2] text-white'
                        : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {ch.type === 'text' ? (
                      <Hash className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{ch.name}</span>
                  </button>
                ))}
              </div>

              <div className="md:col-span-2">
                {selectedChannel ? (
                  <div className="rounded-lg border border-white/[0.07] bg-[#141518] p-4">
                    <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                      <div>
                        <h3 className="font-display text-sm font-bold text-white">
                          {selectedChannel.type === 'text' ? '#' : '🔊 '}
                          {selectedChannel.name}
                        </h3>
                        <p className="text-xs text-[#949BA4]">
                          Үүрэг тус бүрийн нэвтрэх, бичих болон модерац хийх эрх
                        </p>
                      </div>
                      {!isAdminPlus && (
                        <span className="text-xs text-[#F0B232]">Зөвхөн харах горим</span>
                      )}
                    </div>

                    <div className="mt-4 space-y-3">
                      {(['owner', 'admin', 'moderator', 'member'] as const).map((tier) => {
                        const perm = selectedChannel.permissions[tier];
                        const lockedTier = tier === 'owner' || tier === 'admin' || !isAdminPlus;
                        return (
                          <div
                            key={tier}
                            className="flex flex-col gap-3 rounded-lg border border-white/[0.06] bg-[#1A1B1F] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <div
                                className="text-sm font-semibold"
                                style={{ color: TIER_META[tier].color }}
                              >
                                {TIER_META[tier].label}
                              </div>
                              <div className="text-[11px] text-[#80848E]">
                                {tier === 'owner' || tier === 'admin'
                                  ? 'Үндсэн удирдлагын эрх үргэлж нээлттэй'
                                  : 'Тусгай зөвшөөрлөөр хязгаарлах боломжтой'}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#DBDEE1]">
                                <input
                                  type="checkbox"
                                  disabled={lockedTier}
                                  checked={perm.canView}
                                  onChange={() =>
                                    toggleChannelPerm(tier as 'moderator' | 'member', 'canView')
                                  }
                                  className="h-4 w-4 accent-[#5865F2]"
                                />
                                <span>Харах</span>
                              </label>
                              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#DBDEE1]">
                                <input
                                  type="checkbox"
                                  disabled={lockedTier}
                                  checked={perm.canSend}
                                  onChange={() =>
                                    toggleChannelPerm(tier as 'moderator' | 'member', 'canSend')
                                  }
                                  className="h-4 w-4 accent-[#5865F2]"
                                />
                                <span>Бичих / Дуу</span>
                              </label>
                              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#DBDEE1]">
                                <input
                                  type="checkbox"
                                  disabled={lockedTier}
                                  checked={perm.canModerate}
                                  onChange={() =>
                                    toggleChannelPerm(
                                      tier as 'moderator' | 'member',
                                      'canModerate'
                                    )
                                  }
                                  className="h-4 w-4 accent-[#5865F2]"
                                />
                                <span>Модерац</span>
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#949BA4]">Суваг олдсонгүй.</p>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: OWNER GOVERNANCE (TRANSFER OWNERSHIP & DELETE SERVER) */}
          {activeTab === 'governance' && (
            <div className="space-y-5">
              {!isOwner && (
                <div className="flex items-center gap-2.5 rounded-lg border border-[#F0B232]/40 bg-[#F0B232]/10 p-3.5 text-xs text-[#F0B232]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>
                    Эзэмшигч шилжүүлэх болон сервер устгах үйлдлийг зөвхөн серверийн{' '}
                    <strong>Owner</strong> гүйцэтгэх эрхтэй.
                  </span>
                </div>
              )}

              {/* Transfer Ownership */}
              <div className="rounded-lg border border-white/[0.07] bg-[#141518] p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Crown className="h-4 w-4 text-[#F59E0B]" />
                  <span>Эзэмшигч шилжүүлэх (Transfer Ownership)</span>
                </div>
                <p className="mt-1 text-xs text-[#949BA4]">
                  Шилжүүлсний дараа та Admin эрхтэй үлдэж, сонгосон гишүүн серверийн бүрэн Owner болно.
                </p>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <select
                    disabled={!isOwner}
                    value={transferTargetId}
                    onChange={(e) => setTransferTargetId(e.target.value)}
                    className="h-9 flex-1 rounded-md border border-white/[0.1] bg-[#1E1F22] px-3 text-xs text-white outline-none disabled:opacity-50"
                  >
                    <option value="">Гишүүн сонгох...</option>
                    {(transferCandidates.length > 0 ? transferCandidates : allTransferCandidates).map(
                      (m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({TIER_META[m.tier].label})
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={!isOwner || !transferTargetId}
                    onClick={() => {
                      if (!transferTargetId) return;
                      onTransferOwnership(transferTargetId);
                      setTransferTargetId('');
                    }}
                    className="h-9 rounded-md bg-[#F59E0B] px-4 text-xs font-semibold text-black whitespace-nowrap hover:bg-[#D97706] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Эзэмшил шилжүүлэх
                  </button>
                </div>
              </div>

              {/* Delete Server */}
              <div className="rounded-lg border border-[#DA373C]/35 bg-[#141518] p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#DA373C]">
                  <AlertTriangle className="h-4 w-4" />
                  <span>Сервер устгах (Delete Server)</span>
                </div>
                <p className="mt-1 text-xs text-[#949BA4]">
                  Серверийн бүх суваг, зурвас болон түүх устана. Баталгаажуулахын тулд серверийн нэрийг (
                  <strong className="text-white">{server.name}</strong>) бичнэ үү.
                </p>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    disabled={!isOwner}
                    value={deleteConfirmName}
                    onChange={(e) => setDeleteConfirmName(e.target.value)}
                    placeholder={server.name}
                    className="h-9 flex-1 rounded-md border border-white/[0.1] bg-[#1E1F22] px-3 text-xs text-white placeholder-[#80848E] outline-none disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={!isOwner || deleteConfirmName.trim() !== server.name}
                    onClick={() => {
                      onDeleteServer(deleteConfirmName);
                      setDeleteConfirmName('');
                      onClose();
                    }}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#DA373C] px-4 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#B82D32] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Бүрмөсөн устгах</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AUDIT LOGS */}
          {activeTab === 'audit' && isModPlus && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-white">
                  Эрхийн өөрчлөлт ба модерацын түүх
                </h3>
                <div className="flex items-center gap-1 rounded-lg bg-[#141518] p-1">
                  {(
                    [
                      { id: 'all', label: 'Бүгд' },
                      { id: 'roles', label: 'Эрх & Үүрэг' },
                      { id: 'channels', label: 'Суваг' },
                      { id: 'mod', label: 'Модерац' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAuditFilter(f.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        auditFilter === f.id
                          ? 'bg-[#5865F2] text-white'
                          : 'text-[#949BA4] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {serverAuditLogs.length === 0 ? (
                <div className="rounded-lg border border-white/[0.06] bg-[#141518] py-10 text-center text-xs text-[#949BA4]">
                  Сонгосон шүүлтүүрээр бүртгэл олдсонгүй.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.07] bg-[#141518]">
                  {serverAuditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className="font-semibold"
                            style={{ color: TIER_META[log.actorTier].color }}
                          >
                            {log.actorName} ({TIER_META[log.actorTier].label})
                          </span>
                          <span aria-hidden="true" className="text-[#4E5058]">
                            ·
                          </span>
                          <span className="font-medium text-white">
                            {ACTION_LABELS[log.action]}
                          </span>
                          <span aria-hidden="true" className="text-[#4E5058]">
                            ·
                          </span>
                          <span className="text-[#949CF7]">{log.targetName}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#949BA4]">{log.detail}</p>
                      </div>
                      <time className="shrink-0 font-mono text-[11px] tabular-nums text-[#80848E]">
                        {formatAuditTime(log.createdAt)}
                      </time>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
