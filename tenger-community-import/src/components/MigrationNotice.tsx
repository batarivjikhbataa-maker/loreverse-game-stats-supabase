import { Check, Copy, Database, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';

interface MigrationNoticeProps {
  errorMessage?: string;
  onRetry: () => void;
  onSignOut: () => void;
}

export function MigrationNotice({
  errorMessage,
  onRetry,
  onSignOut,
}: MigrationNoticeProps) {
  const [sql, setSql] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/supabase/migration-sql')
      .then((r) => r.json())
      .then((d: { sql?: string }) => {
        if (d.sql) setSql(d.sql);
      })
      .catch(() => undefined);
  }, []);

  const handleCopy = async () => {
    if (!sql) return;
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#111214] p-4">
      <div className="w-full max-w-2xl rounded-xl border border-white/[0.08] bg-[#1B1D21] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F0B232]/15 text-[#F0B232]">
              <Database className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                Supabase Migration шаардлагатай
              </h1>
              <p className="text-xs text-[#949BA4]">
                Supabase Auth амжилттай холбогдлоо · Тусгаарлагдсан{' '}
                <code className="font-mono text-[#DBDEE1]">loreverse_community_*</code> хүснэгтүүдийг үүсгэнэ үү
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="rounded-md px-2.5 py-1 text-xs text-[#949BA4] hover:bg-white/[0.08] hover:text-white"
          >
            Гарах
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-white/[0.08] bg-[#141518] p-4 text-xs leading-relaxed text-[#DBDEE1]">
          <p>
            Одоо байгаа LOREVERSE Game болон хуучин хүснэгтүүдийг өөрчлөхгүйн тулд шинэ
            Community RBAC систем нь{' '}
            <code className="font-mono text-[#949CF7]">loreverse_community_*</code> гэсэн
            тусгаарлагдсан хүснэгтүүдийг ашиглана.
          </p>
          {errorMessage && (
            <p className="mt-2 font-mono text-[11px] text-[#F0B232]">{errorMessage}</p>
          )}
          <ol className="mt-3 list-decimal space-y-1 pl-4 text-[#B5BAC1]">
            <li>Доорх SQL Migration кодыг хуулна уу.</li>
            <li>Supabase Dashboard → SQL Editor цэс рүү орж ажиллуулна уу.</li>
            <li>Дараа нь "Дахин шалгах" товчийг дарна уу.</li>
          </ol>
        </div>

        {sql && (
          <pre className="mt-4 max-h-56 overflow-auto rounded-lg border border-white/[0.08] bg-[#111214] p-3 font-mono text-[11px] text-[#949BA4]">
            {sql}
          </pre>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!sql}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#141518] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.06] disabled:opacity-40"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#23A55A]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'SQL хуулсан' : 'SQL Migration хуулах'}</span>
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="flex items-center gap-1.5 rounded-lg bg-[#5865F2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4752C4]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Дахин шалгах</span>
          </button>
        </div>
      </div>
    </div>
  );
}
