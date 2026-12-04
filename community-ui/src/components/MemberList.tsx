import React from 'react';
import type { UserProfile } from '../types';
import { AppTag, UserAvatar } from './UserAvatar';

interface MemberListProps {
  members: UserProfile[];
  onUserClick: (user: UserProfile, e: React.MouseEvent<HTMLElement>) => void;
}

export const MemberList: React.FC<MemberListProps> = ({ members, onUserClick }) => {
  const onlineAdmins = members.filter((m) => m.status !== 'offline' && m.role === 'admin');
  const onlineMods = members.filter((m) => m.status !== 'offline' && m.role === 'mod');
  const onlineBots = members.filter((m) => m.status !== 'offline' && m.role === 'bot');
  const onlineMembers = members.filter((m) => m.status !== 'offline' && m.role === 'member');
  const offlineMembers = members.filter((m) => m.status === 'offline');

  const sections: Array<{ label: string; items: UserProfile[]; offline?: boolean }> = [
    { label: 'АДМИН', items: onlineAdmins },
    { label: 'МОДЕРАТОР', items: onlineMods },
    { label: 'БОТ', items: onlineBots },
    { label: 'ОНЛАЙН', items: onlineMembers },
    { label: 'ОФЛАЙН', items: offlineMembers, offline: true },
  ].filter((s) => s.items.length > 0);

  return (
    <aside
      aria-label="Гишүүдийн жагсаалт"
      className="w-[240px] shrink-0 h-full bg-[var(--dc-sidebar)] border-l border-[var(--dc-border)] overflow-y-auto dc-scroll-thin px-2 py-4 space-y-5"
    >
      {sections.map((section) => (
        <div key={section.label}>
          <h2 className="px-2 pb-1 text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] tabular-nums">
            {section.label} — {section.items.length}
          </h2>
          <div className="space-y-0.5">
            {section.items.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={(e) => onUserClick(user, e)}
                className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-[5px] hover:bg-[var(--dc-hover)] text-left transition-colors group ${
                  section.offline ? 'opacity-45 hover:opacity-100' : ''
                }`}
              >
                <UserAvatar
                  user={user}
                  size="sm"
                  showStatus
                  cutoutColor="var(--dc-sidebar)"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center text-[14px] font-medium leading-tight">
                    <span
                      className="truncate"
                      style={{
                        color: section.offline
                          ? 'var(--dc-text-secondary)'
                          : user.roleColor || 'var(--dc-text-normal)',
                      }}
                    >
                      {user.displayName}
                    </span>
                    {user.isBot && <AppTag />}
                  </div>
                  {(user.activity || user.customStatus) && !section.offline && (
                    <div className="text-[11.5px] text-[var(--dc-text-muted)] truncate leading-tight mt-0.5">
                      {user.activity || user.customStatus}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </aside>
  );
};
