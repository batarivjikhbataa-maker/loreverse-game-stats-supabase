import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Check,
  Image as ImageIcon,
  Pencil,
  Pin,
  PinOff,
  Reply,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import { STICKERS } from '../data/seed';
import type {
  Channel,
  ChatMessage,
  MessageDensity,
  UserProfile,
} from '../types';
import { formatMessageTimestamp, formatTime } from '../utils/format';
import { MarkdownContent } from './MarkdownContent';
import { AppTag, UserAvatar } from './UserAvatar';

interface MessageItemProps {
  message: ChatMessage;
  author: UserProfile;
  replyTarget?: ChatMessage;
  replyAuthor?: UserProfile;
  currentUser: UserProfile;
  users: Record<string, UserProfile>;
  channels: Channel[];
  grouped: boolean;
  density: MessageDensity;
  highlighted: boolean;
  isEditing: boolean;
  searchQuery?: string;
  onStartEdit: (msg: ChatMessage) => void;
  onSaveEdit: (msgId: string, newContent: string) => void;
  onCancelEdit: () => void;
  onDelete: (msgId: string) => void;
  onReply: (msg: ChatMessage) => void;
  onTogglePin: (msgId: string) => void;
  onToggleReaction: (msgId: string, emoji: string) => void;
  onOpenReactionPicker: (msgId: string, e: React.MouseEvent<HTMLButtonElement>) => void;
  onVotePoll: (msgId: string, optionId: string) => void;
  onJumpToMessage: (msgId: string) => void;
  onUserClick: (user: UserProfile, e: React.MouseEvent<HTMLElement>) => void;
  onChannelClick: (channelId: string) => void;
  onOpenImage: (url: string, name: string) => void;
}

const ResilientImage: React.FC<{
  src: string;
  alt: string;
  onClick: () => void;
  maxWidthClass?: string;
}> = ({ src, alt, onClick, maxWidthClass = 'max-w-[440px]' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${maxWidthClass} w-full h-44 rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] flex flex-col items-center justify-center gap-2 text-[var(--dc-text-muted)] text-[12px]`}
      >
        <ImageIcon className="w-6 h-6 opacity-60" />
        <span className="truncate max-w-[85%]">{alt}</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`block ${maxWidthClass} rounded-lg overflow-hidden border border-[var(--dc-divider)] bg-[var(--dc-sidebar)] hover:brightness-105 transition-all text-left`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full max-h-[320px] object-cover block"
      />
    </button>
  );
};

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  author,
  replyTarget,
  replyAuthor,
  currentUser,
  users,
  channels,
  grouped,
  density,
  highlighted,
  isEditing,
  searchQuery,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  onReply,
  onTogglePin,
  onToggleReaction,
  onOpenReactionPicker,
  onVotePoll,
  onJumpToMessage,
  onUserClick,
  onChannelClick,
  onOpenImage,
}) => {
  const [draft, setDraft] = useState(message.content);
  const editRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing) {
      setDraft(message.content);
      setTimeout(() => {
        if (editRef.current) {
          editRef.current.focus();
          editRef.current.setSelectionRange(draft.length, draft.length);
        }
      }, 10);
    }
  }, [isEditing, message.content]);

  const isOwn = message.authorId === currentUser.id;
  const mentionsMe =
    !isOwn &&
    (message.content.toLowerCase().includes(`@${currentUser.displayName.toLowerCase()}`) ||
      message.content.toLowerCase().includes(`@${currentUser.username.toLowerCase()}`));

  const isCompact = density === 'compact';

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancelEdit();
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const trimmed = draft.trim();
      if (trimmed && trimmed !== message.content) {
        onSaveEdit(message.id, trimmed);
      } else {
        onCancelEdit();
      }
    }
  };

  if (message.systemText) {
    return (
      <div
        id={`msg-${message.id}`}
        className="px-4 py-1.5 text-[13px] text-[var(--dc-text-muted)] flex items-center gap-2"
      >
        <span className="w-10 text-right font-mono text-[11px] tabular-nums opacity-75">
          {formatTime(message.timestamp)}
        </span>
        <span>{message.systemText}</span>
      </div>
    );
  }

  return (
    <article
      id={`msg-${message.id}`}
      className={`group relative px-4 transition-colors duration-100 ${
        grouped && !replyTarget ? 'py-[2px]' : isCompact ? 'pt-1.5 pb-[2px]' : 'pt-[14px] pb-[2px]'
      } ${
        mentionsMe
          ? 'bg-[var(--dc-mention-bg)] hover:bg-[var(--dc-mention-hover)]'
          : 'hover:bg-[var(--dc-chat-hover)]'
      } ${highlighted ? 'dc-msg-flash' : ''}`}
    >
      {/* Floating Hover Action Toolbar */}
      {!isEditing && (
        <div
          className="opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto absolute -top-4 right-4 z-10 flex items-center gap-0.5 p-0.5 rounded-md bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] shadow-md transition-opacity duration-100"
        >
          {['👍', '❤️', '🔥'].map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onToggleReaction(message.id, emoji)}
              title={`${emoji} хариу үйлдэл`}
              className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[14px] hover:bg-[var(--dc-hover)] transition-colors"
            >
              {emoji}
            </button>
          ))}
          <span className="w-px h-4 bg-[var(--dc-divider)] mx-0.5" />
          <button
            type="button"
            onClick={(e) => onOpenReactionPicker(message.id, e)}
            title="Эможи нэмэх"
            aria-label="Эможи нэмэх"
            className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)] transition-colors"
          >
            <SmilePlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onReply(message)}
            title="Хариулах"
            aria-label="Хариулах"
            className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)] transition-colors"
          >
            <Reply className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onTogglePin(message.id)}
            title={message.pinned ? 'Зүүлт авах' : 'Зурвас зүүх'}
            aria-label={message.pinned ? 'Зүүлт авах' : 'Зурвас зүүх'}
            className={`w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors ${
              message.pinned
                ? 'text-[var(--dc-amber)] hover:bg-[var(--dc-hover)]'
                : 'text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)]'
            }`}
          >
            {message.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
          </button>
          {isOwn && (
            <>
              <button
                type="button"
                onClick={() => onStartEdit(message)}
                title="Засах"
                aria-label="Засах"
                className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[var(--dc-icon)] hover:bg-[var(--dc-hover)] hover:text-[var(--dc-text-primary)] transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(message.id)}
                title="Устгах"
                aria-label="Устгах"
                className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[var(--dc-red)] hover:bg-[var(--dc-red)]/15 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Reply Reference Row */}
      {replyTarget && (
        <div className="flex items-center gap-2 mb-1 pl-[18px] text-[12.5px] text-[var(--dc-text-muted)]">
          <div className="w-8 h-3 border-t-2 border-l-2 border-[var(--dc-text-muted)]/45 rounded-tl-[6px] translate-y-1 shrink-0" />
          <button
            type="button"
            onClick={() => onJumpToMessage(replyTarget.id)}
            className="flex items-center gap-1.5 min-w-0 hover:text-[var(--dc-text-normal)] transition-colors text-left"
          >
            {replyAuthor && <UserAvatar user={replyAuthor} size="xs" />}
            <span
              className="font-medium shrink-0"
              style={{ color: replyAuthor?.roleColor || 'var(--dc-text-secondary)' }}
            >
              @{replyAuthor?.displayName ?? 'Хэрэглэгч'}
            </span>
            <span className="truncate opacity-85">
              {replyTarget.content || (replyTarget.attachments?.length ? 'Зураг илгээсэн' : 'Зурвас')}
            </span>
          </button>
        </div>
      )}

      {/* Main Row */}
      <div className={`flex ${isCompact ? 'items-baseline gap-2.5' : 'items-start gap-4'}`}>
        {/* Left Avatar / Gutter Timestamp */}
        {isCompact ? (
          <span className="w-11 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--dc-text-muted)] select-none">
            {formatTime(message.timestamp)}
          </span>
        ) : !grouped || replyTarget ? (
          <div className="w-10 shrink-0 pt-0.5">
            <UserAvatar user={author} size="md" onClick={(e) => onUserClick(author, e)} />
          </div>
        ) : (
          <div className="w-10 shrink-0 flex items-center justify-end pr-0.5 pt-1">
            <span className="opacity-0 group-hover:opacity-100 font-mono text-[10.5px] tabular-nums text-[var(--dc-text-muted)] select-none transition-opacity">
              {formatTime(message.timestamp)}
            </span>
          </div>
        )}

        {/* Right Body */}
        <div className="min-w-0 flex-1">
          {/* Header (Author + Timestamp) */}
          {(!grouped || replyTarget || isCompact) && (
            <div className={`${isCompact ? 'inline mr-2' : 'flex items-baseline gap-2 mb-0.5'}`}>
              <button
                type="button"
                onClick={(e) => onUserClick(author, e)}
                className="font-display font-semibold text-[15px] hover:underline leading-tight"
                style={{ color: author.roleColor || 'var(--dc-text-primary)' }}
              >
                {author.displayName}
              </button>
              {author.isBot && <AppTag />}
              {!isCompact && (
                <time
                  dateTime={new Date(message.timestamp).toISOString()}
                  className="text-[11.5px] text-[var(--dc-text-muted)] font-normal tabular-nums select-none"
                >
                  {formatMessageTimestamp(message.timestamp)}
                </time>
              )}
              {message.pinned && !isCompact && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--dc-amber)] select-none">
                  <Pin className="w-3 h-3" />
                  Зүүсэн
                </span>
              )}
            </div>
          )}

          {/* Content or Inline Editor */}
          {isEditing ? (
            <div className="mt-1 space-y-1.5 max-w-3xl">
              <textarea
                ref={editRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleEditKeyDown}
                rows={Math.min(6, Math.max(1, draft.split('\n').length))}
                className="w-full px-3 py-2 rounded-md bg-[var(--dc-input)] text-[var(--dc-text-primary)] text-[14.5px] leading-[1.4] resize-none border border-[var(--dc-blurple)]/60 outline-none"
              />
              <div className="text-[11.5px] text-[var(--dc-text-muted)] flex items-center gap-2">
                <span>
                  Болихдоо{' '}
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="text-[#00a8fc] hover:underline"
                  >
                    Esc
                  </button>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Хадгалахдаа{' '}
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = draft.trim();
                      if (trimmed) onSaveEdit(message.id, trimmed);
                    }}
                    className="text-[#00a8fc] hover:underline"
                  >
                    Enter
                  </button>
                </span>
              </div>
            </div>
          ) : (
            <div className={isCompact ? 'inline' : 'block'}>
              {message.content && (
                <div className={isCompact ? 'inline [&>div]:inline' : ''}>
                  <MarkdownContent
                    content={message.content}
                    users={users}
                    channels={channels}
                    highlightQuery={searchQuery}
                    onMentionClick={onUserClick}
                    onChannelClick={onChannelClick}
                  />
                </div>
              )}
              {message.editedAt && (
                <span className="text-[10.5px] text-[var(--dc-text-muted)] ml-1.5 select-none">
                  (зассан)
                </span>
              )}
            </div>
          )}

          {/* Attachments (Images & Stickers) */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {message.attachments.map((att) => {
                if (att.type === 'sticker' && att.stickerId) {
                  const stk = STICKERS.find((s) => s.id === att.stickerId);
                  if (!stk) return null;
                  return (
                    <div
                      key={att.id}
                      className="w-44 p-3.5 rounded-xl text-white border border-white/10 select-none flex flex-col gap-1.5 shadow-sm"
                      style={{
                        background: `linear-gradient(145deg, ${stk.bg}, ${stk.accent}55)`,
                      }}
                    >
                      <span className="text-3xl leading-none">{stk.emoji}</span>
                      <div className="font-display font-bold text-[15px] leading-tight mt-0.5">
                        {stk.label}
                      </div>
                      <div className="text-[11.5px] text-white/80 leading-tight">{stk.subtitle}</div>
                    </div>
                  );
                }

                if (att.url) {
                  return (
                    <ResilientImage
                      key={att.id}
                      src={att.url}
                      alt={att.caption || att.name}
                      onClick={() => onOpenImage(att.url!, att.name)}
                    />
                  );
                }
                return null;
              })}
            </div>
          )}

          {/* Rich Embed Card */}
          {message.embed && (
            <div className="mt-2 max-w-[460px] rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] p-3.5 space-y-2">
              {message.embed.siteName && (
                <div className="text-[11.5px] font-medium text-[var(--dc-text-muted)]">
                  {message.embed.siteName}
                </div>
              )}
              <div className="font-display font-bold text-[15px] text-[var(--dc-text-primary)] leading-snug">
                {message.embed.title}
              </div>
              <p className="text-[13.5px] text-[var(--dc-text-secondary)] leading-[1.45]">
                {message.embed.description}
              </p>
              {message.embed.fields && message.embed.fields.length > 0 && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  {message.embed.fields.map((f) => (
                    <div key={f.label}>
                      <div className="text-[11px] font-semibold text-[var(--dc-text-muted)]">
                        {f.label}
                      </div>
                      <div className="text-[13px] text-[var(--dc-text-primary)] mt-0.5 tabular-nums">
                        {f.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {message.embed.imageUrl && (
                <div className="pt-1">
                  <ResilientImage
                    src={message.embed.imageUrl}
                    alt={message.embed.title}
                    maxWidthClass="max-w-full"
                    onClick={() => onOpenImage(message.embed!.imageUrl!, message.embed!.title)}
                  />
                </div>
              )}
            </div>
          )}

          {/* Interactive Poll */}
          {message.poll && (
            <div className="mt-2 max-w-[460px] rounded-lg bg-[var(--dc-sidebar)] border border-[var(--dc-divider)] p-3.5 space-y-2.5">
              <div className="flex items-start gap-2">
                <BarChart2 className="w-4 h-4 text-[var(--dc-blurple)] mt-0.5 shrink-0" />
                <div>
                  <div className="font-display font-bold text-[14.5px] text-[var(--dc-text-primary)] leading-snug">
                    {message.poll.question}
                  </div>
                  <div className="text-[11.5px] text-[var(--dc-text-muted)] mt-0.5 tabular-nums">
                    Санал асуулга · Нэг сонголт дарж саналаа өгнө үү
                  </div>
                </div>
              </div>

              {(() => {
                const totalVotes = message.poll!.options.reduce(
                  (sum, o) => sum + o.voterIds.length,
                  0,
                );
                return (
                  <div className="space-y-1.5">
                    {message.poll!.options.map((opt) => {
                      const voted = opt.voterIds.includes(currentUser.id);
                      const pct =
                        totalVotes > 0 ? Math.round((opt.voterIds.length / totalVotes) * 100) : 0;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onVotePoll(message.id, opt.id)}
                          className={`relative w-full overflow-hidden rounded-md px-3 py-2 text-left border transition-colors ${
                            voted
                              ? 'border-[var(--dc-blurple)] bg-[var(--dc-blurple)]/10'
                              : 'border-[var(--dc-divider)] bg-[var(--dc-chat)] hover:bg-[var(--dc-hover)]'
                          }`}
                        >
                          <div
                            className={`absolute inset-y-0 left-0 transition-all duration-300 pointer-events-none ${
                              voted ? 'bg-[var(--dc-blurple)]/25' : 'bg-[var(--dc-text-muted)]/12'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between gap-2 text-[13.5px]">
                            <span className="flex items-center gap-2 font-medium text-[var(--dc-text-primary)] min-w-0">
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                  voted
                                    ? 'bg-[var(--dc-blurple)] border-[var(--dc-blurple)] text-white'
                                    : 'border-[var(--dc-text-muted)]'
                                }`}
                              >
                                {voted && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                              </span>
                              <span className="truncate">{opt.label}</span>
                            </span>
                            <span className="text-[12px] font-mono tabular-nums text-[var(--dc-text-secondary)] shrink-0">
                              {opt.voterIds.length} ({pct}%)
                            </span>
                          </div>
                        </button>
                      );
                    })}
                    <div className="text-[11.5px] text-[var(--dc-text-muted)] tabular-nums pt-0.5">
                      Нийт {totalVotes} санал
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Reactions Row */}
          {message.reactions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {message.reactions.map((r) => {
                const reacted = r.userIds.includes(currentUser.id);
                return (
                  <button
                    key={r.emoji}
                    type="button"
                    onClick={() => onToggleReaction(message.id, r.emoji)}
                    className={`inline-flex items-center gap-1.5 h-[26px] px-2 rounded-[7px] text-[13px] border transition-colors ${
                      reacted
                        ? 'bg-[var(--dc-blurple-soft)] border-[var(--dc-blurple-border)] text-[var(--dc-text-primary)] font-semibold'
                        : 'bg-[var(--dc-sidebar)] border-transparent hover:border-[var(--dc-divider)] text-[var(--dc-text-secondary)]'
                    }`}
                  >
                    <span className="text-[14px] leading-none">{r.emoji}</span>
                    <span className="text-[12px] font-mono tabular-nums leading-none">
                      {r.userIds.length}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={(e) => onOpenReactionPicker(message.id, e)}
                title="Эможи нэмэх"
                aria-label="Эможи нэмэх"
                className="opacity-0 group-hover:opacity-100 inline-flex items-center justify-center w-[26px] h-[26px] rounded-[7px] bg-[var(--dc-sidebar)] text-[var(--dc-text-muted)] hover:text-[var(--dc-text-primary)] transition-opacity"
              >
                <SmilePlus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
