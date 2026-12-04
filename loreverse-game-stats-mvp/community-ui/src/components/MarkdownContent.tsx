import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Channel, UserProfile } from '../types';
import { isSafeHttpUrl } from '../utils/format';

interface MarkdownContentProps {
  content: string;
  users: Record<string, UserProfile>;
  channels: Channel[];
  highlightQuery?: string;
  onMentionClick?: (user: UserProfile, e: React.MouseEvent<HTMLElement>) => void;
  onChannelClick?: (channelId: string) => void;
}

const CodeBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-1.5 max-w-2xl rounded-md border border-[var(--dc-divider)] bg-[var(--dc-code-bg)] overflow-hidden text-[13px]">
      <div className="flex items-center justify-between px-3 py-1 border-b border-[var(--dc-divider)] text-[11px] text-[var(--dc-text-muted)]">
        <span className="font-mono lowercase">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--dc-hover)] text-[var(--dc-text-secondary)] transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-[var(--dc-green)]" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Хуулсан' : 'Хуулах'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto dc-scroll font-mono text-[12.5px] leading-[1.5] text-[var(--dc-text-normal)] select-text">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownContent: React.FC<MarkdownContentProps> = ({
  content,
  users,
  channels,
  highlightQuery,
  onMentionClick,
  onChannelClick,
}) => {
  if (!content) return null;

  // Split triple-backtick code blocks safely
  const segments: Array<{ type: 'text' | 'codeblock'; lang?: string; value: string }> = [];
  const blockRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: content.slice(lastIndex, match.index) });
    }
    segments.push({
      type: 'codeblock',
      lang: match[1] || '',
      value: match[2].replace(/\n$/, ''),
    });
    lastIndex = blockRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    segments.push({ type: 'text', value: content.slice(lastIndex) });
  }

  const allUsers = Object.values(users);

  const highlightText = (text: string, keyPrefix: string): React.ReactNode => {
    const q = highlightQuery?.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark
          key={`${keyPrefix}_hl_${idx}`}
          className="bg-[#f0b232]/35 text-[var(--dc-text-primary)] rounded-[2px] px-0.5"
        >
          {part}
        </mark>
      ) : (
        <React.Fragment key={`${keyPrefix}_tx_${idx}`}>{part}</React.Fragment>
      ),
    );
  };

  const renderInline = (line: string, lineKey: string): React.ReactNode[] => {
    const tokenRegex =
      /(\*\*[^*]+\*\*|\*[^*\n]+\*|~~[^~]+~~|`[^`\n]+`|https?:\/\/[^\s<]+|@[\p{L}\p{N}_.-]+|#[\p{L}\p{N}_-]+)/gu;

    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    let m: RegExpExecArray | null;
    let idx = 0;

    while ((m = tokenRegex.exec(line)) !== null) {
      if (m.index > cursor) {
        nodes.push(
          <React.Fragment key={`${lineKey}_t_${idx++}`}>
            {highlightText(line.slice(cursor, m.index), `${lineKey}_${idx}`)}
          </React.Fragment>,
        );
      }

      const token = m[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        nodes.push(
          <strong key={`${lineKey}_b_${idx++}`} className="font-semibold text-[var(--dc-text-primary)]">
            {highlightText(token.slice(2, -2), `${lineKey}_${idx}`)}
          </strong>,
        );
      } else if (token.startsWith('*') && token.endsWith('*')) {
        nodes.push(
          <em key={`${lineKey}_i_${idx++}`} className="italic">
            {highlightText(token.slice(1, -1), `${lineKey}_${idx}`)}
          </em>,
        );
      } else if (token.startsWith('~~') && token.endsWith('~~')) {
        nodes.push(
          <del key={`${lineKey}_s_${idx++}`} className="line-through text-[var(--dc-text-muted)]">
            {highlightText(token.slice(2, -2), `${lineKey}_${idx}`)}
          </del>,
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        nodes.push(
          <code
            key={`${lineKey}_c_${idx++}`}
            className="px-1.5 py-[1px] mx-[1px] rounded-[3px] bg-[var(--dc-code-bg)] border border-[var(--dc-divider)] font-mono text-[0.86em] text-[var(--dc-text-primary)]"
          >
            {token.slice(1, -1)}
          </code>,
        );
      } else if (token.startsWith('http://') || token.startsWith('https://')) {
        if (isSafeHttpUrl(token)) {
          nodes.push(
            <a
              key={`${lineKey}_u_${idx++}`}
              href={token}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#00a8fc] hover:underline break-all"
            >
              {token}
            </a>,
          );
        } else {
          nodes.push(<React.Fragment key={`${lineKey}_u_${idx++}`}>{token}</React.Fragment>);
        }
      } else if (token.startsWith('@')) {
        const handle = token.slice(1).toLowerCase();
        const found = allUsers.find(
          (u) => u.displayName.toLowerCase() === handle || u.username.toLowerCase() === handle,
        );
        if (found) {
          nodes.push(
            <button
              key={`${lineKey}_m_${idx++}`}
              type="button"
              onClick={(e) => onMentionClick?.(found, e)}
              className="inline px-1 py-[0.5px] rounded-[3px] bg-[var(--dc-blurple-soft)] text-[#c9cdfb] dark:text-[#c9cdfb] hover:bg-[var(--dc-blurple)] hover:text-white font-medium transition-colors"
            >
              @{found.displayName}
            </button>,
          );
        } else {
          nodes.push(
            <span
              key={`${lineKey}_m_${idx++}`}
              className="px-1 py-[0.5px] rounded-[3px] bg-[var(--dc-blurple-soft)] text-[var(--dc-blurple)] font-medium"
            >
              {token}
            </span>,
          );
        }
      } else if (token.startsWith('#')) {
        const chName = token.slice(1).toLowerCase();
        const ch = channels.find((c) => c.name.toLowerCase() === chName);
        if (ch && ch.type !== 'voice') {
          nodes.push(
            <button
              key={`${lineKey}_ch_${idx++}`}
              type="button"
              onClick={() => onChannelClick?.(ch.id)}
              className="inline px-1 py-[0.5px] rounded-[3px] bg-[var(--dc-blurple-soft)] text-[#c9cdfb] hover:bg-[var(--dc-blurple)] hover:text-white font-medium transition-colors"
            >
              #{ch.name}
            </button>,
          );
        } else {
          nodes.push(<React.Fragment key={`${lineKey}_ch_${idx++}`}>{token}</React.Fragment>);
        }
      }

      cursor = tokenRegex.lastIndex;
    }

    if (cursor < line.length) {
      nodes.push(
        <React.Fragment key={`${lineKey}_end`}>
          {highlightText(line.slice(cursor), `${lineKey}_end`)}
        </React.Fragment>,
      );
    }

    return nodes;
  };

  return (
    <div className="break-words select-text text-[var(--dc-text-normal)] leading-[1.42]">
      {segments.map((seg, i) => {
        if (seg.type === 'codeblock') {
          return <CodeBlock key={`cb_${i}`} lang={seg.lang ?? ''} code={seg.value} />;
        }
        const lines = seg.value.split('\n');
        return (
          <React.Fragment key={`txt_${i}`}>
            {lines.map((line, li) => (
              <React.Fragment key={`ln_${i}_${li}`}>
                {renderInline(line, `ln_${i}_${li}`)}
                {li < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
          </React.Fragment>
        );
      })}
    </div>
  );
};
