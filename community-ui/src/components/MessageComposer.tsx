import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  PlusCircle,
  SendHorizontal,
  Smile,
  Sticker,
  X,
} from 'lucide-react';
import { SLASH_COMMANDS } from '../data/seed';
import type { ChatMessage, MessageAttachment, UserProfile } from '../types';
import { generateId } from '../utils/format';
import { UserAvatar } from './UserAvatar';

interface MessageComposerProps {
  placeholder: string;
  replyTo: { message: ChatMessage; author: UserProfile } | null;
  members: UserProfile[];
  typingUsers: UserProfile[];
  pendingAttachments: MessageAttachment[];
  onAddAttachments: (atts: MessageAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  onClearReply: () => void;
  onSend: (text: string) => void;
  onEditLastMessage: () => void;
  onOpenEmojiPicker: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenStickerPicker: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenPollModal: () => void;
  insertEmojiRef: React.MutableRefObject<((emoji: string) => void) | null>;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  placeholder,
  replyTo,
  members,
  typingUsers,
  pendingAttachments,
  onAddAttachments,
  onRemoveAttachment,
  onClearReply,
  onSend,
  onEditLastMessage,
  onOpenEmojiPicker,
  onOpenStickerPicker,
  onOpenPollModal,
  insertEmojiRef,
}) => {
  const [text, setText] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    insertEmojiRef.current = (emoji: string) => {
      const el = textareaRef.current;
      if (!el) {
        setText((prev) => prev + emoji);
        return;
      }
      const start = el.selectionStart ?? text.length;
      const end = el.selectionEnd ?? text.length;
      setText((prev) => prev.slice(0, start) + emoji + prev.slice(end));
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + emoji.length;
        el.setSelectionRange(pos, pos);
      });
    };
  }, [insertEmojiRef, text.length]);

  useEffect(() => {
    if (replyTo) textareaRef.current?.focus();
  }, [replyTo]);

  // Auto-resize textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  // Slash command autocomplete
  const isSlashMode = text.startsWith('/') && !text.includes(' ');
  const slashMatches = isSlashMode
    ? SLASH_COMMANDS.filter((c) => c.name.startsWith(text.toLowerCase()))
    : [];

  // @mention autocomplete
  const mentionMatch = !isSlashMode ? text.match(/(?:^|\s)@([\p{L}\p{N}_.-]*)$/u) : null;
  const mentionQuery = mentionMatch ? mentionMatch[1].toLowerCase() : null;
  const mentionMatches =
    mentionQuery !== null
      ? members
          .filter(
            (m) =>
              m.displayName.toLowerCase().includes(mentionQuery) ||
              m.username.toLowerCase().includes(mentionQuery),
          )
          .slice(0, 6)
      : [];

  const activePopup =
    slashMatches.length > 0 ? 'slash' : mentionMatches.length > 0 ? 'mention' : null;

  useEffect(() => {
    setSelectedIndex(0);
  }, [activePopup, mentionQuery, text]);

  const applyMention = (user: UserProfile) => {
    setText((prev) => prev.replace(/@[\p{L}\p{N}_.-]*$/u, `@${user.displayName} `));
    textareaRef.current?.focus();
  };

  const applySlash = (cmdName: string) => {
    if (cmdName === '/poll') {
      setText('');
      onOpenPollModal();
      return;
    }
    if (cmdName === '/dice' || cmdName === '/flip' || cmdName === '/help' || cmdName === '/clear') {
      setText('');
      onSend(cmdName);
      return;
    }
    setText(`${cmdName} `);
    textareaRef.current?.focus();
  };

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed && pendingAttachments.length === 0) return;
    if (trimmed === '/poll') {
      setText('');
      onOpenPollModal();
      return;
    }
    onSend(trimmed);
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (activePopup === 'slash') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % slashMatches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + slashMatches.length) % slashMatches.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        applySlash(slashMatches[selectedIndex]?.name ?? slashMatches[0].name);
        return;
      }
    }

    if (activePopup === 'mention') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % mentionMatches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + mentionMatches.length) % mentionMatches.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        const chosen = mentionMatches[selectedIndex] ?? mentionMatches[0];
        if (chosen) applyMention(chosen);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    } else if (e.key === 'ArrowUp' && text === '' && pendingAttachments.length === 0) {
      e.preventDefault();
      onEditLastMessage();
    } else if (e.key === 'Escape' && replyTo) {
      e.preventDefault();
      onClearReply();
    }
  };

  const readImageFiles = (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, 4);
    for (const file of arr) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onAddAttachments([
            {
              id: generateId('att'),
              type: 'image',
              url: reader.result,
              name: file.name,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      const imgs = Array.from(items).filter((f) => f.type.startsWith('image/'));
      if (imgs.length > 0) {
        e.preventDefault();
        readImageFiles(imgs);
      }
    }
  };

  const hasContent = text.trim().length > 0 || pendingAttachments.length > 0;

  return (
    <div className="relative z-30 mt-auto w-full shrink-0 flex-none border-t border-[var(--dc-divider)] bg-[var(--dc-chat)] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
      {/* Autocomplete Popup */}
      {activePopup === 'slash' && (
        <div
          className="absolute bottom-full left-4 right-4 mb-2 rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] p-2 z-30 dc-pop-in"
          style={{ boxShadow: 'var(--dc-popout-shadow)' }}
        >
          <div className="px-2 py-1 text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)]">
            КОМАНДУУД
          </div>
          <div className="space-y-0.5">
            {slashMatches.map((cmd, idx) => (
              <button
                key={cmd.name}
                type="button"
                onClick={() => applySlash(cmd.name)}
                className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-[5px] text-left transition-colors ${
                  idx === selectedIndex ? 'bg-[var(--dc-active)]' : 'hover:bg-[var(--dc-hover)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-mono text-[13px] font-semibold text-[var(--dc-text-primary)]">
                    {cmd.name}
                  </div>
                  <div className="text-[12px] text-[var(--dc-text-muted)] truncate">
                    {cmd.description}
                  </div>
                </div>
                <span className="hidden sm:inline font-mono text-[11px] text-[var(--dc-text-muted)] shrink-0">
                  {cmd.usage}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {activePopup === 'mention' && (
        <div
          className="absolute bottom-full left-4 right-4 mb-2 rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] p-2 z-30 dc-pop-in"
          style={{ boxShadow: 'var(--dc-popout-shadow)' }}
        >
          <div className="px-2 py-1 text-[11px] font-bold tracking-[0.03em] text-[var(--dc-text-muted)]">
            ГИШҮҮН ДУРДАХ
          </div>
          <div className="space-y-0.5">
            {mentionMatches.map((user, idx) => (
              <button
                key={user.id}
                type="button"
                onClick={() => applyMention(user)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] text-left transition-colors ${
                  idx === selectedIndex ? 'bg-[var(--dc-active)]' : 'hover:bg-[var(--dc-hover)]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <UserAvatar user={user} size="xs" showStatus cutoutColor="var(--dc-sidebar)" />
                  <span className="text-[13.5px] font-medium text-[var(--dc-text-primary)] truncate">
                    {user.displayName}
                  </span>
                </div>
                <span className="text-[12px] text-[var(--dc-text-muted)] font-mono shrink-0">
                  @{user.username}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer Shell */}
      <div className="rounded-[8px] bg-[var(--dc-input)] overflow-hidden">
        {/* Reply Banner */}
        {replyTo && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 bg-[var(--dc-sidebar)] border-b border-[var(--dc-divider)] text-[12.5px] text-[var(--dc-text-secondary)]">
            <span className="truncate">
              <strong className="font-semibold text-[var(--dc-text-primary)]">
                @{replyTo.author.displayName}
              </strong>{' '}
              рүү хариулж байна
            </span>
            <button
              type="button"
              onClick={onClearReply}
              aria-label="Хариулахыг болих"
              className="p-0.5 rounded-full text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Pending Image Previews */}
        {pendingAttachments.length > 0 && (
          <div className="flex items-center gap-3 px-3.5 py-3 border-b border-[var(--dc-divider)] overflow-x-auto dc-scroll">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="relative w-28 h-24 rounded-md bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] p-1.5 shrink-0 flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  title="Зураг хасах"
                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[var(--dc-red)] text-white flex items-center justify-center shadow"
                >
                  <X className="w-3 h-3" />
                </button>
                {att.url && (
                  <img
                    src={att.url}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-16 object-cover rounded-[4px]"
                  />
                )}
                <span className="text-[10.5px] text-[var(--dc-text-muted)] truncate">
                  {att.name}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Input Row */}
        <div className="flex items-end gap-1.5 px-3 py-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) readImageFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Зураг хавсаргах"
            aria-label="Зураг хавсаргах"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--dc-icon)] hover:text-[var(--dc-icon-hover)] transition-colors shrink-0 mb-0.5"
          >
            <PlusCircle className="w-[22px] h-[22px]" />
          </button>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholder}
            rows={1}
            className="flex-1 min-w-0 bg-transparent text-[15px] text-[var(--dc-text-primary)] placeholder:text-[var(--dc-text-muted)] leading-[1.4] resize-none outline-none py-0.5 max-h-[180px] dc-scroll select-text"
          />

          <div className="flex items-center gap-1 shrink-0 mb-0.5">
            <button
              type="button"
              onClick={onOpenPollModal}
              title="Санал асуулга үүсгэх (/poll)"
              aria-label="Санал асуулга үүсгэх"
              className="hidden sm:flex w-7 h-7 rounded-[4px] items-center justify-center text-[var(--dc-icon)] hover:text-[var(--dc-icon-hover)] transition-colors"
            >
              <BarChart2 className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenStickerPicker}
              title="Стикер илгээх"
              aria-label="Стикер"
              className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:text-[var(--dc-icon-hover)] transition-colors"
            >
              <Sticker className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenEmojiPicker}
              title="Эможи сонгох"
              aria-label="Эможи"
              className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:text-[var(--dc-icon-hover)] transition-colors"
            >
              <Smile className="w-5 h-5" />
            </button>
            {hasContent && (
              <button
                type="button"
                onClick={submit}
                title="Илгээх (Enter)"
                aria-label="Илгээх"
                className="ml-0.5 w-7 h-7 rounded-[5px] bg-[var(--dc-blurple)] hover:bg-[var(--dc-blurple-hover)] text-white flex items-center justify-center transition-colors"
              >
                <SendHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Typing Indicator Slot (fixed height prevents scroll jitter) */}
      <div className="h-6 px-1 flex items-center justify-between text-[12px] text-[var(--dc-text-secondary)]">
        {typingUsers.length > 0 ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-[3px] px-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--dc-text-primary)] dc-typing-dot" />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--dc-text-primary)] dc-typing-dot" />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--dc-text-primary)] dc-typing-dot" />
            </span>
            <span className="truncate">
              <strong className="font-semibold text-[var(--dc-text-primary)]">
                {typingUsers.map((u) => u.displayName).join(', ')}
              </strong>{' '}
              бичиж байна...
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-[var(--dc-text-muted)] opacity-75 truncate">
            Enter — илгээх · Shift+Enter — шинэ мөр · ↑ — сүүлийн зурвас засах · / — команд
          </span>
        )}
      </div>
    </div>
  );
};
