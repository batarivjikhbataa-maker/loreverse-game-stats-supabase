import React from 'react';
import {
  AtSign,
  Bell,
  BellOff,
  Hash,
  Inbox,
  Megaphone,
  Menu,
  PhoneCall,
  Pin,
  Search,
  Users,
  X,
} from 'lucide-react';
import type { Channel, UserProfile } from '../types';
import { statusLabel } from '../utils/format';
import { StatusIndicator } from './UserAvatar';

interface ChatHeaderProps {
  mode: 'channel' | 'dm';
  channel?: Channel | null;
  dmUser?: UserProfile | null;
  isMuted: boolean;
  showMemberList: boolean;
  pinnedCount: number;
  inboxCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onToggleMute: () => void;
  onTogglePins: () => void;
  onToggleMembers: () => void;
  onToggleInbox: () => void;
  onStartDmCall?: () => void;
  onOpenMobileMenu: () => void;
  onUserClick?: (user: UserProfile, e: React.MouseEvent<HTMLElement>) => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  mode,
  channel,
  dmUser,
  isMuted,
  showMemberList,
  pinnedCount,
  inboxCount,
  searchQuery,
  onSearchChange,
  onToggleMute,
  onTogglePins,
  onToggleMembers,
  onToggleInbox,
  onStartDmCall,
  onOpenMobileMenu,
  onUserClick,
}) => {
  const ChannelIcon = channel?.type === 'announcement' ? Megaphone : Hash;

  return (
    <header
      className="h-12 px-3 sm:px-4 bg-[var(--dc-chat)] flex items-center justify-between gap-3 shrink-0 z-10"
      style={{ boxShadow: 'var(--dc-header-shadow)' }}
    >
      {/* Left: Mobile drawer + channel/DM name + topic */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Цэс нээх"
          className="md:hidden w-8 h-8 -ml-1 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)] shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {mode === 'channel' && channel ? (
          <>
            <ChannelIcon className="w-5 h-5 text-[var(--dc-text-muted)] shrink-0" />
            <h1 className="font-display font-bold text-[15.5px] text-[var(--dc-text-primary)] whitespace-nowrap shrink-0">
              {channel.name}
            </h1>
            {channel.topic && (
              <>
                <span className="hidden lg:block w-px h-5 bg-[var(--dc-divider)] mx-1 shrink-0" />
                <p
                  className="hidden lg:block text-[13px] text-[var(--dc-text-muted)] truncate"
                  title={channel.topic}
                >
                  {channel.topic}
                </p>
              </>
            )}
          </>
        ) : dmUser ? (
          <button
            type="button"
            onClick={(e) => onUserClick?.(dmUser, e)}
            className="flex items-center gap-2 min-w-0 hover:opacity-90 transition-opacity"
          >
            <AtSign className="w-5 h-5 text-[var(--dc-text-muted)] shrink-0" />
            <h1 className="font-display font-bold text-[15.5px] text-[var(--dc-text-primary)] truncate">
              {dmUser.displayName}
            </h1>
            <StatusIndicator status={dmUser.status} size="xs" cutoutColor="var(--dc-chat)" />
            <span className="hidden sm:inline text-[12px] text-[var(--dc-text-muted)] whitespace-nowrap">
              {statusLabel(dmUser.status)}
            </span>
          </button>
        ) : null}
      </div>

      {/* Right Toolbar */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {mode === 'dm' && onStartDmCall && (
          <button
            type="button"
            onClick={onStartDmCall}
            title="Дуут дуудлага эхлүүлэх"
            aria-label="Дуут дуудлага"
            className="w-8 h-8 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)] transition-colors"
          >
            <PhoneCall className="w-[18px] h-[18px]" />
          </button>
        )}

        {mode === 'channel' && (
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Мэдэгдэл нээх' : 'Сувгийн мэдэгдэл хаах'}
            aria-label="Мэдэгдэл"
            className={`w-8 h-8 rounded-[4px] flex items-center justify-center transition-colors ${
              isMuted
                ? 'text-[var(--dc-text-muted)] bg-[var(--dc-hover)]'
                : 'text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)]'
            }`}
          >
            {isMuted ? <BellOff className="w-[18px] h-[18px]" /> : <Bell className="w-[18px] h-[18px]" />}
          </button>
        )}

        <button
          type="button"
          onClick={onTogglePins}
          title="Зүүсэн зурвасууд"
          aria-label="Зүүсэн зурвасууд"
          className="relative w-8 h-8 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)] transition-colors"
        >
          <Pin className="w-[18px] h-[18px]" />
          {pinnedCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--dc-red)]" />
          )}
        </button>

        {mode === 'channel' && (
          <button
            type="button"
            onClick={onToggleMembers}
            title={showMemberList ? 'Гишүүдийн жагсаалт нуух' : 'Гишүүдийн жагсаалт харах'}
            aria-label="Гишүүдийн жагсаалт"
            className={`w-8 h-8 rounded-[4px] flex items-center justify-center transition-colors ${
              showMemberList
                ? 'text-[var(--dc-text-primary)] bg-[var(--dc-hover)]'
                : 'text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)]'
            }`}
          >
            <Users className="w-[18px] h-[18px]" />
          </button>
        )}

        {/* Search Input */}
        <div className="hidden sm:flex items-center relative ml-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Хайх"
            aria-label="Зурвас хайх"
            className="w-36 focus:w-52 h-6.5 pl-2 pr-7 rounded-[4px] bg-[var(--dc-rail)] text-[13px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] transition-all duration-150 border border-transparent focus:border-[var(--dc-blurple)]/50 outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Хайлт цэвэрлэх"
              className="absolute right-1.5 text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <Search className="w-3.5 h-3.5 text-[var(--dc-text-muted)] absolute right-2 pointer-events-none" />
          )}
        </div>

        <button
          type="button"
          onClick={onToggleInbox}
          title="Ирсэн мэдэгдэл"
          aria-label="Ирсэн мэдэгдэл"
          className="relative w-8 h-8 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-icon-hover)] transition-colors"
        >
          <Inbox className="w-[18px] h-[18px]" />
          {inboxCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--dc-red)]" />
          )}
        </button>
      </div>
    </header>
  );
};
