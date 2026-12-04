import { Plus, Share2 } from 'lucide-react';
import { useState } from 'react';
import type { DiscordServer } from '../types';

interface ServerRailProps {
  servers: DiscordServer[];
  activeServerId: string;
  onSelectServer: (serverId: string) => void;
  onOpenCreateServer: () => void;
  onOpenInvite: () => void;
}

export function ServerRail({
  servers,
  activeServerId,
  onSelectServer,
  onOpenCreateServer,
  onOpenInvite,
}: ServerRailProps) {
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});

  return (
    <aside
      aria-label="Серверүүдийн жагсаалт"
      className="flex h-full w-[72px] shrink-0 flex-col items-center gap-2.5 border-r border-white/[0.06] bg-[#141518] py-3"
    >
      <div className="flex w-full flex-col items-center gap-2 overflow-y-auto px-2">
        {servers.map((srv) => {
          const isActive = srv.id === activeServerId;
          const hasValidIcon = Boolean(srv.iconUrl && !failedIcons[srv.id]);

          return (
            <div key={srv.id} className="group relative flex w-full items-center justify-center">
              <span
                aria-hidden="true"
                className={`absolute left-0 w-1 rounded-r-full bg-white transition-all duration-150 ${
                  isActive ? 'h-9 opacity-100' : 'h-0 opacity-0 group-hover:h-4 group-hover:opacity-60'
                }`}
              />
              <button
                type="button"
                title={srv.name}
                aria-label={srv.name}
                aria-pressed={isActive}
                onClick={() => onSelectServer(srv.id)}
                className={`relative flex h-12 w-12 items-center justify-center overflow-hidden transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5865F2] ${
                  isActive
                    ? 'rounded-2xl ring-2 ring-[#5865F2]'
                    : 'rounded-[24px] hover:rounded-2xl'
                }`}
                style={{ backgroundColor: hasValidIcon ? '#1E1F22' : srv.accentColor }}
              >
                {hasValidIcon ? (
                  <img
                    src={srv.iconUrl}
                    alt={srv.name}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedIcons((prev) => ({ ...prev, [srv.id]: true }))}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-display text-sm font-bold tracking-tight text-white">
                    {srv.shortCode}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mx-auto my-0.5 h-px w-8 bg-white/[0.08]" />

      <button
        type="button"
        title="Шинэ сервер үүсгэх"
        aria-label="Шинэ сервер үүсгэх"
        onClick={onOpenCreateServer}
        className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-[#1E1F22] text-[#23A55A] transition-all duration-150 hover:rounded-2xl hover:bg-[#23A55A] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#23A55A]"
      >
        <Plus className="h-5 w-5" />
      </button>

      <button
        type="button"
        title="Урилга ба загвар хуваалцах"
        aria-label="Урилга ба загвар хуваалцах"
        onClick={onOpenInvite}
        className="mt-auto flex h-11 w-11 items-center justify-center rounded-[22px] bg-[#1E1F22] text-[#B5BAC1] transition-all duration-150 hover:rounded-2xl hover:bg-[#5865F2] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5865F2]"
      >
        <Share2 className="h-4 w-4" />
      </button>
    </aside>
  );
}
