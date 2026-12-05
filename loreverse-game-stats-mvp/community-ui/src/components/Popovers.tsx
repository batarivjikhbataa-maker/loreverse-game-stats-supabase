import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Pin,
  Search,
  SendHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { EMOJI_CATEGORIES, STICKERS } from '../data/seed';
import type { ChatMessage, UserProfile, UserStatus } from '../types';
import { formatMessageTimestamp, statusLabel } from '../utils/format';
import type { SoundboardKey } from '../utils/sounds';
import { AppTag, StatusIndicator, UserAvatar } from './UserAvatar';

function clampPosition(x: number, y: number, width: number, height: number) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  return {
    left: Math.max(12, Math.min(x, vw - width - 12)),
    top: Math.max(12, Math.min(y, vh - height - 12)),
  };
}

function useOutsideClose(ref: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, onClose]);
}

/* ---------------- User Profile Popout Card ---------------- */
export const UserProfilePopout: React.FC<{
  user: UserProfile;
  isCurrentUser: boolean;
  anchor: { x: number; y: number };
  note: string;
  onSaveNote: (userId: string, note: string) => void;
  onQuickDm: (userId: string, text: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}> = ({
  user,
  isCurrentUser,
  anchor,
  note,
  onSaveNote,
  onQuickDm,
  onOpenSettings,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [dmText, setDmText] = useState('');
  const [copied, setCopied] = useState(false);
  useOutsideClose(ref, onClose);

  const pos = clampPosition(anchor.x, anchor.y, 310, 420);

  return (
    <div
      ref={ref}
      className="fixed z-50 w-[310px] rounded-xl overflow-hidden bg-[var(--dc-panel)] border border-[var(--dc-divider)] dc-pop-in"
      style={{ left: pos.left, top: pos.top, boxShadow: 'var(--dc-popout-shadow)' }}
    >
      {/* Banner */}
      <div className="h-16 relative" style={{ backgroundColor: user.bannerColor }} />

      {/* Avatar */}
      <div className="px-4 pb-4">
        <div className="-mt-9 mb-2.5 flex items-end justify-between">
          <div className="rounded-full p-1 bg-[var(--dc-panel)]">
            <UserAvatar
              user={user}
              size="lg"
              showStatus
              cutoutColor="var(--dc-panel)"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(`@${user.username}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] bg-[var(--dc-sidebar)] hover:bg-[var(--dc-hover)] text-[11.5px] text-[var(--dc-text-secondary)] transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-[var(--dc-green)]" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Хуулсан' : `@${user.username}`}
          </button>
        </div>

        <div className="rounded-lg bg-[var(--dc-elevated)]/85 border border-[var(--dc-divider)] p-3 space-y-3">
          <div>
            <div className="font-display font-bold text-[17px] text-[var(--dc-text-primary)] leading-tight flex items-center">
              <span>{user.displayName}</span>
              {user.isBot && <AppTag />}
            </div>
            <div className="text-[12px] text-[var(--dc-text-muted)] mt-0.5 flex items-center gap-1.5">
              <span>{user.username}</span>
              <span aria-hidden="true">·</span>
              <span>{statusLabel(user.status)}</span>
            </div>
            {user.customStatus && (
              <p className="text-[12.5px] text-[var(--dc-text-normal)] mt-1.5">
                {user.customStatus}
              </p>
            )}
          </div>

          <div className="h-px bg-[var(--dc-divider)]" />

          <div>
            <div className="text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] mb-1">
              ТУХАЙ
            </div>
            <p className="text-[12.5px] text-[var(--dc-text-normal)] leading-relaxed">
              {user.bio}
            </p>
          </div>

          <div className="flex items-center justify-between text-[12px]">
            <span className="text-[var(--dc-text-muted)] font-semibold">Гишүүн болсон</span>
            <span className="text-[var(--dc-text-normal)] tabular-nums">{user.joinedAt}</span>
          </div>

          {user.roles.length > 0 && (
            <div>
              <div className="text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] mb-1.5">
                ҮҮРЭГ
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11.5px] text-[var(--dc-text-normal)]">
                {user.roles.map((r) => (
                  <span
                    key={r.name}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[var(--dc-sidebar)] border border-[var(--dc-divider)]"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: r.color }}
                    />
                    {r.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] mb-1">
              ТЭМДЭГЛЭЛ
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => onSaveNote(user.id, e.target.value)}
              placeholder="Тэмдэглэл нэмэх..."
              className="w-full px-2 py-1 rounded-[4px] bg-transparent hover:bg-[var(--dc-sidebar)] focus:bg-[var(--dc-input)] text-[12px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] outline-none transition-colors"
            />
          </div>

          {isCurrentUser ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="w-full py-1.5 rounded-[4px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] text-white text-[12.5px] font-semibold transition-colors"
            >
              Профайл засах
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!dmText.trim()) return;
                onQuickDm(user.id, dmText.trim());
                setDmText('');
                onClose();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] bg-[var(--dc-input)] border border-[var(--dc-divider)] focus-within:border-[var(--dc-blurple)]"
            >
              <input
                type="text"
                value={dmText}
                onChange={(e) => setDmText(e.target.value)}
                placeholder={`@${user.displayName} рүү зурвас...`}
                className="flex-1 bg-transparent text-[12.5px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] outline-none min-w-0"
              />
              {dmText.trim() && (
                <button type="submit" className="text-[var(--dc-blurple)]">
                  <SendHorizontal className="w-3.5 h-3.5" />
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- Status Selector Popover ---------------- */
export const StatusPopover: React.FC<{
  currentUser: UserProfile;
  anchor: { x: number; y: number };
  onChangeStatus: (status: UserStatus) => void;
  onChangeCustomStatus: (text: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}> = ({
  currentUser,
  anchor,
  onChangeStatus,
  onChangeCustomStatus,
  onOpenSettings,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [custom, setCustom] = useState(currentUser.customStatus ?? '');
  useOutsideClose(ref, onClose);

  const pos = clampPosition(anchor.x, anchor.y - 310, 260, 300);

  const statuses: Array<{ id: UserStatus; label: string; desc?: string }> = [
    { id: 'online', label: 'Онлайн' },
    { id: 'idle', label: 'Түр эзгүй' },
    { id: 'dnd', label: 'Бүү саад бол', desc: 'Мэдэгдэл дуугүй болно' },
    { id: 'offline', label: 'Нууцлагдсан', desc: 'Офлайн харагдана' },
  ];

  return (
    <div
      ref={ref}
      className="fixed z-50 w-[260px] rounded-xl bg-[var(--dc-elevated)] border border-[var(--dc-divider)] p-2.5 space-y-2 dc-pop-in"
      style={{ left: pos.left, top: pos.top, boxShadow: 'var(--dc-popout-shadow)' }}
    >
      <div className="flex items-center gap-2.5 px-1.5 py-1">
        <UserAvatar user={currentUser} size="sm" showStatus cutoutColor="var(--dc-elevated)" />
        <div className="min-w-0">
          <div className="font-display font-bold text-[14px] text-[var(--dc-text-primary)] truncate">
            {currentUser.displayName}
          </div>
          <div className="text-[11.5px] text-[var(--dc-text-muted)] font-mono truncate">
            @{currentUser.username}
          </div>
        </div>
      </div>

      <div className="h-px bg-[var(--dc-divider)]" />

      <div className="space-y-0.5">
        {statuses.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              onChangeStatus(s.id);
              onClose();
            }}
            className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[5px] text-left transition-colors ${
              currentUser.status === s.id
                ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)]'
                : 'text-[var(--dc-text-normal)] hover:bg-[var(--dc-hover)]'
            }`}
          >
            <StatusIndicator status={s.id} size="sm" cutoutColor="var(--dc-elevated)" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium leading-tight">{s.label}</div>
              {s.desc && (
                <div className="text-[11px] text-[var(--dc-text-muted)] leading-tight">
                  {s.desc}
                </div>
              )}
            </div>
            {currentUser.status === s.id && (
              <Check className="w-3.5 h-3.5 text-[var(--dc-blurple)] shrink-0" />
            )}
          </button>
        ))}
      </div>

      <div className="h-px bg-[var(--dc-divider)]" />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onChangeCustomStatus(custom.trim());
          onClose();
        }}
        className="space-y-1.5"
      >
        <input
          type="text"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Төлөв бичих..."
          maxLength={60}
          className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--dc-input)] text-[12.5px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] outline-none"
        />
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="px-2 py-1 rounded-[4px] text-[12px] text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)]"
          >
            Тохиргоо
          </button>
          <button
            type="submit"
            className="px-2.5 py-1 rounded-[4px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] text-white text-[12px] font-semibold"
          >
            Хадгалах
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- Emoji Picker Popover ---------------- */
export const EmojiPickerPopover: React.FC<{
  anchor: { x: number; y: number };
  onSelect: (emoji: string) => void;
  onClose: () => void;
}> = ({ anchor, onSelect, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [catIndex, setCatIndex] = useState(0);
  useOutsideClose(ref, onClose);

  const pos = clampPosition(anchor.x - 260, anchor.y - 290, 296, 276);

  return (
    <div
      ref={ref}
      className="fixed z-50 w-[296px] rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] p-2.5 dc-pop-in"
      style={{ left: pos.left, top: pos.top, boxShadow: 'var(--dc-popout-shadow)' }}
    >
      <div className="flex items-center gap-1 pb-2 mb-2 border-b border-[var(--dc-divider)] overflow-x-auto dc-scroll-subtle">
        {EMOJI_CATEGORIES.map((c, idx) => (
          <button
            key={c.label}
            type="button"
            onClick={() => setCatIndex(idx)}
            className={`px-2 py-1 rounded-[4px] text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              idx === catIndex
                ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)]'
                : 'text-[var(--dc-text-muted)] hover:text-[var(--dc-text-normal)]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-8 gap-1 max-h-[195px] overflow-y-auto dc-scroll-thin">
        {EMOJI_CATEGORIES[catIndex].emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              onSelect(emoji);
              onClose();
            }}
            className="w-8 h-8 rounded-[5px] hover:bg-[var(--dc-hover)] flex items-center justify-center text-[18px] transition-transform hover:scale-110"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------------- Sticker Picker Popover ---------------- */
export const StickerPickerPopover: React.FC<{
  anchor: { x: number; y: number };
  onSelect: (stickerId: string) => void;
  onClose: () => void;
}> = ({ anchor, onSelect, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClose(ref, onClose);
  const pos = clampPosition(anchor.x - 270, anchor.y - 310, 310, 290);

  return (
    <div
      ref={ref}
      className="fixed z-50 w-[310px] rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] p-3 dc-pop-in"
      style={{ left: pos.left, top: pos.top, boxShadow: 'var(--dc-popout-shadow)' }}
    >
      <div className="text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] mb-2">
        СТИКЕРҮҮД
      </div>
      <div className="grid grid-cols-2 gap-2">
        {STICKERS.map((stk) => (
          <button
            key={stk.id}
            type="button"
            onClick={() => {
              onSelect(stk.id);
              onClose();
            }}
            className="p-2.5 rounded-lg text-left text-white border border-white/10 hover:brightness-110 active:scale-95 transition-all"
            style={{ background: `linear-gradient(145deg, ${stk.bg}, ${stk.accent}55)` }}
          >
            <div className="text-xl leading-none">{stk.emoji}</div>
            <div className="font-display font-bold text-[12.5px] mt-1 leading-tight">
              {stk.label}
            </div>
            <div className="text-[10.5px] text-white/80 truncate">{stk.subtitle}</div>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------------- Soundboard Popover ---------------- */
export const SoundboardPopover: React.FC<{
  anchor: { x: number; y: number };
  onPlay: (key: SoundboardKey, label: string) => void;
  onClose: () => void;
}> = ({ anchor, onPlay, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClose(ref, onClose);
  const pos = clampPosition(anchor.x, anchor.y - 210, 260, 195);

  const items: Array<{ key: SoundboardKey; label: string; emoji: string }> = [
    { key: 'gg', label: 'Сайн тоглолоо!', emoji: '🏆' },
    { key: 'chime', label: 'Хонх', emoji: '🔔' },
    { key: 'drum', label: 'Бөмбөр', emoji: '🥁' },
    { key: 'spark', label: 'Амжилт', emoji: '✨' },
    { key: 'bonk', label: 'Бонк', emoji: '💥' },
    { key: 'horn', label: 'Дохио', emoji: '📣' },
  ];

  return (
    <div
      ref={ref}
      className="fixed z-50 w-[260px] rounded-lg bg-[var(--dc-elevated)] border border-[var(--dc-divider)] p-3 dc-pop-in"
      style={{ left: pos.left, top: pos.top, boxShadow: 'var(--dc-popout-shadow)' }}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)] mb-2">
        <Volume2 className="w-3.5 h-3.5" />
        ДУУНЫ САМБАР
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            onClick={() => onPlay(it.key, it.label)}
            className="flex items-center gap-2 px-2.5 py-2 rounded-md bg-[var(--dc-sidebar)] hover:bg-[var(--dc-blurple)] text-[var(--dc-text-primary)] hover:text-white text-[13px] font-medium transition-colors active:scale-95"
          >
            <span>{it.emoji}</span>
            <span>{it.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------------- Pinned Messages Popover ---------------- */
export const PinnedMessagesPopover: React.FC<{
  messages: ChatMessage[];
  users: Record<string, UserProfile>;
  onJump: (msgId: string) => void;
  onUnpin: (msgId: string) => void;
  onClose: () => void;
}> = ({ messages, users, onJump, onUnpin, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClose(ref, onClose);

  return (
    <div
      ref={ref}
      className="fixed top-14 right-4 sm:right-20 z-40 w-[340px] sm:w-[400px] max-h-[70vh] rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] flex flex-col overflow-hidden dc-pop-in"
      style={{ boxShadow: 'var(--dc-popout-shadow)' }}
    >
      <div className="px-4 py-3 bg-[var(--dc-panel)] border-b border-[var(--dc-divider)] flex items-center justify-between">
        <div className="flex items-center gap-2 font-display font-bold text-[15px] text-[var(--dc-text-primary)]">
          <Pin className="w-4 h-4 text-[var(--dc-amber)]" />
          Зүүсэн зурвасууд ({messages.length})
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3 overflow-y-auto dc-scroll space-y-2.5">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--dc-text-muted)]">
            Энэ сувагт зүүсэн зурвас хараахан алга байна.
          </p>
        ) : (
          messages.map((m) => {
            const author = users[m.authorId];
            if (!author) return null;
            return (
              <div
                key={m.id}
                className="p-3 rounded-lg bg-[var(--dc-chat)] border border-[var(--dc-divider)] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar user={author} size="xs" />
                    <span className="font-semibold text-[13px] text-[var(--dc-text-primary)] truncate">
                      {author.displayName}
                    </span>
                    <span className="text-[11px] text-[var(--dc-text-muted)] tabular-nums shrink-0">
                      {formatMessageTimestamp(m.timestamp)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onJump(m.id);
                        onClose();
                      }}
                      className="px-2 py-0.5 rounded bg-[var(--dc-sidebar)] hover:bg-[var(--dc-blurple)] text-[11px] text-[var(--dc-text-normal)] hover:text-white transition-colors"
                    >
                      Очих
                    </button>
                    <button
                      type="button"
                      onClick={() => onUnpin(m.id)}
                      title="Зүүлт авах"
                      className="p-1 text-[var(--dc-text-muted)] hover:text-[var(--dc-red)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[13px] text-[var(--dc-text-normal)] line-clamp-3 break-words">
                  {m.content || 'Хавсралт зураг'}
                </p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ---------------- Inbox Mentions Popover ---------------- */
export const InboxPopover: React.FC<{
  items: Array<{ message: ChatMessage; channelLabel: string; serverId?: string; isDm?: boolean }>;
  users: Record<string, UserProfile>;
  onNavigate: (item: { message: ChatMessage; serverId?: string; isDm?: boolean }) => void;
  onClose: () => void;
}> = ({ items, users, onNavigate, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClose(ref, onClose);

  return (
    <div
      ref={ref}
      className="fixed top-14 right-4 z-40 w-[340px] sm:w-[400px] max-h-[70vh] rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] flex flex-col overflow-hidden dc-pop-in"
      style={{ boxShadow: 'var(--dc-popout-shadow)' }}
    >
      <div className="px-4 py-3 bg-[var(--dc-panel)] border-b border-[var(--dc-divider)] flex items-center justify-between">
        <div className="font-display font-bold text-[15px] text-[var(--dc-text-primary)]">
          Ирсэн дурдалтууд ({items.length})
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3 overflow-y-auto dc-scroll space-y-2.5">
        {items.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--dc-text-muted)]">
            Танд шинэ дурдалт алга байна.
          </p>
        ) : (
          items.map((it) => {
            const author = users[it.message.authorId];
            if (!author) return null;
            return (
              <button
                key={it.message.id}
                type="button"
                onClick={() => {
                  onNavigate(it);
                  onClose();
                }}
                className="w-full text-left p-3 rounded-lg bg-[var(--dc-chat)] hover:bg-[var(--dc-hover)] border border-[var(--dc-divider)] space-y-1 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] text-[var(--dc-text-muted)]">
                  <span className="font-semibold text-[var(--dc-text-secondary)]">
                    {it.channelLabel}
                  </span>
                  <span className="tabular-nums">{formatMessageTimestamp(it.message.timestamp)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <UserAvatar user={author} size="xs" />
                  <span className="font-semibold text-[13px] text-[var(--dc-text-primary)]">
                    {author.displayName}
                  </span>
                </div>
                <p className="text-[12.5px] text-[var(--dc-text-normal)] line-clamp-2 break-words">
                  {it.message.content}
                </p>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ---------------- Search Results Drawer ---------------- */
export const SearchDrawer: React.FC<{
  query: string;
  results: ChatMessage[];
  users: Record<string, UserProfile>;
  onJump: (msgId: string) => void;
  onClose: () => void;
}> = ({ query, results, users, onJump, onClose }) => {
  return (
    <aside className="w-[300px] sm:w-[340px] shrink-0 h-full bg-[var(--dc-sidebar)] border-l border-[var(--dc-border)] flex flex-col min-h-0">
      <div className="px-4 py-3 bg-[var(--dc-panel)] border-b border-[var(--dc-divider)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--dc-text-primary)] tabular-nums truncate">
          <Search className="w-4 h-4 text-[var(--dc-text-muted)] shrink-0" />
          <span>{results.length} илэрц</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto dc-scroll p-3 space-y-2">
        {results.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-[var(--dc-text-muted)]">
            “{query}” түлхүүр үгтэй зурвас олдсонгүй.
          </p>
        ) : (
          results.map((m) => {
            const author = users[m.authorId];
            if (!author) return null;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onJump(m.id)}
                className="w-full text-left p-3 rounded-lg bg-[var(--dc-chat)] hover:bg-[var(--dc-hover)] border border-[var(--dc-divider)] space-y-1 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <UserAvatar user={author} size="xs" />
                    <span className="text-[13px] font-semibold text-[var(--dc-text-primary)] truncate">
                      {author.displayName}
                    </span>
                  </div>
                  <span className="text-[10.5px] text-[var(--dc-text-muted)] tabular-nums shrink-0">
                    {formatMessageTimestamp(m.timestamp)}
                  </span>
                </div>
                <p className="text-[12.5px] text-[var(--dc-text-normal)] line-clamp-3 break-words">
                  {m.content}
                </p>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
