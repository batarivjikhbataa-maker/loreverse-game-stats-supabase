import { Shield, UserCheck, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DiscordServer, OnlinePresence, RoleTier, ServerMember } from '../types';
import { Avatar } from './Avatar';

interface MemberListProps {
  server?: DiscordServer;
  onlineUsers: OnlinePresence[];
  currentMember?: ServerMember;
  onAssignRole: (memberId: string, roleTier: RoleTier) => void;
  onRestrictMember: (memberId: string, durationMinutes: number, reason: string) => void;
  onUnrestrictMember: (memberId: string) => void;
  onOpenPermissions: () => void;
}

const TIER_RANK: Record<RoleTier, number> = {
  owner: 4,
  admin: 3,
  moderator: 2,
  member: 1,
};

const TIER_ORDER: RoleTier[] = ['owner', 'admin', 'moderator', 'member'];

const TIER_LABEL: Record<RoleTier, string> = {
  owner: 'Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  member: 'Member',
};

const TIER_COLOR: Record<RoleTier, string> = {
  owner: '#F59E0B',
  admin: '#EF4444',
  moderator: '#3B82F6',
  member: '#94A3B8',
};

export function MemberList({
  server,
  onlineUsers,
  currentMember,
  onAssignRole,
  onRestrictMember,
  onUnrestrictMember,
  onOpenPermissions,
}: MemberListProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const onlineMap = useMemo(() => {
    const map = new Map<string, OnlinePresence>();
    for (const u of onlineUsers) {
      map.set(u.userId, u);
    }
    return map;
  }, [onlineUsers]);

  const tierGroups = useMemo(() => {
    if (!server) return [];
    const groups: Array<{
      tier: RoleTier;
      members: Array<ServerMember & { online?: OnlinePresence }>;
    }> = [];

    for (const tier of TIER_ORDER) {
      const matched = server.members
        .filter((m) => m.tier === tier)
        .map((m) => ({ ...m, online: onlineMap.get(m.id) }))
        .sort((a, b) => {
          if (a.online && !b.online) return -1;
          if (!a.online && b.online) return 1;
          return a.name.localeCompare(b.name, 'mn');
        });
      if (matched.length > 0) {
        groups.push({ tier, members: matched });
      }
    }
    return groups;
  }, [server, onlineMap]);

  if (!server) return null;

  const selectedMember = server.members.find((m) => m.id === selectedMemberId) || null;
  const isOwner = currentMember?.tier === 'owner' && server.ownerId === currentMember.id;
  const isAdminPlus = currentMember ? TIER_RANK[currentMember.tier] >= TIER_RANK.admin : false;
  const isModPlus = currentMember ? TIER_RANK[currentMember.tier] >= TIER_RANK.moderator : false;

  const selectedIsSelf = selectedMember?.id === currentMember?.id;
  const selectedRestricted = Boolean(
    selectedMember?.restriction &&
      new Date(selectedMember.restriction.restrictedUntil).getTime() > Date.now()
  );
  const canEditSelectedRole = Boolean(
    selectedMember &&
      !selectedIsSelf &&
      selectedMember.tier !== 'owner' &&
      (isOwner || (isAdminPlus && selectedMember.tier !== 'admin'))
  );
  const canRestrictSelected = Boolean(
    selectedMember &&
      currentMember &&
      !selectedIsSelf &&
      isModPlus &&
      TIER_RANK[currentMember.tier] > TIER_RANK[selectedMember.tier]
  );

  return (
    <aside
      aria-label="Гишүүдийн жагсаалт"
      className="relative flex h-full w-[252px] shrink-0 flex-col border-l border-white/[0.06] bg-[#1B1D21]"
    >
      <div className="flex h-[52px] items-center justify-between border-b border-white/[0.06] px-4">
        <span className="text-xs font-semibold tracking-wide text-[#B5BAC1]">
          Гишүүд · <span className="tabular-nums">{server.members.length}</span>
        </span>
        <span className="text-xs font-medium tabular-nums text-[#23A55A]">
          {onlineUsers.length} онлайн
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        {tierGroups.map(({ tier, members }) => (
          <div key={tier} className="mb-5">
            <div className="mb-1.5 flex items-center justify-between px-2 text-[11px] font-semibold tracking-wide text-[#949BA4]">
              <span className="flex items-center gap-1.5 truncate">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: TIER_COLOR[tier] }}
                />
                <span className="truncate">{TIER_LABEL[tier]}</span>
              </span>
              <span className="tabular-nums">{members.length}</span>
            </div>

            <div className="space-y-0.5">
              {members.map((member) => {
                const isOnline = Boolean(member.online);
                const isMe = member.id === currentMember?.id;
                const restricted =
                  member.restriction &&
                  new Date(member.restriction.restrictedUntil).getTime() > Date.now();

                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() =>
                      setSelectedMemberId((prev) => (prev === member.id ? null : member.id))
                    }
                    className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/[0.06] ${
                      selectedMemberId === member.id ? 'bg-white/[0.08]' : ''
                    } ${!isOnline && !member.isSystemSeed ? 'opacity-55' : ''}`}
                  >
                    <Avatar
                      name={member.name}
                      src={member.avatar}
                      size="sm"
                      status={member.online?.status || (member.isSystemSeed ? 'idle' : 'offline')}
                      showStatus
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="truncate text-[13px] font-medium"
                          style={{ color: TIER_COLOR[tier] }}
                        >
                          {member.name}
                        </span>
                        {isMe && <span className="shrink-0 text-[11px] text-[#949BA4]">(Та)</span>}
                      </div>
                      <p className="truncate text-[11px] text-[#80848E]">
                        {restricted ? 'Хязгаарлагдсан' : member.bio || TIER_LABEL[tier]}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Selected Member Inspector */}
      {selectedMember && (
        <div className="border-t border-white/[0.08] bg-[#141518] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar
                name={selectedMember.name}
                src={selectedMember.avatar}
                size="md"
                status={
                  onlineMap.get(selectedMember.id)?.status ||
                  (selectedMember.isSystemSeed ? 'idle' : 'offline')
                }
                showStatus
              />
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-bold text-white">
                  {selectedMember.name}
                </div>
                <div
                  className="text-xs font-medium"
                  style={{ color: TIER_COLOR[selectedMember.tier] }}
                >
                  {TIER_LABEL[selectedMember.tier]}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMemberId(null)}
              className="rounded px-1.5 py-0.5 text-xs text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
            >
              Хаах
            </button>
          </div>

          {canEditSelectedRole && (
            <div className="mt-3">
              <label
                htmlFor="member-role-select"
                className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#949BA4]"
              >
                <Shield className="h-3.5 w-3.5" />
                Үүрэг солих
              </label>
              <select
                id="member-role-select"
                value={selectedMember.tier}
                onChange={(e) => onAssignRole(selectedMember.id, e.target.value as RoleTier)}
                className="w-full rounded-md border border-white/[0.1] bg-[#1E1F22] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#5865F2]"
              >
                {isOwner && <option value="admin">Admin · Удирдагч</option>}
                <option value="moderator">Moderator · Хянагч</option>
                <option value="member">Member · Гишүүн</option>
              </select>
            </div>
          )}

          {canRestrictSelected && (
            <div className="mt-2.5">
              {selectedRestricted ? (
                <button
                  type="button"
                  onClick={() => onUnrestrictMember(selectedMember.id)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#23A55A]/15 py-1.5 text-xs font-medium text-[#23A55A] hover:bg-[#23A55A]/25"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Хязгаарлалт цуцлах</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onRestrictMember(selectedMember.id, 60, 'Чатын журам зөрчсөн')
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#DA373C]/15 py-1.5 text-xs font-medium text-[#DA373C] hover:bg-[#DA373C]/25"
                >
                  <UserX className="h-3.5 w-3.5" />
                  <span>1 цаг хязгаарлах</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenPermissions}
            className="mt-2.5 w-full rounded-md border border-white/[0.08] py-1.5 text-xs font-medium text-[#DBDEE1] hover:bg-white/[0.06]"
          >
            Бүрэн эрхийн удирдлага
          </button>
        </div>
      )}
    </aside>
  );
}
