import React, { useState } from 'react';
import { Check, Compass, Menu, Search } from 'lucide-react';
import { GENERATED_MEDIA } from '../data/seed';
import type { Server } from '../types';

interface DiscoverViewProps {
  joinedServers: Server[];
  discoverServers: Server[];
  onJoinServer: (server: Server) => void;
  onOpenServer: (serverId: string) => void;
  onOpenMobileMenu: () => void;
}

const CATEGORIES = ['Бүгд', 'Технологи', 'Бүтээлч', 'Хөгжим'];

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  joinedServers,
  discoverServers,
  onJoinServer,
  onOpenServer,
  onOpenMobileMenu,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Бүгд');

  const allCatalog = [
    ...discoverServers,
    ...joinedServers.map((s) => ({
      ...s,
      categoryTag:
        s.id === 'srv_dev'
          ? 'Технологи'
          : s.id === 'srv_design'
            ? 'Бүтээлч'
            : s.id === 'srv_lofi'
              ? 'Хөгжим'
              : 'Технологи',
    })),
  ];

  // Deduplicate by id
  const uniqueMap = new Map<string, Server>();
  for (const s of allCatalog) uniqueMap.set(s.id, s);
  const catalog = Array.from(uniqueMap.values()).filter((s) => {
    const matchCat = category === 'Бүгд' || s.categoryTag === category;
    const q = query.trim().toLowerCase();
    const matchQ =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const joinedIds = new Set(joinedServers.map((s) => s.id));

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-[var(--dc-chat)] overflow-y-auto dc-scroll">
      <div className="md:hidden h-12 px-3 flex items-center gap-2 border-b border-[var(--dc-divider)] shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Цэс нээх"
          className="w-8 h-8 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)]"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="font-display font-bold text-[15px] text-[var(--dc-text-primary)]">
          Нийтийн серверүүд
        </span>
      </div>

      <div className="max-w-5xl w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
        {/* Hero Banner */}
        <div className="relative h-56 sm:h-64 rounded-xl overflow-hidden border border-[var(--dc-divider)]">
          <img
            src={GENERATED_MEDIA.serverBannerDev}
            alt="Нийтийн сервер хайх"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/40" />
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight text-balance">
              Өөрийн сонирхлын нийгэмлэгээ ол
            </h1>
            <p className="text-[14px] text-white/80 mt-2 max-w-lg">
              Программчлал, дизайн, тоглоом, хөгжмийн Монгол серверүүдэд нэгдэж хамтдаа хөгжөөрэй.
            </p>
            <div className="relative w-full max-w-md mt-5">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Сервер хайх..."
                className="w-full h-10 pl-4 pr-10 rounded-md bg-white text-[#1e1f22] placeholder:text-[#5c5e66] text-[14px] outline-none shadow-lg"
              />
              <Search className="w-4 h-4 text-[#5c5e66] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-[var(--dc-blurple)] text-white'
                    : 'bg-[var(--dc-sidebar)] text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="text-[12.5px] text-[var(--dc-text-muted)] tabular-nums">
            Нийт {catalog.length} сервер
          </div>
        </div>

        {/* Server Grid */}
        {catalog.length === 0 ? (
          <div className="py-16 text-center text-[var(--dc-text-muted)]">
            <Compass className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p className="text-[14px]">Таны хайлтад тохирох сервер олдсонгүй.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-8">
            {catalog.map((srv) => {
              const isJoined = joinedIds.has(srv.id);
              return (
                <div
                  key={srv.id}
                  className="rounded-xl overflow-hidden bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] flex flex-col hover:border-[var(--dc-blurple)]/50 transition-colors"
                >
                  <div className="relative h-32 bg-[var(--dc-rail)] overflow-hidden">
                    {srv.bannerUrl && (
                      <img
                        src={srv.bannerUrl}
                        alt={srv.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  </div>
                  <div className="p-4 pt-0 flex-1 flex flex-col">
                    <div className="-mt-6 mb-2.5 flex items-end justify-between">
                      <div
                        className="w-12 h-12 rounded-[14px] border-4 border-[var(--dc-sidebar)] flex items-center justify-center font-display font-bold text-white text-[14px] shadow"
                        style={{
                          background: `linear-gradient(145deg, ${srv.iconBg}, ${srv.iconAccent})`,
                        }}
                      >
                        {srv.shortName}
                      </div>
                      {srv.categoryTag && (
                        <span className="text-[11.5px] text-[var(--dc-text-muted)]">
                          {srv.categoryTag}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-bold text-[15.5px] text-[var(--dc-text-primary)] leading-snug">
                      {srv.name}
                    </h3>
                    <p className="text-[13px] text-[var(--dc-text-secondary)] mt-1 leading-relaxed flex-1">
                      {srv.description}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[var(--dc-divider)]">
                      <div className="text-[11.5px] text-[var(--dc-text-muted)] tabular-nums">
                        <span>{srv.onlineCount} онлайн</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{srv.memberCount.toLocaleString()} гишүүн</span>
                      </div>
                      {isJoined ? (
                        <button
                          type="button"
                          onClick={() => onOpenServer(srv.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[4px] bg-[var(--dc-hover)] hover:bg-[var(--dc-active)] text-[var(--dc-text-primary)] text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3.5 h-3.5 text-[var(--dc-green)]" />
                          Нээх
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onJoinServer(srv)}
                          className="px-3.5 py-1.5 rounded-[4px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] text-white text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
                        >
                          Нэгдэх
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
