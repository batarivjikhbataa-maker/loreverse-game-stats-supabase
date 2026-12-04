import React, { useState } from 'react';
import {
  Check,
  Menu,
  MessageSquare,
  PhoneCall,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { FriendRequest, UserProfile } from '../types';
import { statusLabel } from '../utils/format';
import { UserAvatar } from './UserAvatar';

interface FriendsViewProps {
  users: Record<string, UserProfile>;
  friendIds: string[];
  friendRequests: FriendRequest[];
  onStartDm: (userId: string) => void;
  onStartCall: (userId: string) => void;
  onAcceptRequest: (reqId: string) => void;
  onDeclineRequest: (reqId: string) => void;
  onSendFriendRequest: (username: string) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onOpenMobileMenu: () => void;
  onUserClick: (user: UserProfile, e: React.MouseEvent<HTMLElement>) => void;
}

type FriendsTab = 'online' | 'all' | 'pending' | 'add';

export const FriendsView: React.FC<FriendsViewProps> = ({
  users,
  friendIds,
  friendRequests,
  onStartDm,
  onStartCall,
  onAcceptRequest,
  onDeclineRequest,
  onSendFriendRequest,
  onOpenMobileMenu,
  onUserClick,
}) => {
  const [tab, setTab] = useState<FriendsTab>('online');
  const [query, setQuery] = useState('');
  const [addInput, setAddInput] = useState('');
  const [addFeedback, setAddFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const friends = friendIds
    .map((id) => users[id])
    .filter((u): u is UserProfile => Boolean(u && !u.isBot));

  const onlineFriends = friends.filter((u) => u.status !== 'offline');
  const activeFriends = onlineFriends.filter((u) => Boolean(u.activity));
  const incomingCount = friendRequests.filter((r) => r.direction === 'incoming').length;

  const displayedFriends = (tab === 'online' ? onlineFriends : friends).filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.activity?.toLowerCase().includes(q) ?? false)
    );
  });

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addInput.trim()) return;
    const result = await onSendFriendRequest(addInput.trim());
    setAddFeedback(result);
    if (result.ok) setAddInput('');
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-[var(--dc-chat)]">
      {/* Top Header */}
      <header
        className="h-12 px-3 sm:px-4 flex items-center gap-3 shrink-0 overflow-x-auto dc-scroll-subtle"
        style={{ boxShadow: 'var(--dc-header-shadow)' }}
      >
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Цэс нээх"
          className="md:hidden w-8 h-8 -ml-1 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 font-display font-bold text-[15.5px] text-[var(--dc-text-primary)] whitespace-nowrap shrink-0">
          <Users className="w-5 h-5 text-[var(--dc-text-muted)]" />
          <span>Найзууд</span>
        </div>

        <span className="w-px h-5 bg-[var(--dc-divider)] shrink-0" />

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('online')}
            className={`px-2.5 py-1 rounded-[4px] text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'online'
                ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)]'
                : 'text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
            }`}
          >
            Онлайн
          </button>
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`px-2.5 py-1 rounded-[4px] text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'all'
                ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)]'
                : 'text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
            }`}
          >
            Бүгд
          </button>
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`px-2.5 py-1 rounded-[4px] text-[14px] font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
              tab === 'pending'
                ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)]'
                : 'text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
            }`}
          >
            <span>Хүлээгдэж буй</span>
            {incomingCount > 0 && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--dc-red)] text-white text-[10.5px] font-bold flex items-center justify-center tabular-nums">
                {incomingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('add');
              setAddFeedback(null);
            }}
            className={`px-3 py-1 rounded-[4px] text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === 'add'
                ? 'bg-transparent text-[var(--dc-green)]'
                : 'bg-[var(--dc-green)] hover:bg-[var(--dc-green-hover)] text-white'
            }`}
          >
            Найз нэмэх
          </button>
        </div>
      </header>

      {/* Main split: Friends list + Active Now */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 px-5 sm:px-7 py-5 overflow-y-auto dc-scroll">
          {tab === 'add' ? (
            <div className="max-w-xl space-y-4">
              <div>
                <h2 className="font-display font-bold text-[16px] text-[var(--dc-text-primary)]">
                  НАЙЗ НЭМЭХ
                </h2>
                <p className="text-[13.5px] text-[var(--dc-text-secondary)] mt-1">
                  Найзынхаа хэрэглэгчийн нэрээр (жишээ нь <code className="font-mono text-[12.5px] px-1 py-0.5 rounded bg-[var(--dc-sidebar)]">zolboo_ts</code>) хүсэлт илгээгээрэй.
                </p>
              </div>
              <form
                onSubmit={handleAddSubmit}
                className="flex items-center gap-2 p-2 pl-3.5 rounded-lg bg-[var(--dc-rail)] border border-[var(--dc-divider)] focus-within:border-[var(--dc-blurple)] transition-colors"
              >
                <input
                  type="text"
                  value={addInput}
                  onChange={(e) => {
                    setAddInput(e.target.value);
                    setAddFeedback(null);
                  }}
                  placeholder="Хэрэглэгчийн нэр оруулах (ж.нь: zolboo_ts)"
                  className="flex-1 bg-transparent text-[14.5px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] outline-none min-w-0"
                />
                <button
                  type="submit"
                  disabled={!addInput.trim()}
                  className="px-4 py-2 rounded-[4px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] disabled:opacity-45 text-white text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  Хүсэлт илгээх
                </button>
              </form>
              {addFeedback && (
                <p
                  className={`text-[13px] font-medium ${
                    addFeedback.ok ? 'text-[var(--dc-green)]' : 'text-[var(--dc-red)]'
                  }`}
                >
                  {addFeedback.message}
                </p>
              )}

              <div className="pt-4 border-t border-[var(--dc-divider)]">
                <div className="text-[11.5px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] mb-2">
                  САНАЛ БОЛГОХ ГИШҮҮД
                </div>
                <div className="space-y-1">
                  {Object.values(users)
                    .filter(
                      (u) =>
                        !u.isCurrentUser &&
                        !u.isBot &&
                        !friendIds.includes(u.id) &&
                        !friendRequests.some((r) => r.userId === u.id),
                    )
                    .map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg hover:bg-[var(--dc-hover)] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar user={u} size="sm" showStatus cutoutColor="var(--dc-chat)" />
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[var(--dc-text-primary)] truncate">
                              {u.displayName}
                            </div>
                            <div className="text-[12px] text-[var(--dc-text-muted)] font-mono truncate">
                              @{u.username}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void onSendFriendRequest(u.username).then(setAddFeedback);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[var(--dc-sidebar)] hover:bg-[var(--dc-blurple)] text-[var(--dc-text-primary)] hover:text-white text-[12.5px] font-medium transition-colors shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Нэмэх
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : tab === 'pending' ? (
            <div>
              <h2 className="text-[11.5px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] pb-3 border-b border-[var(--dc-divider)] tabular-nums">
                ХҮЛЭЭГДЭЖ БУЙ — {friendRequests.length}
              </h2>
              {friendRequests.length === 0 ? (
                <div className="py-16 text-center text-[var(--dc-text-muted)] text-[14px]">
                  <UserCheck className="w-10 h-10 mx-auto mb-3 opacity-45" />
                  <p>Хүлээгдэж буй найзын хүсэлт алга байна.</p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--dc-divider)]">
                  {friendRequests.map((req) => {
                    const user = users[req.userId];
                    if (!user) return null;
                    return (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-lg hover:bg-[var(--dc-hover)] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={(e) => onUserClick(user, e)}
                          className="flex items-center gap-3 min-w-0 text-left"
                        >
                          <UserAvatar user={user} size="md" showStatus cutoutColor="var(--dc-chat)" />
                          <div className="min-w-0">
                            <div className="text-[15px] font-semibold text-[var(--dc-text-primary)] truncate">
                              {user.displayName}
                            </div>
                            <div className="text-[12.5px] text-[var(--dc-text-muted)]">
                              {req.direction === 'incoming'
                                ? 'Ирсэн хүсэлт'
                                : 'Илгээсэн хүсэлт'}{' '}
                              · {req.createdAt}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          {req.direction === 'incoming' && (
                            <button
                              type="button"
                              onClick={() => onAcceptRequest(req.id)}
                              title="Зөвшөөрөх"
                              aria-label="Зөвшөөрөх"
                              className="w-9 h-9 rounded-full bg-[var(--dc-sidebar)] hover:bg-[var(--dc-green)] text-[var(--dc-icon)] hover:text-white flex items-center justify-center transition-colors"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeclineRequest(req.id)}
                            title={req.direction === 'incoming' ? 'Татгалзах' : 'Цуцлах'}
                            aria-label="Татгалзах"
                            className="w-9 h-9 rounded-full bg-[var(--dc-sidebar)] hover:bg-[var(--dc-red)] text-[var(--dc-icon)] hover:text-white flex items-center justify-center transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              {/* Search Box */}
              <div className="relative mb-5">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Хайх"
                  className="w-full h-9 pl-3 pr-9 rounded-[5px] bg-[var(--dc-rail)] text-[14px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] outline-none border border-transparent focus:border-[var(--dc-blurple)]/50"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <Search className="w-4 h-4 text-[var(--dc-text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
              </div>

              <h2 className="text-[11.5px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] pb-2.5 border-b border-[var(--dc-divider)] tabular-nums">
                {tab === 'online' ? 'ОНЛАЙН' : 'БҮХ НАЙЗУУД'} — {displayedFriends.length}
              </h2>

              {displayedFriends.length === 0 ? (
                <div className="py-16 text-center text-[var(--dc-text-muted)] text-[14px]">
                  <p>Хайлтад тохирох найз олдсонгүй.</p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--dc-divider)]">
                  {displayedFriends.map((user) => (
                    <div
                      key={user.id}
                      className="group flex items-center justify-between gap-3 py-2.5 px-2.5 -mx-2.5 rounded-lg hover:bg-[var(--dc-hover)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onStartDm(user.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <UserAvatar
                          user={user}
                          size="sm"
                          showStatus
                          cutoutColor="var(--dc-chat)"
                        />
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-display font-semibold text-[15px] text-[var(--dc-text-primary)] truncate">
                              {user.displayName}
                            </span>
                            <span className="opacity-0 group-hover:opacity-100 text-[12px] text-[var(--dc-text-muted)] font-mono transition-opacity">
                              @{user.username}
                            </span>
                          </div>
                          <div className="text-[12.5px] text-[var(--dc-text-muted)] truncate">
                            {user.activity || user.customStatus || statusLabel(user.status)}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onStartDm(user.id)}
                          title="Зурвас бичих"
                          aria-label={`${user.displayName} рүү зурвас бичих`}
                          className="w-9 h-9 rounded-full bg-[var(--dc-sidebar)] hover:bg-[var(--dc-elevated)] text-[var(--dc-icon)] hover:text-[var(--dc-text-primary)] flex items-center justify-center transition-colors"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartCall(user.id)}
                          title="Дуут дуудлага"
                          aria-label={`${user.displayName} руу залгах`}
                          className="w-9 h-9 rounded-full bg-[var(--dc-sidebar)] hover:bg-[var(--dc-elevated)] text-[var(--dc-icon)] hover:text-[var(--dc-text-primary)] flex items-center justify-center transition-colors"
                        >
                          <PhoneCall className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Active Now */}
        <aside className="hidden xl:block w-[320px] shrink-0 border-l border-[var(--dc-divider)] p-4 overflow-y-auto dc-scroll-thin">
          <h2 className="font-display font-bold text-[18px] text-[var(--dc-text-primary)] mb-4">
            Одоо идэвхтэй
          </h2>
          {activeFriends.length === 0 ? (
            <div className="text-center py-8 px-4 rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)]">
              <div className="font-semibold text-[14px] text-[var(--dc-text-primary)]">
                Одоогоор нам гүм байна...
              </div>
              <p className="text-[12.5px] text-[var(--dc-text-muted)] mt-1">
                Найзууд тань тоглоом тоглох эсвэл дуут сувагт ормогц энд харагдана.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeFriends.slice(0, 5).map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => onStartDm(user.id)}
                  className="w-full p-3.5 rounded-lg bg-[var(--dc-sidebar)] hover:bg-[var(--dc-hover)] border border-[var(--dc-divider)] text-left transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      user={user}
                      size="sm"
                      showStatus
                      cutoutColor="var(--dc-sidebar)"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[14px] text-[var(--dc-text-primary)] truncate">
                        {user.displayName}
                      </div>
                      <div className="text-[12px] text-[var(--dc-text-muted)] truncate">
                        {user.activity}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
