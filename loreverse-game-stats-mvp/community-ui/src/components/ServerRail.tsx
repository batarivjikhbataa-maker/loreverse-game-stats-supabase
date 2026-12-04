import React, { useState } from 'react';
import { Compass, Plus } from 'lucide-react';
import type { Server } from '../types';

interface ServerRailProps {
  servers: Server[];
  activeView: 'dm' | 'server' | 'discover';
  activeServerId: string | null;
  dmUnreadTotal: number;
  onSelectHome: () => void;
  onSelectServer: (serverId: string) => void;
  onOpenCreateServer: () => void;
  onOpenDiscover: () => void;
}

const RailTooltip: React.FC<{ label: string; sub?: string; visible: boolean }> = ({
  label,
  sub,
  visible,
}) => {
  if (!visible) return null;
  return (
    <div
      className="pointer-events-none fixed left-[74px] z-50 px-3 py-1.5 rounded-md bg-[var(--dc-elevated)] text-[var(--dc-text-primary)] text-[13px] font-semibold whitespace-nowrap shadow-xl border border-[var(--dc-divider)] dc-pop-in"
      style={{ transform: 'translateY(-50%)' }}
    >
      <div className="leading-tight">{label}</div>
      {sub && <div className="text-[11px] font-normal text-[var(--dc-text-muted)] mt-0.5">{sub}</div>}
    </div>
  );
};

export const ServerRail: React.FC<ServerRailProps> = ({
  servers,
  activeView,
  activeServerId,
  dmUnreadTotal,
  onSelectHome,
  onSelectServer,
  onOpenCreateServer,
  onOpenDiscover,
}) => {
  const [hovered, setHovered] = useState<{ id: string; label: string; sub?: string; top: number } | null>(
    null,
  );

  const showTip = (e: React.MouseEvent<HTMLElement>, id: string, label: string, sub?: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setHovered({ id, label, sub, top: rect.top + rect.height / 2 });
  };

  return (
    <nav
      aria-label="Серверүүд"
      className="community-server-rail w-[72px] shrink-0 h-full bg-[var(--dc-rail)] flex flex-col items-center py-3 gap-2 overflow-y-auto dc-scroll-subtle relative z-20"
    >
      {/* Home / Direct Messages */}
      <div className="relative flex items-center justify-center w-full group">
        <span
          className={`absolute left-0 w-1 rounded-r-full bg-[var(--dc-text-primary)] transition-all duration-150 ${
            activeView === 'dm'
              ? 'h-10 opacity-100'
              : 'h-0 opacity-0 group-hover:h-5 group-hover:opacity-100'
          }`}
        />
        <button
          type="button"
          onClick={onSelectHome}
          onMouseEnter={(e) => showTip(e, 'home', 'Шууд зурвас ба Найзууд')}
          onMouseLeave={() => setHovered(null)}
          aria-label="Шууд зурвас"
          className={`relative w-12 h-12 flex items-center justify-center transition-all duration-150 ${
            activeView === 'dm'
              ? 'rounded-[16px] bg-[var(--dc-blurple)] text-white'
              : 'rounded-[24px] bg-[var(--dc-chat)] text-[var(--dc-text-primary)] hover:rounded-[16px] hover:bg-[var(--dc-blurple)] hover:text-white'
          }`}
        >
          {/* Classic chat mascot geometric glyph */}
          <svg viewBox="0 0 28 22" className="w-7 h-5 fill-current" aria-hidden="true">
            <path d="M23.021 1.677a22.4 22.4 0 0 0-5.587-1.74c-.24.43-.52 1.008-.713 1.468a20.8 20.8 0 0 0-6.242 0A14.7 14.7 0 0 0 9.766-.063a22.3 22.3 0 0 0-5.59 1.742C.64 6.976-.318 12.14.16 17.232a22.5 22.5 0 0 0 6.854 3.476c.552-.755 1.044-1.557 1.468-2.404a14.6 14.6 0 0 1-2.31-1.116c.194-.143.384-.292.567-.446a16.05 16.05 0 0 0 13.722 0c.185.154.374.303.567.446-.74.44-1.514.814-2.312 1.117.424.846.915 1.648 1.468 2.403a22.44 22.44 0 0 0 6.858-3.476c.561-5.9-.958-11.017-4.021-15.555ZM9.254 14.095c-1.341 0-2.445-1.236-2.445-2.748 0-1.512 1.08-2.75 2.445-2.75 1.366 0 2.469 1.238 2.445 2.75 0 1.512-1.08 2.748-2.445 2.748Zm9.042 0c-1.34 0-2.444-1.236-2.444-2.748 0-1.512 1.079-2.75 2.444-2.75 1.366 0 2.469 1.238 2.445 2.75 0 1.512-1.079 2.748-2.445 2.748Z" />
          </svg>
          {dmUnreadTotal > 0 && (
            <span className="absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--dc-red)] text-white text-[11px] font-bold flex items-center justify-center border-[3px] border-[var(--dc-rail)] tabular-nums leading-none">
              {dmUnreadTotal}
            </span>
          )}
        </button>
      </div>

      {/* Separator */}
      <div className="w-8 h-[2px] rounded-full bg-[var(--dc-divider)] shrink-0" />

      {/* Server Icons */}
      {servers.map((server) => {
        const isActive = activeView === 'server' && activeServerId === server.id;
        const mentionCount = server.channels.reduce((acc, c) => acc + (c.mentions ?? 0), 0);
        const hasUnread = server.channels.some((c) => c.unread);

        return (
          <div key={server.id} className="relative flex items-center justify-center w-full group">
            <span
              className={`absolute left-0 w-1 rounded-r-full bg-[var(--dc-text-primary)] transition-all duration-150 ${
                isActive
                  ? 'h-10 opacity-100'
                  : hasUnread
                    ? 'h-2 opacity-100 group-hover:h-5'
                    : 'h-0 opacity-0 group-hover:h-5 group-hover:opacity-100'
              }`}
            />
            <button
              type="button"
              onClick={() => onSelectServer(server.id)}
              onMouseEnter={(e) =>
                showTip(
                  e,
                  server.id,
                  server.name,
                  `${server.onlineCount.toLocaleString()} онлайн · ${server.memberCount.toLocaleString()} гишүүн`,
                )
              }
              onMouseLeave={() => setHovered(null)}
              aria-label={server.name}
              className={`relative w-12 h-12 flex items-center justify-center font-display font-bold text-[15px] text-white transition-all duration-150 overflow-hidden active:translate-y-[1px] ${
                isActive ? 'rounded-[16px]' : 'rounded-[24px] hover:rounded-[16px]'
              }`}
              style={{
                background: `linear-gradient(145deg, ${server.iconBg}, ${server.iconAccent})`,
              }}
            >
              <svg
                viewBox="0 0 48 48"
                className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
                aria-hidden="true"
              >
                <circle cx="40" cy="8" r="18" fill="#ffffff" />
                <circle cx="6" cy="44" r="16" fill="#000000" />
              </svg>
              {server.iconUrl ? (
                <img src={server.iconUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : <span className="relative z-10 tracking-tight drop-shadow-xs">{server.shortName}</span>}
            </button>
            {mentionCount > 0 && !isActive && (
              <span className="pointer-events-none absolute bottom-0 right-2.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[var(--dc-red)] text-white text-[11px] font-bold flex items-center justify-center border-[3px] border-[var(--dc-rail)] tabular-nums leading-none">
                {mentionCount}
              </span>
            )}
          </div>
        );
      })}

      {/* Add Server */}
      <div className="relative flex items-center justify-center w-full group">
        <button
          type="button"
          onClick={onOpenCreateServer}
          onMouseEnter={(e) => showTip(e, 'add', 'Сервер үүсгэх')}
          onMouseLeave={() => setHovered(null)}
          aria-label="Сервер үүсгэх"
          className="w-12 h-12 rounded-[24px] hover:rounded-[16px] bg-[var(--dc-chat)] text-[var(--dc-green)] hover:bg-[var(--dc-green)] hover:text-white flex items-center justify-center transition-all duration-150"
        >
          <Plus className="w-6 h-6" strokeWidth={2.2} />
        </button>
      </div>

      {/* Explore Public Servers */}
      <div className="relative flex items-center justify-center w-full group">
        <span
          className={`absolute left-0 w-1 rounded-r-full bg-[var(--dc-text-primary)] transition-all duration-150 ${
            activeView === 'discover'
              ? 'h-10 opacity-100'
              : 'h-0 opacity-0 group-hover:h-5 group-hover:opacity-100'
          }`}
        />
        <button
          type="button"
          onClick={onOpenDiscover}
          onMouseEnter={(e) => showTip(e, 'discover', 'Нийтийн сервер хайх')}
          onMouseLeave={() => setHovered(null)}
          aria-label="Нийтийн сервер хайх"
          className={`w-12 h-12 flex items-center justify-center transition-all duration-150 ${
            activeView === 'discover'
              ? 'rounded-[16px] bg-[var(--dc-green)] text-white'
              : 'rounded-[24px] hover:rounded-[16px] bg-[var(--dc-chat)] text-[var(--dc-green)] hover:bg-[var(--dc-green)] hover:text-white'
          }`}
        >
          <Compass className="w-5 h-5" strokeWidth={2.2} />
        </button>
      </div>

      {/* Floating Tooltip */}
      {hovered && (
        <div style={{ position: 'fixed', top: hovered.top, left: 0, zIndex: 60 }}>
          <RailTooltip label={hovered.label} sub={hovered.sub} visible />
        </div>
      )}
    </nav>
  );
};
