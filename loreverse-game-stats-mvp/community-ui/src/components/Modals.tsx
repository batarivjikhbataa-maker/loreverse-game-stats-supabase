import React, { useEffect, useState } from 'react';
import {
  AtSign,
  Check,
  Copy,
  Crown,
  Hash,
  ImagePlus,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  ChannelType,
  MessageDensity,
  Server,
  ThemeMode,
  UserProfile,
} from '../types';
import { UserAvatar } from './UserAvatar';

/* Shared backdrop wrapper */
const ModalFrame: React.FC<{
  onClose: () => void;
  maxWidth?: string;
  inline?: boolean;
  children: React.ReactNode;
}> = ({ onClose, maxWidth = 'max-w-[440px]', inline = false, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (inline) return <div className="w-full rounded-xl bg-[var(--dc-modal)] border border-[var(--dc-divider)] overflow-hidden">{children}</div>;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} rounded-xl bg-[var(--dc-modal)] border border-[var(--dc-divider)] overflow-hidden shadow-2xl dc-pop-in`}
      >
        {children}
      </div>
    </div>
  );
};

/* ---------------- Create Server Modal ---------------- */
const SERVER_COLORS = [
  { bg: '#5865f2', accent: '#8ea1ff' },
  { bg: '#23a55a', accent: '#6ee7a8' },
  { bg: '#d94645', accent: '#fca5a5' },
  { bg: '#be3a6d', accent: '#f9a8d4' },
  { bg: '#d97706', accent: '#fcd34d' },
  { bg: '#0284c7', accent: '#7dd3fc' },
  { bg: '#6d28d9', accent: '#c4b5fd' },
];

export const CreateServerModal: React.FC<{
  onCreate: (name: string, color: { bg: string; accent: string }, desc: string, iconFile?: File, bannerFile?: File) => Promise<void>;
  onClose: () => void;
}> = ({ onCreate, onClose }) => {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [colorIdx, setColorIdx] = useState(0);
  const [iconFile, setIconFile] = useState<File>();
  const [bannerFile, setBannerFile] = useState<File>();
  const [iconPreview, setIconPreview] = useState('');
  const [bannerPreview, setBannerPreview] = useState('');
  const [creating, setCreating] = useState(false);
  const [submitError, setSubmitError] = useState('');
  useEffect(() => {
    if (!iconFile) { setIconPreview(''); return; }
    const url = URL.createObjectURL(iconFile); setIconPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [iconFile]);
  useEffect(() => {
    if (!bannerFile) { setBannerPreview(''); return; }
    const url = URL.createObjectURL(bannerFile); setBannerPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [bannerFile]);

  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'MN';

  return (
    <ModalFrame onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          if (creating) return;
          setCreating(true); setSubmitError('');
          try {
            await onCreate(name.trim(), SERVER_COLORS[colorIdx], desc.trim(), iconFile, bannerFile);
            onClose();
          } catch (error) {
            setSubmitError(error instanceof Error ? error.message : 'Сервер үүсгэж чадсангүй.');
          } finally { setCreating(false); }
        }}
      >
        <div className="p-6 text-center relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Хаах"
            className="absolute top-4 right-4 text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
          <h2 className="font-display font-extrabold text-[22px] text-[var(--dc-text-primary)]">
            Шинэ сервер үүсгэх
          </h2>
          <p className="text-[13.5px] text-[var(--dc-text-secondary)] mt-1">
            Найзууд болон багийнхантайгаа ярилцах өөрийн орон зайг бүтээгээрэй.
          </p>

          <div className="my-5 flex flex-col items-center gap-3">
            <div
              className="w-18 h-18 rounded-[22px] flex items-center justify-center font-display font-extrabold text-2xl text-white shadow-md"
              style={{
                background: `linear-gradient(145deg, ${SERVER_COLORS[colorIdx].bg}, ${SERVER_COLORS[colorIdx].accent})`,
              }}
            >
              {initials}
            </div>
            <div className="flex items-center gap-2">
              {SERVER_COLORS.map((c, idx) => (
                <button
                  key={c.bg}
                  type="button"
                  onClick={() => setColorIdx(idx)}
                  aria-label={`Өнгө ${idx + 1}`}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    idx === colorIdx ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.bg }}
                />
              ))}
            </div>
            <div className="w-full grid grid-cols-2 gap-3 text-left">
              <label className="cursor-pointer rounded-lg border border-[var(--dc-divider)] bg-[var(--dc-rail)] p-3 hover:border-[var(--dc-blurple)]">
                <span className="flex items-center gap-2 text-xs font-semibold text-[var(--dc-text-primary)]"><ImagePlus className="w-4 h-4" /> Серверийн зураг</span>
                <span className="mt-2 flex h-16 items-center justify-center overflow-hidden rounded-md bg-[var(--dc-chat)] text-[11px] text-[var(--dc-text-muted)]">
                  {iconPreview ? <img src={iconPreview} alt="Серверийн зураг" className="h-full w-full object-cover" /> : 'Зураг сонгох'}
                </span>
                <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setIconFile(e.target.files?.[0])} />
              </label>
              <label className="cursor-pointer rounded-lg border border-[var(--dc-divider)] bg-[var(--dc-rail)] p-3 hover:border-[var(--dc-blurple)]">
                <span className="flex items-center gap-2 text-xs font-semibold text-[var(--dc-text-primary)]"><ImagePlus className="w-4 h-4" /> Серверийн баннер</span>
                <span className="mt-2 flex h-16 items-center justify-center overflow-hidden rounded-md bg-[var(--dc-chat)] text-[11px] text-[var(--dc-text-muted)]">
                  {bannerPreview ? <img src={bannerPreview} alt="Серверийн баннер" className="h-full w-full object-cover" /> : 'Өргөн зураг сонгох'}
                </span>
                <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setBannerFile(e.target.files?.[0])} />
              </label>
            </div>
          </div>

          <div className="space-y-3 text-left">
            <div>
              <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
                СЕРВЕРИЙН НЭР
              </label>
              <input
                type="text"
                autoFocus
                required
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Жишээ: Миний баг"
                className="w-full h-10 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] text-[14px] outline-none border border-transparent focus:border-[var(--dc-blurple)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
                ТАЙЛБАР (ЗААВАЛ БИШ)
              </label>
              <input
                type="text"
                maxLength={100}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Серверийн товч зорилго..."
                className="w-full h-10 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] text-[14px] outline-none border border-transparent focus:border-[var(--dc-blurple)]"
              />
            </div>
          </div>
        </div>

        {submitError && <p role="alert" className="px-6 pb-2 text-xs text-red-400">{submitError}</p>}
        <div className="px-6 py-4 bg-[var(--dc-modal-footer)] flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-[13.5px] font-medium text-[var(--dc-text-secondary)] hover:underline"
          >
            Болих
          </button>
          <button
            type="submit"
            disabled={!name.trim() || creating}
            className="px-5 py-2 rounded-[4px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] disabled:opacity-45 text-white text-[13.5px] font-semibold transition-colors"
          >
            {creating ? 'Үүсгэж байна…' : 'Үүсгэх'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

/* ---------------- Create Channel Modal ---------------- */
export const CreateChannelModal: React.FC<{
  server: Server;
  defaultCategoryId?: string;
  onCreate: (name: string, type: ChannelType, categoryId: string, topic: string) => void;
  onClose: () => void;
}> = ({ server, defaultCategoryId, onCreate, onClose }) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<ChannelType>('text');
  const [topic, setTopic] = useState('');
  const [categoryId, setCategoryId] = useState(
    defaultCategoryId || server.categories[0]?.id || '',
  );

  const normalized =
    type === 'voice'
      ? name.trim()
      : name
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^\p{L}\p{N}_-]/gu, '');

  return (
    <ModalFrame onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!normalized) return;
          onCreate(normalized, type, categoryId, topic.trim());
          onClose();
        }}
      >
        <div className="p-6 space-y-4 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Хаах"
            className="absolute top-4 right-4 text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
          <div>
            <h2 className="font-display font-bold text-[19px] text-[var(--dc-text-primary)]">
              Суваг үүсгэх
            </h2>
            <p className="text-[12.5px] text-[var(--dc-text-muted)] mt-0.5">{server.name}</p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)]">
              СУВГИЙН ТӨРӨЛ
            </div>
            {(
              [
                {
                  id: 'text',
                  label: 'Текст суваг',
                  desc: 'Зурвас, зураг, код, стикер болон санал асуулга илгээх',
                  Icon: Hash,
                },
                {
                  id: 'voice',
                  label: 'Дуут суваг',
                  desc: 'Дуу, видео болон дэлгэц хуваалцан хамт ярилцах',
                  Icon: Volume2,
                },
              ] as const
            ).map(({ id, label, desc, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setType(id)}
                className={`w-full flex items-center gap-3 p-3 rounded-md border text-left transition-colors ${
                  type === id
                    ? 'bg-[var(--dc-active)] border-[var(--dc-blurple)]'
                    : 'bg-[var(--dc-sidebar)] border-transparent hover:bg-[var(--dc-hover)]'
                }`}
              >
                <Icon className="w-5 h-5 text-[var(--dc-text-secondary)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold text-[var(--dc-text-primary)]">
                    {label}
                  </div>
                  <div className="text-[12px] text-[var(--dc-text-muted)]">{desc}</div>
                </div>
                <span
                  className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                    type === id
                      ? 'border-[var(--dc-blurple)] bg-[var(--dc-blurple)]'
                      : 'border-[var(--dc-text-muted)]'
                  }`}
                />
              </button>
            ))}
          </div>

          <div>
            <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
              АНГИЛАЛ
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-10 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] text-[14px] outline-none"
            >
              {server.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
              СУВГИЙН НЭР
            </label>
            <div className="flex items-center gap-2 h-10 px-3 rounded-[4px] bg-[var(--dc-rail)] border border-transparent focus-within:border-[var(--dc-blurple)]">
              {type === 'voice' ? (
                <Volume2 className="w-4 h-4 text-[var(--dc-text-muted)] shrink-0" />
              ) : (
                <Hash className="w-4 h-4 text-[var(--dc-text-muted)] shrink-0" />
              )}
              <input
                type="text"
                autoFocus
                required
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={type === 'voice' ? 'Шинэ өрөө' : 'шинэ-суваг'}
                className="flex-1 bg-transparent text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] text-[14px] outline-none min-w-0"
              />
            </div>
          </div>

          {type !== 'voice' && (
            <div>
              <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
                ТАЙЛБАР (ЗААВАЛ БИШ)
              </label>
              <input
                type="text"
                maxLength={120}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Энэ сувгаар юу ярилцах вэ?"
                className="w-full h-9 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] text-[13.5px] outline-none"
              />
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[var(--dc-modal-footer)] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-[13.5px] font-medium text-[var(--dc-text-secondary)] hover:underline"
          >
            Болих
          </button>
          <button
            type="submit"
            disabled={!normalized}
            className="px-5 py-2 rounded-[4px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] disabled:opacity-45 text-white text-[13.5px] font-semibold transition-colors"
          >
            Суваг үүсгэх
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

/* ---------------- Invite Modal ---------------- */
export const InviteModal: React.FC<{
  server: Server;
  friends: UserProfile[];
  onClose: () => void;
}> = ({ server, friends, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [invited, setInvited] = useState<string[]>([]);
  const inviteUrl = `https://${server.inviteCode}`;

  return (
    <ModalFrame onClose={onClose}>
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-[16px] text-[var(--dc-text-primary)] truncate">
            {server.name} серверт найз урих
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="max-h-52 overflow-y-auto dc-scroll-thin space-y-1">
          {friends.slice(0, 6).map((f) => {
            const sent = invited.includes(f.id);
            return (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[5px] hover:bg-[var(--dc-hover)]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar user={f} size="sm" showStatus cutoutColor="var(--dc-modal)" />
                  <span className="text-[14px] font-medium text-[var(--dc-text-primary)] truncate">
                    {f.displayName}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={sent}
                  onClick={() => setInvited((p) => [...p, f.id])}
                  className={`px-3 py-1 rounded-[4px] text-[12.5px] font-medium border transition-colors ${
                    sent
                      ? 'border-transparent text-[var(--dc-green)]'
                      : 'border-[var(--dc-green)] text-[var(--dc-green)] hover:bg-[var(--dc-green)] hover:text-white'
                  }`}
                >
                  {sent ? 'Илгээсэн' : 'Урих'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[var(--dc-divider)]">
          <div className="text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
            ЭСВЭЛ УРИЛГЫН ХОЛБООС ХУУЛАХ
          </div>
          <div className="flex items-center gap-2 p-1 pl-3 rounded-[4px] bg-[var(--dc-rail)] border border-[var(--dc-divider)]">
            <span className="flex-1 text-[13px] font-mono text-[var(--dc-text-primary)] truncate select-all">
              {inviteUrl}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(inviteUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className={`px-3.5 py-1.5 rounded-[3px] text-[12.5px] font-semibold text-white inline-flex items-center gap-1 transition-colors shrink-0 ${
                copied
                  ? 'bg-[var(--dc-green)]'
                  : 'bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)]'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Хуулсан' : 'Хуулах'}
            </button>
          </div>
        </div>
      </div>
    </ModalFrame>
  );
};

/* ---------------- Create Poll Modal ---------------- */
export const CreatePollModal: React.FC<{
  onCreate: (question: string, options: string[]) => void;
  onClose: () => void;
}> = ({ onCreate, onClose }) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);

  const validOptions = options.map((o) => o.trim()).filter(Boolean);

  return (
    <ModalFrame onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!question.trim() || validOptions.length < 2) return;
          onCreate(question.trim(), validOptions);
          onClose();
        }}
      >
        <div className="p-6 space-y-4 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
          <h2 className="font-display font-bold text-[19px] text-[var(--dc-text-primary)]">
            Санал асуулга үүсгэх
          </h2>
          <div>
            <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
              АСУУЛТ
            </label>
            <input
              type="text"
              autoFocus
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Жишээ: Орой ямар тоглоом тоглох вэ?"
              className="w-full h-10 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] text-[14px] outline-none border border-transparent focus:border-[var(--dc-blurple)]"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)]">
              ХАРИУЛТУУД
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  required={idx < 2}
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Сонголт ${idx + 1}`}
                  className="flex-1 h-9 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] text-[13.5px] outline-none"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-[var(--dc-text-muted)] hover:text-[var(--dc-red)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 5 && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#00a8fc] hover:underline pt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Сонголт нэмэх
              </button>
            )}
          </div>
        </div>
        <div className="px-6 py-4 bg-[var(--dc-modal-footer)] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-[13.5px] font-medium text-[var(--dc-text-secondary)] hover:underline"
          >
            Болих
          </button>
          <button
            type="submit"
            disabled={!question.trim() || validOptions.length < 2}
            className="px-5 py-2 rounded-[4px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] disabled:opacity-45 text-white text-[13.5px] font-semibold transition-colors"
          >
            Нийтлэх
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

/* ---------------- Quick Switcher (Ctrl+K) ---------------- */
export const QuickSwitcherModal: React.FC<{
  servers: Server[];
  users: Record<string, UserProfile>;
  onSelectChannel: (serverId: string, channelId: string) => void;
  onSelectDm: (userId: string) => void;
  onClose: () => void;
}> = ({ servers, users, onSelectChannel, onSelectDm, onClose }) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const channelItems = servers.flatMap((s) =>
    s.channels
      .filter((c) => c.type !== 'voice')
      .map((c) => ({
        kind: 'channel' as const,
        id: c.id,
        serverId: s.id,
        label: c.name,
        sub: s.name,
      })),
  );

  const userItems = Object.values(users)
    .filter((u) => !u.isCurrentUser)
    .map((u) => ({
      kind: 'user' as const,
      id: u.id,
      user: u,
      label: u.displayName,
      sub: `@${u.username}`,
    }));

  const matches = [...userItems, ...channelItems]
    .filter((item) => !q || item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q))
    .slice(0, 10);

  return (
    <ModalFrame onClose={onClose} maxWidth="max-w-[540px]">
      <div className="p-4 space-y-3">
        <div className="relative">
          <Search className="w-5 h-5 text-[var(--dc-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Хаашаа очих вэ? Суваг эсвэл хэрэглэгч хайх..."
            className="w-full h-12 pl-11 pr-4 rounded-lg bg-[var(--dc-rail)] text-[16px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] outline-none"
          />
        </div>
        <div className="max-h-72 overflow-y-auto dc-scroll-thin space-y-0.5">
          {matches.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--dc-text-muted)]">
              Илэрц олдсонгүй.
            </p>
          ) : (
            matches.map((item) =>
              item.kind === 'channel' ? (
                <button
                  key={`ch_${item.id}`}
                  type="button"
                  onClick={() => {
                    onSelectChannel(item.serverId, item.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-[var(--dc-hover)] text-left transition-colors"
                >
                  <span className="flex items-center gap-2 text-[14px] font-medium text-[var(--dc-text-primary)]">
                    <Hash className="w-4 h-4 text-[var(--dc-text-muted)]" />
                    {item.label}
                  </span>
                  <span className="text-[12px] text-[var(--dc-text-muted)]">{item.sub}</span>
                </button>
              ) : (
                <button
                  key={`u_${item.id}`}
                  type="button"
                  onClick={() => {
                    onSelectDm(item.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-[var(--dc-hover)] text-left transition-colors"
                >
                  <span className="flex items-center gap-2.5 text-[14px] font-medium text-[var(--dc-text-primary)]">
                    <UserAvatar user={item.user} size="xs" showStatus cutoutColor="var(--dc-modal)" />
                    {item.label}
                  </span>
                  <span className="flex items-center gap-1 text-[12px] text-[var(--dc-text-muted)] font-mono">
                    <AtSign className="w-3 h-3" />
                    {item.user.username}
                  </span>
                </button>
              ),
            )
          )}
        </div>
      </div>
    </ModalFrame>
  );
};

/* ---------------- Image Lightbox ---------------- */
export const ImageLightbox: React.FC<{
  url: string;
  name: string;
  onClose: () => void;
}> = ({ url, name, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Хаах"
        className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
      >
        <X className="w-5 h-5" />
      </button>
      <img
        src={url}
        alt={name}
        referrerPolicy="no-referrer"
        className="max-w-[92vw] max-h-[82vh] rounded-lg object-contain shadow-2xl"
      />
      <div className="mt-3 text-[13px] text-white/75">{name}</div>
    </div>
  );
};

/* ---------------- Full-Screen User Settings ---------------- */
const AVATAR_SWATCHES = [
  { bg: '#5865f2', accent: '#8ea1ff', banner: '#4752c4' },
  { bg: '#23a55a', accent: '#6ee7a8', banner: '#1b6f3d' },
  { bg: '#e0568a', accent: '#f9a8d4', banner: '#9c2d59' },
  { bg: '#d97706', accent: '#fcd34d', banner: '#8c4b04' },
  { bg: '#0ea5e9', accent: '#7dd3fc', banner: '#0a5e85' },
  { bg: '#7c3aed', accent: '#c4b5fd', banner: '#4e2299' },
];

export const UserSettingsModal: React.FC<{
  currentUser: UserProfile;
  settings: AppSettings;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onTestSound: () => void;
  onResetDemo: () => void;
  canManageServer: boolean;
  server?: Server;
  currentUserId?: string;
  onLoadMembers?: (serverId: string) => Promise<ServerAdminMember[]>;
  onSetRole?: (serverId: string, userId: string, role: 'admin' | 'moderator' | 'member') => Promise<void>;
  onOpenAdmin: () => void;
  onClose: () => void;
}> = ({
  currentUser,
  settings,
  onUpdateProfile,
  onUpdateSettings,
  onTestSound,
  onResetDemo,
  canManageServer,
  server,
  currentUserId,
  onLoadMembers,
  onSetRole,
  onOpenAdmin,
  onClose,
}) => {
  const [section, setSection] = useState<'profile' | 'appearance' | 'chat'>('appearance');
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio);
  const [customStatus, setCustomStatus] = useState(currentUser.customStatus ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim() || currentUser.displayName;
    const initials = cleanName
      .split(/[\s-]+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    onUpdateProfile({
      displayName: cleanName,
      initials: initials || 'ТА',
      bio: bio.trim(),
      customStatus: customStatus.trim(),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--dc-chat)] flex flex-col sm:flex-row dc-pop-in">
      {/* Left Nav */}
      <aside className="sm:w-64 md:w-72 bg-[var(--dc-sidebar)] border-b sm:border-b-0 sm:border-r border-[var(--dc-divider)] p-4 sm:py-12 sm:px-5 flex sm:flex-col justify-between sm:justify-start gap-2 shrink-0 overflow-x-auto">
        <div className="flex sm:flex-col gap-1 sm:w-48 sm:ml-auto">
          <div className="hidden sm:block px-2.5 pb-1.5 text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)]">
            ХЭРЭГЛЭГЧИЙН ТОХИРГОО
          </div>
          {(
            [
              { id: 'appearance', label: 'Сувгийн тохиргоо' },
              { id: 'profile', label: 'Профайл ба нэр' },
              { id: 'chat', label: 'Чат ба дуу' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3 py-1.5 rounded-[5px] text-[14px] font-medium text-left whitespace-nowrap transition-colors ${
                section === item.id
                  ? 'bg-[var(--dc-active)] text-[var(--dc-text-primary)] font-semibold'
                  : 'text-[var(--dc-text-secondary)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="sm:hidden px-3 py-1.5 rounded-[5px] bg-[var(--dc-hover)] text-[var(--dc-text-primary)] text-[13px] font-semibold shrink-0"
        >
          Хаах
        </button>
      </aside>

      {/* Right Content */}
      <div className="flex-1 overflow-y-auto dc-scroll p-6 sm:py-12 sm:px-10 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Тохиргоо хаах"
          className="hidden sm:flex fixed top-10 right-10 flex-col items-center gap-1 text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)] transition-colors"
        >
          <span className="w-9 h-9 rounded-full border-2 border-current flex items-center justify-center">
            <X className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-mono">ESC</span>
        </button>

        <div className="max-w-3xl space-y-8">
          {section === 'appearance' && (
            <>
              <div>
                <h2 className="font-display font-bold text-[20px] text-[var(--dc-text-primary)]">
                  Сувгийн тохиргоо
                </h2>
                <p className="text-[13.5px] text-[var(--dc-text-muted)] mt-1">
                  Өнгөний загвар болон зурвасын нягтралыг өөрт эвтэйхнээр тохируулаарай.
                </p>
              </div>

              <div className="space-y-3">
                <div className="text-[11.5px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)]">
                  ӨНГӨНИЙ ЗАГВАР (THEME)
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'dark' as ThemeMode, label: 'Ash (Сонгодог)', bg: '#313338', side: '#2b2d31' },
                      { id: 'onyx' as ThemeMode, label: 'Onyx (Гүн хар)', bg: '#1a1a1f', side: '#111115' },
                      { id: 'light' as ThemeMode, label: 'Цайвар (Light)', bg: '#ffffff', side: '#f2f3f5' },
                    ]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateSettings({ theme: t.id })}
                      className={`p-3 rounded-lg border text-left transition-all ${
                        settings.theme === t.id
                          ? 'border-[var(--dc-blurple)] ring-2 ring-[var(--dc-blurple)]/35'
                          : 'border-[var(--dc-divider)] hover:border-[var(--dc-text-muted)]'
                      }`}
                    >
                      <div className="h-14 rounded-md overflow-hidden flex border border-black/15">
                        <div className="w-1/3 h-full" style={{ backgroundColor: t.side }} />
                        <div className="flex-1 h-full p-2 flex flex-col justify-end gap-1" style={{ backgroundColor: t.bg }}>
                          <div className="h-1.5 w-3/4 rounded bg-[#5865f2]/65" />
                          <div className="h-1.5 w-1/2 rounded bg-gray-400/40" />
                        </div>
                      </div>
                      <div className="text-[13px] font-semibold text-[var(--dc-text-primary)] mt-2">
                        {t.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-[11.5px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)]">
                  ЗУРВАСЫН ХАРАГДАЦ
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      { id: 'cozy' as MessageDensity, label: 'Тухтай (Cozy)', desc: 'Том аватар, сийрэг зайтай' },
                      { id: 'compact' as MessageDensity, label: 'Шахмал (Compact)', desc: 'Дэлгэцэнд олон зурвас багтана' },
                    ]
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onUpdateSettings({ density: d.id })}
                      className={`p-3.5 rounded-lg border text-left transition-colors ${
                        settings.density === d.id
                          ? 'bg-[var(--dc-active)] border-[var(--dc-blurple)]'
                          : 'bg-[var(--dc-sidebar)] border-[var(--dc-divider)] hover:bg-[var(--dc-hover)]'
                      }`}
                    >
                      <div className="text-[14px] font-semibold text-[var(--dc-text-primary)]">
                        {d.label}
                      </div>
                      <div className="text-[12px] text-[var(--dc-text-muted)] mt-0.5">{d.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {section === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-[20px] text-[var(--dc-text-primary)]">
                  Профайл ба нэр
                </h2>
                <p className="text-[13.5px] text-[var(--dc-text-muted)] mt-1">
                  Таны чат дээр харагдах нэр, өнгө болон товч танилцуулга.
                </p>
              </div>

              <div className="flex items-center gap-4 p-4 rounded-xl bg-[var(--dc-sidebar)] border border-[var(--dc-divider)]">
                <UserAvatar user={currentUser} size="lg" showStatus cutoutColor="var(--dc-sidebar)" />
                <div className="space-y-2">
                  <div className="text-[12px] font-semibold text-[var(--dc-text-secondary)]">
                    Аватарын өнгө сонгох
                  </div>
                  <div className="flex items-center gap-2">
                    {AVATAR_SWATCHES.map((sw) => (
                      <button
                        key={sw.bg}
                        type="button"
                        onClick={() =>
                          onUpdateProfile({
                            avatarBg: sw.bg,
                            avatarAccent: sw.accent,
                            bannerColor: sw.banner,
                          })
                        }
                        className={`w-6 h-6 rounded-full transition-transform ${
                          currentUser.avatarBg === sw.bg ? 'ring-2 ring-white scale-110' : ''
                        }`}
                        style={{ backgroundColor: sw.bg }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
                  ХАРАГДАХ НЭР
                </label>
                <input
                  type="text"
                  value={displayName}
                  maxLength={32}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-10 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] text-[14px] outline-none border border-transparent focus:border-[var(--dc-blurple)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
                  ТӨЛӨВ (CUSTOM STATUS)
                </label>
                <input
                  type="text"
                  value={customStatus}
                  maxLength={60}
                  onChange={(e) => setCustomStatus(e.target.value)}
                  className="w-full h-10 px-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] text-[14px] outline-none border border-transparent focus:border-[var(--dc-blurple)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-secondary)] mb-1.5">
                  ӨӨРИЙН ТУХАЙ
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  maxLength={180}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full p-3 rounded-[4px] bg-[var(--dc-rail)] text-[var(--dc-text-primary)] text-[14px] outline-none resize-none border border-transparent focus:border-[var(--dc-blurple)]"
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[4px] bg-[var(--dc-green)] hover:bg-[var(--dc-green-hover)] text-white text-[13.5px] font-semibold transition-colors"
                >
                  Өөрчлөлт хадгалах
                </button>
                {savedNotice && (
                  <span className="text-[13px] text-[var(--dc-green)] font-medium">
                    Хадгалагдлаа!
                  </span>
                )}
              </div>
            </form>
          )}

          {section === 'chat' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-bold text-[20px] text-[var(--dc-text-primary)]">
                  Чат ба дууны тохиргоо
                </h2>
                <p className="text-[13.5px] text-[var(--dc-text-muted)] mt-1">
                  Мэдэгдлийн дуу, автомат хариу болон өгөгдөл удирдах.
                </p>
              </div>

              <div className="space-y-4 divide-y divide-[var(--dc-divider)]">
                <div className="flex items-center justify-between gap-4 pt-1">
                  <div>
                    <div className="text-[14.5px] font-semibold text-[var(--dc-text-primary)]">
                      Системийн дуун эффект
                    </div>
                    <div className="text-[12.5px] text-[var(--dc-text-muted)]">
                      Зурвас илгээх, микрофон хаах, дуут сувагт ороход дуу гаргана
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onTestSound}
                      className="px-2.5 py-1 rounded-[4px] bg-[var(--dc-sidebar)] hover:bg-[var(--dc-hover)] text-[12px] text-[var(--dc-text-secondary)]"
                    >
                      Шалгах
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.soundEnabled}
                      onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                        settings.soundEnabled ? 'bg-[var(--dc-green)]' : 'bg-[#80848e]'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pt-4">
                  <div>
                    <div className="text-[14.5px] font-semibold text-[var(--dc-text-primary)]">
                      Гишүүдийн автомат хариу (Симуляци)
                    </div>
                    <div className="text-[12.5px] text-[var(--dc-text-muted)]">
                      Таны бичсэн зурваст онлайн гишүүд бодит мэт хариу бичнэ
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.autoReplyEnabled}
                    onClick={() =>
                      onUpdateSettings({ autoReplyEnabled: !settings.autoReplyEnabled })
                    }
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      settings.autoReplyEnabled ? 'bg-[var(--dc-green)]' : 'bg-[#80848e]'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                        settings.autoReplyEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 pt-4">
                  <div>
                    <div className="text-[14.5px] font-semibold text-[var(--dc-text-primary)]">
                      Жишээ өгөгдөл сэргээх
                    </div>
                    <div className="text-[12.5px] text-[var(--dc-text-muted)]">
                      Бүх сервер, суваг, зурвасыг анхны төлөвт буцаана
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemo();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--dc-red)] text-[var(--dc-red)] hover:bg-[var(--dc-red)] hover:text-white text-[13px] font-semibold transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Сэргээх
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


export interface ServerAdminMember {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  role: 'owner' | 'admin' | 'moderator' | 'member';
}

export const ServerAdminModal: React.FC<{
  server: Server;
  currentUserId: string;
  onLoadMembers: (serverId: string) => Promise<ServerAdminMember[]>;
  onSetRole: (serverId: string, userId: string, role: 'admin' | 'moderator' | 'member') => Promise<void>;
  onClose: () => void;
  inline?: boolean;
}> = ({ server, currentUserId, onLoadMembers, onSetRole, onClose, inline = false }) => {
  const [members, setMembers] = useState<ServerAdminMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const refreshMembers = async () => {
    setLoading(true);
    setError('');
    try {
      setMembers(await onLoadMembers(server.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Гишүүдийн жагсаалт ачаалж чадсангүй.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refreshMembers(); }, [server.id]);

  const changeRole = async (userId: string, role: 'admin' | 'moderator' | 'member') => {
    setSavingUserId(userId);
    setError('');
    try {
      await onSetRole(server.id, userId, role);
      await refreshMembers();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Эрх өөрчилж чадсангүй.');
    } finally {
      setSavingUserId(null);
    }
  };

  if (server.ownerId !== currentUserId) return null;

  return (
    <ModalFrame onClose={onClose} maxWidth="max-w-[680px]" inline={inline}>
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--dc-divider)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-5 h-5 text-[var(--dc-blurple)] shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display font-bold text-[18px] text-[var(--dc-text-primary)]">Админ удирдлага</h2>
            <p className="text-[12px] text-[var(--dc-text-muted)] truncate">{server.name} · Эрх олгох / хасах</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Хаах" className="p-2 rounded-md hover:bg-[var(--dc-hover)] text-[var(--dc-text-muted)]">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 max-h-[72vh] overflow-y-auto dc-scroll space-y-4">
        <div className="rounded-lg border border-[var(--dc-divider)] bg-[var(--dc-sidebar)] p-3 text-[12px] text-[var(--dc-text-muted)]">
          Серверийн эзэмшигч админ эрхийг олгох болон цуцлах боломжтой. Эзэмшигчийн эрх өөрчлөгдөхгүй.
        </div>
        {error && <div role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">{error}</div>}
        {loading ? (
          <div className="py-8 text-center text-[13px] text-[var(--dc-text-muted)]">Гишүүдийг ачаалж байна...</div>
        ) : members.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-[var(--dc-text-muted)]">Гишүүн олдсонгүй.</div>
        ) : (
          <div className="space-y-2">
            {members.map((member) => (
              <div key={member.userId} className="flex items-center gap-3 rounded-lg border border-[var(--dc-divider)] bg-[var(--dc-sidebar)] p-3">
                <div className="w-9 h-9 rounded-full bg-[var(--dc-active)] overflow-hidden flex items-center justify-center text-[12px] font-bold text-[var(--dc-text-primary)] shrink-0">
                  {member.avatarUrl ? <img src={member.avatarUrl} alt="" className="w-full h-full object-cover" /> : member.displayName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[13px] font-semibold text-[var(--dc-text-primary)] truncate">{member.displayName}</span>
                    {member.role === 'owner' && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </div>
                  <div className="text-[11px] text-[var(--dc-text-muted)] truncate">{member.username ? '@' + member.username : member.userId}</div>
                </div>
                {member.role === 'owner' ? (
                  <span className="text-[11px] font-semibold text-amber-400 px-2 py-1 rounded bg-amber-400/10">Эзэмшигч</span>
                ) : (
                  <select
                    aria-label={member.displayName + ' эрх'}
                    value={member.role}
                    disabled={savingUserId === member.userId}
                    onChange={(e) => void changeRole(member.userId, e.target.value as 'admin' | 'moderator' | 'member')}
                    className="max-w-[145px] rounded-md border border-[var(--dc-divider)] bg-[var(--dc-modal)] px-2 py-2 text-[11px] text-[var(--dc-text-primary)] disabled:opacity-50"
                  >
                    <option value="member">Гишүүн</option>
                    <option value="moderator">Модератор</option>
                    <option value="admin">Админ</option>
                  </select>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {!inline && <div className="flex justify-end px-5 py-3 border-t border-[var(--dc-divider)]">
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-md bg-[var(--dc-blurple)] text-white text-[12px] font-semibold">Хаах</button>
      </div>}
    </ModalFrame>
  );
};


/* ---------------- Server Settings Modal ---------------- */
export const ServerSettingsModal: React.FC<{
  server: Server;
  onSave: (name: string, description: string, iconFile?: File, bannerFile?: File) => Promise<void>;
  onClose: () => void;
}> = ({ server, onSave, onClose }) => {
  const [name, setName] = useState(server.name);
  const [description, setDescription] = useState(server.description);
  const [iconFile, setIconFile] = useState<File>();
  const [bannerFile, setBannerFile] = useState<File>();
  const [iconPreview, setIconPreview] = useState(server.iconUrl || '');
  const [bannerPreview, setBannerPreview] = useState(server.bannerUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!iconFile) return; const url = URL.createObjectURL(iconFile); setIconPreview(url); return () => URL.revokeObjectURL(url); }, [iconFile]);
  useEffect(() => { if (!bannerFile) return; const url = URL.createObjectURL(bannerFile); setBannerPreview(url); return () => URL.revokeObjectURL(url); }, [bannerFile]);
  return (
    <ModalFrame onClose={onClose} maxWidth="max-w-[560px]">
      <form onSubmit={async (e) => { e.preventDefault(); if (!name.trim() || saving) return; setSaving(true); setError(''); try { await onSave(name.trim(), description.trim(), iconFile, bannerFile); onClose(); } catch (e) { setError(e instanceof Error ? e.message : 'Серверийн тохиргоо хадгалж чадсангүй.'); } finally { setSaving(false); } }}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-divider)]">
          <h2 className="font-display font-bold text-[17px] text-[var(--dc-text-primary)]">Серверийн тохиргоо</h2>
          <button type="button" onClick={onClose} aria-label="Хаах" className="text-[var(--dc-text-muted)]"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto dc-scroll">
          {bannerPreview && <img src={bannerPreview} alt="Серверийн баннер" className="w-full h-28 rounded-lg object-cover" />}
          <div className="grid grid-cols-2 gap-3">
            <label className="rounded-lg border border-[var(--dc-divider)] bg-[var(--dc-rail)] p-3 cursor-pointer">
              <span className="block text-xs font-semibold text-[var(--dc-text-primary)] mb-2">Серверийн лого</span>
              <span className="flex h-20 items-center justify-center overflow-hidden rounded-md bg-[var(--dc-chat)] text-xs text-[var(--dc-text-muted)]">{iconPreview ? <img src={iconPreview} alt="Лого" className="h-full w-full object-cover" /> : 'Лого сонгох'}</span>
              <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => setIconFile(e.target.files?.[0])} />
            </label>
            <label className="rounded-lg border border-[var(--dc-divider)] bg-[var(--dc-rail)] p-3 cursor-pointer">
              <span className="block text-xs font-semibold text-[var(--dc-text-primary)] mb-2">Серверийн баннер</span>
              <span className="flex h-20 items-center justify-center overflow-hidden rounded-md bg-[var(--dc-chat)] text-xs text-[var(--dc-text-muted)]">{bannerPreview ? <img src={bannerPreview} alt="Баннер" className="h-full w-full object-cover" /> : 'Баннер сонгох'}</span>
              <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => setBannerFile(e.target.files?.[0])} />
            </label>
          </div>
          <p className="text-[11px] text-[var(--dc-text-muted)]">JPG, PNG, WEBP, GIF · 8MB хүртэл</p>
          <div><label className="block text-xs font-semibold text-[var(--dc-text-secondary)] mb-1.5">Серверийн нэр</label><input required maxLength={40} value={name} onChange={e => setName(e.target.value)} className="w-full h-10 px-3 rounded-md bg-[var(--dc-rail)] text-[var(--dc-text-primary)] border border-[var(--dc-divider)] outline-none focus:border-[var(--dc-blurple)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--dc-text-secondary)] mb-1.5">Тайлбар</label><textarea maxLength={300} rows={3} value={description} onChange={e => setDescription(e.target.value)} className="w-full p-3 rounded-md bg-[var(--dc-rail)] text-[var(--dc-text-primary)] border border-[var(--dc-divider)] outline-none focus:border-[var(--dc-blurple)] resize-y" /></div>
          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-[var(--dc-divider)]"><button type="button" onClick={onClose} className="px-3 py-2 text-sm text-[var(--dc-text-secondary)]">Болих</button><button type="submit" disabled={saving || !name.trim()} className="px-4 py-2 rounded-md bg-[var(--dc-blurple)] text-white text-sm font-semibold disabled:opacity-50">{saving ? 'Хадгалж байна…' : 'Өөрчлөлт хадгалах'}</button></div>
      </form>
    </ModalFrame>
  );
};
