import { useState } from 'react';
import type { PresenceStatus } from '../types';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  status?: PresenceStatus;
  ringColor?: string;
  showStatus?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
};

const STATUS_COLORS: Record<PresenceStatus, string> = {
  online: 'bg-[#23A55A]',
  idle: 'bg-[#F0B232]',
  dnd: 'bg-[#DA373C]',
  offline: 'bg-[#80848E]',
};

const BG_PALETTE = [
  'bg-[#5865F2]',
  'bg-[#3B82F6]',
  'bg-[#0EA5E9]',
  'bg-[#10B981]',
  'bg-[#8B5CF6]',
  'bg-[#EC4899]',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || '?';
}

function getBgClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return BG_PALETTE[Math.abs(hash) % BG_PALETTE.length];
}

export function Avatar({
  name,
  src,
  size = 'md',
  status,
  ringColor,
  showStatus = false,
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full select-none ${SIZE_CLASSES[size]}`}
      style={ringColor ? { boxShadow: `0 0 0 2px ${ringColor}` } : undefined}
    >
      {src && !imgError ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full rounded-full object-cover bg-[#1E1F22]"
        />
      ) : (
        <span
          className={`flex h-full w-full items-center justify-center rounded-full font-display font-semibold text-white ${getBgClass(name)}`}
        >
          {getInitials(name)}
        </span>
      )}

      {showStatus && status && (
        <span
          aria-label={status}
          className={`absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-[#1E1F22] ${
            size === 'xs' ? 'h-2.5 w-2.5' : 'h-3 w-3'
          } ${STATUS_COLORS[status]}`}
        />
      )}
    </div>
  );
}
