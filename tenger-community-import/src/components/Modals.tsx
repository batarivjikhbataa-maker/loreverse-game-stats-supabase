import { Check, Copy, Download, Hash, Shield, Trash2, Volume2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { LocalUser } from '../hooks/useDiscordSocket';
import type {
  ChannelPermissionsMap,
  ChannelType,
  DiscordServer,
  PresenceStatus,
  RoleTier,
  ServerTemplate,
} from '../types';
import { Avatar } from './Avatar';

const AVATAR_PRESETS = [
  '/src/assets/images/avatar_user_one_1796405321851.jpg',
  '/src/assets/images/avatar_user_two_1796405322409.jpg',
];

const ACCENT_COLORS = ['#5865F2', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];

function buildPresetPermissions(preset: 'open' | 'readonly' | 'staff'): ChannelPermissionsMap {
  if (preset === 'readonly') {
    return {
      owner: { canView: true, canSend: true, canModerate: true },
      admin: { canView: true, canSend: true, canModerate: true },
      moderator: { canView: true, canSend: true, canModerate: true },
      member: { canView: true, canSend: false, canModerate: false },
    };
  }
  if (preset === 'staff') {
    return {
      owner: { canView: true, canSend: true, canModerate: true },
      admin: { canView: true, canSend: true, canModerate: true },
      moderator: { canView: true, canSend: true, canModerate: true },
      member: { canView: false, canSend: false, canModerate: false },
    };
  }
  return {
    owner: { canView: true, canSend: true, canModerate: true },
    admin: { canView: true, canSend: true, canModerate: true },
    moderator: { canView: true, canSend: true, canModerate: true },
    member: { canView: true, canSend: true, canModerate: false },
  };
}

interface CreateServerModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: {
    name: string;
    description: string;
    template: ServerTemplate;
    accentColor: string;
    iconFile?: File | null;
    bannerFile?: File | null;
  }) => void;
}

export function CreateServerModal({ open, onClose, onCreate }: CreateServerModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<ServerTemplate>('gaming');
  const [accentColor, setAccentColor] = useState('#5865F2');
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState('');
  const [bannerPreview, setBannerPreview] = useState('');

  if (!open) return null;

  const templates: Array<{ id: ServerTemplate; title: string; desc: string }> = [
    { id: 'gaming', title: 'LOREVERSE Клан', desc: 'Зарлал, модерац, баг хайх ба дуут өрөөнүүд' },
    { id: 'tech', title: 'Студи & Хөгжүүлэлт', desc: 'Мэдэгдэл, хэлэлцүүлэг, staff зөвлөл' },
    { id: 'friends', title: 'Найзуудын Бүлгэм', desc: 'Чөлөөт чат, чилл өрөө' },
    { id: 'blank', title: 'Хоосон Сервер', desc: 'Өөрийн хүссэнээр эхнээс нь бүтээх' },
  ];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate({ name, description, template, accentColor, iconFile, bannerFile });
    setIconFile(null);
    setBannerFile(null);
    setIconPreview('');
    setBannerPreview('');
    setName('');
    setDescription('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-xl border border-white/[0.08] bg-[#1E1F22] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">Шинэ сервер үүсгэх</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Серверийн загвар сонгох
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplate(tpl.id)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    template === tpl.id
                      ? 'border-[#5865F2] bg-[#5865F2]/15'
                      : 'border-white/[0.08] bg-[#18191C] hover:border-white/[0.18]'
                  }`}
                >
                  <div className="text-sm font-semibold text-white">{tpl.title}</div>
                  <div className="mt-0.5 text-xs text-[#949BA4]">{tpl.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Серверийн лого</label>
              <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-white/20 bg-[#141518] text-xs text-[#B5BAC1] hover:border-[#5865F2]">
                {iconPreview ? <img src={iconPreview} alt="Лого урьдчилан харах" className="h-full w-full object-cover" /> : <><span className="text-lg">＋</span><span>Лого сонгох</span></>}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { const file = e.target.files?.[0] || null; setIconFile(file); setIconPreview(file ? URL.createObjectURL(file) : ''); }} />
              </label>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Серверийн баннер</label>
              <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-white/20 bg-[#141518] text-xs text-[#B5BAC1] hover:border-[#5865F2]">
                {bannerPreview ? <img src={bannerPreview} alt="Баннер урьдчилан харах" className="h-full w-full object-cover" /> : <><span className="text-lg">＋</span><span>Баннер сонгох</span></>}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { const file = e.target.files?.[0] || null; setBannerFile(file); setBannerPreview(file ? URL.createObjectURL(file) : ''); }} />
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="srv-name" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Серверийн нэр
            </label>
            <input
              id="srv-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Жишээ: LOREVERSE Guild"
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white placeholder-[#80848E] outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <label htmlFor="srv-desc" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Товч тайлбар
            </label>
            <input
              id="srv-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Хамт олны зорилго болон чиглэл"
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white placeholder-[#80848E] outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Өнгөний тэмдэг</span>
            <div className="flex items-center gap-2">
              {ACCENT_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setAccentColor(col)}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    accentColor === col ? 'scale-110 ring-2 ring-white' : ''
                  }`}
                  style={{ backgroundColor: col }}
                  aria-label={col}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white"
            >
              Болих
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#5865F2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4752C4]"
            >
              Сервер үүсгэх
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CreateChannelModalProps {
  open: boolean;
  defaultCategory: string;
  defaultType: ChannelType;
  onClose: () => void;
  onCreate: (data: {
    category: string;
    name: string;
    type: ChannelType;
    topic: string;
    permissions: ChannelPermissionsMap;
  }) => void;
}

export function CreateChannelModal({
  open,
  defaultCategory,
  defaultType,
  onClose,
  onCreate,
}: CreateChannelModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(defaultCategory || 'Харилцаа');
  const [type, setType] = useState<ChannelType>(defaultType);
  const [topic, setTopic] = useState('');
  const [permPreset, setPermPreset] = useState<'open' | 'readonly' | 'staff'>('open');

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate({
      category,
      name,
      type,
      topic,
      permissions: buildPresetPermissions(permPreset),
    });
    setName('');
    setTopic('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#1E1F22] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">Шинэ суваг үүсгэх</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('text')}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium ${
                type === 'text'
                  ? 'border-[#5865F2] bg-[#5865F2]/15 text-white'
                  : 'border-white/[0.08] bg-[#18191C] text-[#949BA4]'
              }`}
            >
              <Hash className="h-4 w-4" />
              <span>Текст суваг</span>
            </button>
            <button
              type="button"
              onClick={() => setType('voice')}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium ${
                type === 'voice'
                  ? 'border-[#5865F2] bg-[#5865F2]/15 text-white'
                  : 'border-white/[0.08] bg-[#18191C] text-[#949BA4]'
              }`}
            >
              <Volume2 className="h-4 w-4" />
              <span>Дуут өрөө</span>
            </button>
          </div>

          <div>
            <label htmlFor="ch-cat" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Ангилал
            </label>
            <input
              id="ch-cat"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Харилцаа"
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <label htmlFor="ch-name" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Сувгийн нэр
            </label>
            <input
              id="ch-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={type === 'text' ? 'жишээ: санал-хүсэлт' : 'жишээ: Стрим өрөө'}
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white placeholder-[#80848E] outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <label htmlFor="ch-perm" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Сувгийн зөвшөөрөл
            </label>
            <select
              id="ch-perm"
              value={permPreset}
              onChange={(e) => setPermPreset(e.target.value as 'open' | 'readonly' | 'staff')}
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
            >
              <option value="open">Нээлттэй (Бүх гишүүд харна, бичнэ)</option>
              <option value="readonly">Зөвхөн унших (Member бичихгүй)</option>
              <option value="staff">Хаалттай (Зөвхөн Staff харах ба бичих)</option>
            </select>
          </div>

          <div>
            <label htmlFor="ch-topic" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Сэдэв / Тайлбар
            </label>
            <input
              id="ch-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Сувгийн зориулалт"
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white placeholder-[#80848E] outline-none focus:border-[#5865F2]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white"
            >
              Болих
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#5865F2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4752C4]"
            >
              Үүсгэх
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface InviteModalProps {
  open: boolean;
  server?: DiscordServer;
  currentTier: RoleTier;
  sessionToken: string;
  onClose: () => void;
}

export function InviteModal({
  open,
  server,
  currentTier,
  sessionToken,
  onClose,
}: InviteModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open || !server) return null;

  const inviteUrl = `${window.location.origin}/?server=${encodeURIComponent(server.inviteCode)}`;
  const canExport = currentTier === 'owner' || currentTier === 'admin';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadBlueprint = async () => {
    try {
      const res = await fetch(`/api/servers/${encodeURIComponent(server.id)}/export`, {
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${server.inviteCode}-blueprint.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore network errors cleanly
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#1E1F22] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            {server.name} · Хүмүүс урих
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-sm text-[#B5BAC1]">
          Доорх урилгын холбоосоор нэгдсэн хэрэглэгчид энэ серверт шууд Member эрхтэйгээр орно.
        </p>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#141518] p-2">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            className="min-w-0 flex-1 bg-transparent px-1 font-mono text-xs text-[#DBDEE1] outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#5865F2] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4752C4]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Хуулсан' : 'Хуулах'}</span>
          </button>
        </div>

        {canExport && (
          <div className="mt-5 border-t border-white/[0.08] pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Серверийн бүтэц татах (JSON)</div>
                <div className="text-xs text-[#949BA4]">
                  Суваг ба эрхийн тохиргооны нөөц файл
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadBlueprint}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-xs font-medium text-white hover:bg-white/[0.1]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Татах</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ServerSettingsModalProps {
  open: boolean;
  server?: DiscordServer;
  onClose: () => void;
  onUpdateServer: (name: string, description: string, iconFile?: File, bannerFile?: File) => Promise<void>;
  onDeleteChannel: (channelId: string) => void;
  onOpenPermissions: () => void;
}

export function ServerSettingsModal({
  open,
  server,
  onClose,
  onUpdateServer,
  onDeleteChannel,
  onOpenPermissions,
}: ServerSettingsModalProps) {
  const [name, setName] = useState(server?.name || '');
  const [description, setDescription] = useState(server?.description || '');
  const [iconFile, setIconFile] = useState<File>();
  const [bannerFile, setBannerFile] = useState<File>();
  const [iconPreview, setIconPreview] = useState(server?.iconUrl || '');
  const [bannerPreview, setBannerPreview] = useState(server?.bannerUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!iconFile) return;
    const url = URL.createObjectURL(iconFile);
    setIconPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [iconFile]);
  useEffect(() => {
    if (!bannerFile) return;
    const url = URL.createObjectURL(bannerFile);
    setBannerPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [bannerFile]);

  if (!open || !server) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onUpdateServer(name.trim(), description.trim(), iconFile, bannerFile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Серверийн тохиргоо хадгалж чадсангүй.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-white/[0.08] bg-[#1E1F22] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">Серверийн тохиргоо</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#141518] p-3">
              <span className="mb-2 block text-xs font-semibold text-[#B5BAC1]">Серверийн лого</span>
              <span className="flex h-20 items-center justify-center overflow-hidden rounded-md bg-[#1E1F22] text-xs text-[#949BA4]">
                {iconPreview ? <img src={iconPreview} alt="Серверийн лого" className="h-full w-full object-cover" /> : 'Лого сонгох'}
              </span>
              <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setIconFile(e.target.files?.[0])} />
            </label>
            <label className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#141518] p-3">
              <span className="mb-2 block text-xs font-semibold text-[#B5BAC1]">Серверийн баннер</span>
              <span className="flex h-20 items-center justify-center overflow-hidden rounded-md bg-[#1E1F22] text-xs text-[#949BA4]">
                {bannerPreview ? <img src={bannerPreview} alt="Серверийн баннер" className="h-full w-full object-cover" /> : 'Баннер сонгох'}
              </span>
              <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setBannerFile(e.target.files?.[0])} />
            </label>
          </div>
          <p className="text-[11px] text-[#949BA4]">PNG, JPG, WEBP, GIF · Лого 2MB, баннер 4MB хүртэл</p>
          <div>
            <label htmlFor="edit-srv-name" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Серверийн нэр
            </label>
            <input
              id="edit-srv-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <label htmlFor="edit-srv-desc" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Тайлбар
            </label>
            <input
              id="edit-srv-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPermissions();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/[0.1]"
            >
              <Shield className="h-3.5 w-3.5 text-[#949CF7]" />
              <span>Эрх ба сувгийн зөвшөөрөл</span>
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="rounded-lg bg-[#5865F2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4752C4] disabled:opacity-50"
            >
              {saving ? 'Хадгалж байна…' : 'Өөрчлөлт хадгалах'}
            </button>
          </div>
          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
        </form>

        {/* Channel Management */}
        <div className="mt-6 border-t border-white/[0.08] pt-5">
          <h3 className="font-display text-sm font-bold text-white">Сувгууд удирдах</h3>
          <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto">
            {server.channels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between rounded-md bg-[#141518] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 text-[#DBDEE1]">
                  {ch.type === 'text' ? (
                    <Hash className="h-3.5 w-3.5 text-[#80848E]" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-[#23A55A]" />
                  )}
                  <span className="font-medium">{ch.name}</span>
                  <span className="text-[#80848E]">· {ch.category}</span>
                </div>
                {server.channels.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteChannel(ch.id)}
                    aria-label={`${ch.name} устгах`}
                    className="rounded p-1 text-[#949BA4] hover:bg-[#DA373C]/15 hover:text-[#DA373C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ProfileModalProps {
  open: boolean;
  localUser: LocalUser;
  onClose: () => void;
  onSave: (updates: Partial<Pick<LocalUser, 'name' | 'avatar' | 'status'>>) => void;
  onSignOut?: () => void;
}

export function ProfileModal({ open, localUser, onClose, onSave, onSignOut }: ProfileModalProps) {
  const [name, setName] = useState(localUser.name);
  const [status, setStatus] = useState<PresenceStatus>(localUser.status);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      name: name.trim() || localUser.name,
      status,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#1E1F22] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Таны профайл</h2>
            {localUser.email && (
              <p className="text-xs text-[#949BA4]">{localUser.email}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={name || localUser.name} src={localUser.avatar || undefined} size="lg" status={status} showStatus />
            <p className="text-xs text-[#949BA4]">LOREVERSE профайлд байршуулсан зураг автоматаар харагдана.</p>
          </div>

          <div>
            <label htmlFor="prof-name" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
              Хэрэглэгчийн нэр
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">Төлөв</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'online', label: 'Онлайн', dot: 'bg-[#23A55A]' },
                  { id: 'idle', label: 'Эзгүй', dot: 'bg-[#F0B232]' },
                  { id: 'dnd', label: 'Бүү саад бол', dot: 'bg-[#DA373C]' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatus(st.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium ${
                    status === st.id
                      ? 'border-[#5865F2] bg-[#5865F2]/15 text-white'
                      : 'border-white/[0.08] bg-[#141518] text-[#B5BAC1]'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                  <span className="whitespace-nowrap">{st.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {onSignOut ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="rounded-lg bg-[#DA373C]/15 px-3 py-2 text-xs font-semibold text-[#DA373C] hover:bg-[#DA373C]/25"
              >
                Бүртгэлээс гарах
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-sm font-medium text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white"
              >
                Болих
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#5865F2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4752C4]"
              >
                Хадгалах
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
