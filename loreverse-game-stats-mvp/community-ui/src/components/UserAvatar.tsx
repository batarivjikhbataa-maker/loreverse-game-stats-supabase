import React from 'react';
import { Bot } from 'lucide-react';
import type { UserProfile, UserStatus } from '../types';

interface StatusBadgeProps {
  status: UserStatus;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  cutoutColor?: string;
}

export const StatusIndicator: React.FC<StatusBadgeProps> = ({
  status,
  size = 'sm',
  cutoutColor = 'var(--dc-sidebar)',
}) => {
  const dim =
    size === 'xs'
      ? 'w-2.5 h-2.5'
      : size === 'sm'
        ? 'w-3.5 h-3.5'
        : size === 'md'
          ? 'w-4 h-4'
          : 'w-6 h-6';

  const pad = size === 'lg' ? 'border-[4px]' : size === 'xs' ? 'border-[2px]' : 'border-[2.5px]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${dim} ${pad}`}
      style={{ borderColor: cutoutColor, backgroundColor: cutoutColor }}
      aria-label={status}
    >
      {status === 'online' && <span className="w-full h-full rounded-full bg-[#23a55a]" />}
      {status === 'idle' && (
        <svg viewBox="0 0 12 12" className="w-full h-full">
          <path
            d="M6 0a6 6 0 1 0 6 6 4.4 4.4 0 0 1-6-6Z"
            fill="#f0b232"
            transform="rotate(-25 6 6)"
          />
        </svg>
      )}
      {status === 'dnd' && (
        <svg viewBox="0 0 12 12" className="w-full h-full">
          <circle cx="6" cy="6" r="6" fill="#f23f43" />
          <rect x="2.3" y="4.7" width="7.4" height="2.6" rx="1.3" fill={cutoutColor} />
        </svg>
      )}
      {status === 'offline' && (
        <svg viewBox="0 0 12 12" className="w-full h-full">
          <circle cx="6" cy="6" r="5" fill={cutoutColor} stroke="#80848e" strokeWidth="2.5" />
        </svg>
      )}
    </span>
  );
};

interface UserAvatarProps {
  user: UserProfile;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showStatus?: boolean;
  cutoutColor?: string;
  speaking?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  user,
  size = 'md',
  showStatus = false,
  cutoutColor = 'var(--dc-sidebar)',
  speaking = false,
  className = '',
  onClick,
}) => {
  const [imageFailed, setImageFailed] = React.useState(false);
  React.useEffect(() => setImageFailed(false), [user.avatarUrl]);
  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[9px]'
      : size === 'sm'
        ? 'w-8 h-8 text-[11px]'
        : size === 'md'
          ? 'w-10 h-10 text-[13px]'
          : size === 'lg'
            ? 'w-16 h-16 text-xl'
            : 'w-20 h-20 text-2xl';

  const statusPos =
    size === 'xl'
      ? '-bottom-0.5 -right-0.5'
      : size === 'lg'
        ? '-bottom-0.5 -right-0.5'
        : '-bottom-0.5 -right-0.5';

  const statusSize =
    size === 'xl' ? 'lg' : size === 'lg' ? 'md' : size === 'xs' ? 'xs' : 'sm';

  const ringClass = speaking
    ? 'ring-[2.5px] ring-[#23a55a] ring-offset-1 ring-offset-[var(--dc-sidebar)]'
    : '';

  const content = (
    <>
      <div
        className={`relative flex items-center justify-center rounded-full font-display font-bold text-white overflow-hidden select-none shrink-0 transition-transform duration-150 ${sizeClass} ${ringClass}`}
        style={{
          background: `linear-gradient(145deg, ${user.avatarBg}, ${user.avatarAccent})`,
        }}
      >
        <svg
          viewBox="0 0 40 40"
          className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
          aria-hidden="true"
        >
          <circle cx="32" cy="8" r="14" fill="#ffffff" />
          <circle cx="6" cy="36" r="11" fill="#000000" />
        </svg>
        {user.avatarUrl && !user.isBot && !imageFailed ? (
          <img src={user.avatarUrl} alt={user.displayName} onError={() => setImageFailed(true)} className="absolute inset-0 z-10 w-full h-full object-cover" />
        ) : user.isBot ? (
          <Bot className={size === 'xs' ? 'w-3 h-3 relative z-10' : size === 'sm' ? 'w-4 h-4 relative z-10' : 'w-5 h-5 relative z-10'} />
        ) : (
          <span className="relative z-10 tracking-tight drop-shadow-xs">{user.initials}</span>
        )}
      </div>
      {showStatus && (
        <span className={`absolute ${statusPos} flex pointer-events-none`}>
          <StatusIndicator status={user.status} size={statusSize} cutoutColor={cutoutColor} />
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`relative inline-flex shrink-0 rounded-full hover:opacity-95 active:scale-95 transition-transform ${className}`}
        title={user.displayName}
      >
        {content}
      </button>
    );
  }

  return <div className={`relative inline-flex shrink-0 ${className}`}>{content}</div>;
};

export const AppTag: React.FC = () => (
  <span className="inline-flex items-center px-1 py-0.5 rounded-[3px] bg-[var(--dc-blurple)] text-white text-[10px] font-semibold leading-none tracking-wide align-middle ml-1.5 select-none">
    APP
  </span>
);
