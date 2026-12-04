import {
  AlertCircle,
  Hash,
  Image as ImageIcon,
  Lock,
  SmilePlus,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { Channel, DiscordServer, RoleTier, ServerMember } from '../types';

interface ChannelMediaModalProps {
  open: boolean;
  server: DiscordServer;
  channel: Channel;
  currentMember: ServerMember;
  sessionToken: string;
  initialTab?: 'media' | 'emojis';
  onClose: () => void;
  onInsertEmojiToken?: (emojiName: string) => void;
}

const TIER_LABEL: Record<RoleTier, string> = {
  owner: 'Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  member: 'Member',
};

const TIER_COLOR: Record<RoleTier, string> = {
  owner: '#F59E0B',
  admin: '#EF4444',
  moderator: '#3B82F6',
  member: '#94A3B8',
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Файл уншиж чадсангүй.'));
      }
    };
    reader.onerror = () => reject(new Error('Файл унших үед алдаа гарлаа.'));
    reader.readAsDataURL(file);
  });
}

function suggestEmojiName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').toLowerCase();
  const sanitized = base.replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (sanitized.length >= 2) return sanitized.slice(0, 24);
  return 'lore_emoji';
}

export function ChannelMediaModal({
  open,
  server,
  channel,
  currentMember,
  sessionToken,
  initialTab = 'media',
  onClose,
  onInsertEmojiToken,
}: ChannelMediaModalProps) {
  const [activeTab, setActiveTab] = useState<'media' | 'emojis'>(initialTab);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [emojiName, setEmojiName] = useState('');
  const [emojiFile, setEmojiFile] = useState<File | null>(null);
  const [emojiPreview, setEmojiPreview] = useState<string>('');

  const profileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const emojiInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [open, initialTab]);

  const canManageMedia =
    currentMember.tier === 'owner' || currentMember.tier === 'admin';

  const channelOwnerName = useMemo(() => {
    const owner = server.members.find(
      (m) => m.id === (channel.ownerId || server.ownerId)
    );
    return owner?.name || 'Owner';
  }, [server.members, server.ownerId, channel.ownerId]);

  if (!open) return null;

  const clearStatus = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleUploadChannelMedia = async (
    kind: 'profile' | 'banner',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canManageMedia) return;
    clearStatus();

    const maxBytes = kind === 'profile' ? 2 * 1024 * 1024 : 4 * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrorMsg(
        kind === 'profile'
          ? 'Сувгийн зураг 2 MB-аас ихгүй байх ёстой.'
          : 'Сувгийн баннер 4 MB-аас ихгүй байх ёстой.'
      );
      return;
    }

    setBusyKey(kind);
    try {
      const dataBase64 = await readFileAsDataUrl(file);
      const res = await fetch(
        `/api/channels/${encodeURIComponent(channel.id)}/media`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            kind,
            fileName: file.name,
            mimeType: file.type,
            dataBase64,
          }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Зураг хуулахад алдаа гарлаа.');
        return;
      }
      setSuccessMsg(
        kind === 'profile'
          ? 'Сувгийн профайл зураг Supabase Storage-д хадгалагдлаа.'
          : 'Сувгийн баннер Supabase Storage-д хадгалагдлаа.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteChannelMedia = async (kind: 'profile' | 'banner') => {
    if (!canManageMedia) return;
    clearStatus();
    setBusyKey(`del-${kind}`);
    try {
      const res = await fetch(
        `/api/channels/${encodeURIComponent(channel.id)}/media?kind=${kind}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${sessionToken}`,
          },
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Устгах үйлдэл амжилтгүй боллоо.');
        return;
      }
      setSuccessMsg(
        kind === 'profile'
          ? 'Сувгийн профайл зургийг устгалаа.'
          : 'Сувгийн баннерыг устгалаа.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handlePickEmojiFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    clearStatus();

    if (file.size > 512 * 1024) {
      setErrorMsg('Custom Emoji файлын хэмжээ 512 KB-аас ихгүй байх ёстой.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setEmojiFile(file);
      setEmojiPreview(dataUrl);
      if (!emojiName.trim()) {
        setEmojiName(suggestEmojiName(file.name));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Emoji файл уншиж чадсангүй.'
      );
    }
  };

  const handleUploadEmoji = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageMedia || !emojiFile || !emojiPreview) return;
    clearStatus();

    const cleanedName = emojiName.trim().replace(/^:+|:+$/g, '').toLowerCase();
    if (!/^[a-z0-9_]{2,24}$/.test(cleanedName)) {
      setErrorMsg(
        'Emoji нэр 2–24 тэмдэгттэй, зөвхөн жижиг латин үсэг, тоо болон "_" агуулна.'
      );
      return;
    }

    setBusyKey('emoji-upload');
    try {
      const res = await fetch(
        `/api/channels/${encodeURIComponent(channel.id)}/emojis`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            name: cleanedName,
            fileName: emojiFile.name,
            mimeType: emojiFile.type,
            dataBase64: emojiPreview,
          }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Custom Emoji нэмж чадсангүй.');
        return;
      }
      setEmojiName('');
      setEmojiFile(null);
      setEmojiPreview('');
      setSuccessMsg(`:${cleanedName}: Custom Emoji амжилттай хадгалагдлаа.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteEmoji = async (emojiId: string, name: string) => {
    if (!canManageMedia) return;
    clearStatus();
    setBusyKey(`del-emoji-${emojiId}`);
    try {
      const res = await fetch(
        `/api/channels/${encodeURIComponent(channel.id)}/emojis/${encodeURIComponent(emojiId)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${sessionToken}`,
          },
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Custom Emoji устгаж чадсангүй.');
        return;
      }
      setSuccessMsg(`:${name}: Custom Emoji устгагдлаа.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#1A1B1F] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#949BA4]">
              <span>#{channel.name}</span>
              <span aria-hidden="true">·</span>
              <span>Эзэмшигч: {channelOwnerName}</span>
              <span aria-hidden="true">·</span>
              <span style={{ color: TIER_COLOR[currentMember.tier] }}>
                Таны эрх: {TIER_LABEL[currentMember.tier]}
              </span>
            </div>
            <h2 className="mt-0.5 truncate font-display text-base font-bold text-white sm:text-lg">
              Сувгийн Зураг, Баннер & Custom Emoji
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Хаах"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#141518] px-4 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => setActiveTab('media')}
            className={`flex min-h-[36px] items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'media'
                ? 'bg-[#5865F2] text-white'
                : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Сувгийн зураг ба баннер</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('emojis')}
            className={`flex min-h-[36px] items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'emojis'
                ? 'bg-[#5865F2] text-white'
                : 'text-[#B5BAC1] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <SmilePlus className="h-3.5 w-3.5" />
            <span>
              Custom Emoji ({channel.customEmojis?.length || 0})
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {!canManageMedia && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#F0B232]/35 bg-[#F0B232]/10 p-3 text-xs text-[#F0B232]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Таны одоогийн үүрэг <strong>{TIER_LABEL[currentMember.tier]}</strong> тул зөвхөн харах болон чат/reaction-д Custom Emoji ашиглах эрхтэй. Сувгийн зураг, баннер, emoji оруулах болон устгах үйлдлийг зөвхөн <strong>Owner</strong> эсвэл <strong>Admin</strong> хийнэ.
              </span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#DA373C]/40 bg-[#DA373C]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-[#DA373C]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-[#23A55A]/40 bg-[#23A55A]/10 px-3.5 py-2.5 text-xs text-[#6EE7B7]">
              {successMsg}
            </div>
          )}

          {activeTab === 'media' && (
            <div className="space-y-5">
              {/* Live Channel Appearance Preview */}
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#141518]">
                <div className="relative h-32 w-full sm:h-40">
                  {channel.bannerUrl ? (
                    <img
                      src={channel.bannerUrl}
                      alt={`${channel.name} баннер`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className="h-full w-full"
                      style={{
                        background: `linear-gradient(135deg, ${server.accentColor}44 0%, #1B1D21 60%, #141518 100%)`,
                      }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141518] via-black/35 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-end gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#141518] bg-[#23252A] shadow-lg">
                      {channel.profileImageUrl ? (
                        <img
                          src={channel.profileImageUrl}
                          alt={`${channel.name} зураг`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : channel.type === 'text' ? (
                        <Hash className="h-6 w-6 text-[#949BA4]" />
                      ) : (
                        <Volume2 className="h-6 w-6 text-[#23A55A]" />
                      )}
                    </div>
                    <div className="min-w-0 pb-0.5">
                      <div className="truncate font-display text-base font-bold text-white">
                        #{channel.name}
                      </div>
                      <p className="truncate text-xs text-[#B5BAC1]">
                        {channel.topic || 'Сувгийн харагдах байдлын урьдчилсан харалт'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Profile Image & Banner Upload Controls */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Channel Profile Image */}
                <div className="rounded-lg border border-white/[0.07] bg-[#141518] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-white">
                      Сувгийн профайл зураг
                    </h3>
                    <span className="font-mono text-[11px] text-[#80848E]">
                      1:1 · ≤ 2 MB
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#949BA4]">
                    Зүүн цэс болон сувгийн толгой хэсэгт харагдана. PNG, JPG, WEBP, GIF зөвшөөрөгдөнө.
                  </p>

                  <input
                    ref={profileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => handleUploadChannelMedia('profile', e)}
                    className="hidden"
                  />

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!canManageMedia || busyKey !== null}
                      onClick={() => profileInputRef.current?.click()}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#5865F2] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#4752C4] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {busyKey === 'profile'
                          ? 'Хуулж байна...'
                          : channel.profileImageUrl
                            ? 'Зураг солих'
                            : 'Зураг оруулах'}
                      </span>
                    </button>

                    {channel.profileImageUrl && canManageMedia && (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => handleDeleteChannelMedia('profile')}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#DA373C]/40 bg-[#DA373C]/10 px-3 py-2 text-xs font-semibold text-[#FCA5A5] whitespace-nowrap hover:bg-[#DA373C]/20 disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{busyKey === 'del-profile' ? 'Устгаж байна...' : 'Устгах'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Channel Banner */}
                <div className="rounded-lg border border-white/[0.07] bg-[#141518] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-white">
                      Сувгийн баннер
                    </h3>
                    <span className="font-mono text-[11px] text-[#80848E]">
                      16:5 · ≤ 4 MB
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#949BA4]">
                    Сувгийн дээд талд өргөн баннер хэлбэрээр харагдана. PNG, JPG, WEBP, GIF зөвшөөрөгдөнө.
                  </p>

                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => handleUploadChannelMedia('banner', e)}
                    className="hidden"
                  />

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!canManageMedia || busyKey !== null}
                      onClick={() => bannerInputRef.current?.click()}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#5865F2] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#4752C4] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {busyKey === 'banner'
                          ? 'Хуулж байна...'
                          : channel.bannerUrl
                            ? 'Баннер солих'
                            : 'Баннер оруулах'}
                      </span>
                    </button>

                    {channel.bannerUrl && canManageMedia && (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => handleDeleteChannelMedia('banner')}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#DA373C]/40 bg-[#DA373C]/10 px-3 py-2 text-xs font-semibold text-[#FCA5A5] whitespace-nowrap hover:bg-[#DA373C]/20 disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{busyKey === 'del-banner' ? 'Устгаж байна...' : 'Устгах'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'emojis' && (
            <div className="space-y-5">
              {/* Upload Custom Emoji Form (Owner / Admin) */}
              <form
                onSubmit={handleUploadEmoji}
                className="rounded-lg border border-white/[0.07] bg-[#141518] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-white">
                    Шинэ Custom Emoji оруулах
                  </h3>
                  <span className="font-mono text-[11px] text-[#80848E]">
                    PNG/WEBP/GIF · ≤ 512 KB
                  </span>
                </div>

                <input
                  ref={emojiInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handlePickEmojiFile}
                  className="hidden"
                />

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <button
                    type="button"
                    disabled={!canManageMedia || busyKey !== null}
                    onClick={() => emojiInputRef.current?.click()}
                    className="flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.18] bg-[#1A1B1F] px-3 text-xs text-[#DBDEE1] hover:border-[#5865F2] disabled:cursor-not-allowed disabled:opacity-45 sm:w-44"
                  >
                    {emojiPreview ? (
                      <>
                        <img
                          src={emojiPreview}
                          alt="Сонгосон emoji"
                          className="h-7 w-7 rounded object-contain"
                        />
                        <span className="truncate">{emojiFile?.name || 'Солих'}</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 text-[#949CF7]" />
                        <span>Зураг сонгох</span>
                      </>
                    )}
                  </button>

                  <div className="flex-1">
                    <label
                      htmlFor="custom-emoji-name"
                      className="mb-1 block text-xs text-[#B5BAC1]"
                    >
                      Emoji нэр (чатад <code className="font-mono text-[#949CF7]">:{emojiName || 'ner'}:</code> гэж ашиглана)
                    </label>
                    <input
                      id="custom-emoji-name"
                      type="text"
                      disabled={!canManageMedia}
                      value={emojiName}
                      onChange={(e) =>
                        setEmojiName(
                          e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
                        )
                      }
                      placeholder="жишээ: lore_gg"
                      className="h-12 w-full rounded-lg border border-white/[0.1] bg-[#1A1B1F] px-3 font-mono text-sm text-white placeholder-[#80848E] outline-none focus:border-[#5865F2] disabled:opacity-45"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={
                      !canManageMedia || !emojiFile || !emojiName.trim() || busyKey !== null
                    }
                    className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#5865F2] px-4 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#4752C4] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <SmilePlus className="h-4 w-4" />
                    <span>
                      {busyKey === 'emoji-upload' ? 'Хадгалж байна...' : 'Emoji нэмэх'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Existing Custom Emojis List */}
              <div>
                <h3 className="mb-2.5 font-display text-sm font-bold text-white">
                  Сувгийн Custom Emoji жагсаалт ({channel.customEmojis?.length || 0})
                </h3>

                {!channel.customEmojis || channel.customEmojis.length === 0 ? (
                  <div className="rounded-lg border border-white/[0.06] bg-[#141518] py-8 text-center text-xs text-[#949BA4]">
                    Энэ сувагт одоогоор Custom Emoji оруулаагүй байна.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {channel.customEmojis.map((ce) => (
                      <div
                        key={ce.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#141518] px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <img
                            src={ce.imageUrl}
                            alt={`:${ce.name}:`}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 shrink-0 rounded-md bg-[#1E1F22] object-contain p-0.5"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-mono text-xs font-semibold text-white">
                              :{ce.name}:
                            </div>
                            <div className="text-[11px] text-[#80848E]">
                              Чат & reaction-д ашиглана
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {onInsertEmojiToken && (
                            <button
                              type="button"
                              onClick={() => {
                                onInsertEmojiToken(ce.name);
                                onClose();
                              }}
                              className="min-h-[34px] rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-[#DBDEE1] hover:bg-white/[0.1]"
                            >
                              Ашиглах
                            </button>
                          )}
                          {canManageMedia && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => handleDeleteEmoji(ce.id, ce.name)}
                              aria-label={`${ce.name} устгах`}
                              className="flex h-9 w-9 items-center justify-center rounded-md text-[#949BA4] hover:bg-[#DA373C]/15 hover:text-[#DA373C] disabled:opacity-45"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
