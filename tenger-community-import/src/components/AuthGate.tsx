import { ShieldCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { supabase } from '../lib/supabase';

export function AuthGate() {
  const [mode, setMode] = useState<'quick' | 'login' | 'signup'>('quick');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleQuickJoin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleanName = displayName.trim() || 'Төгөлдөр';
      localStorage.setItem('loreverse_user_name', cleanName);
      const { error: authErr } = await supabase.auth.signInAnonymously({
        options: {
          data: { full_name: cleanName },
        },
      });
      if (authErr) throw authErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Нэвтрэхэд алдаа гарлаа.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const { error: loginErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (loginErr) throw loginErr;
      } else {
        const cleanName = displayName.trim() || email.split('@')[0];
        localStorage.setItem('loreverse_user_name', cleanName);
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: cleanName },
          },
        });
        if (signUpErr) throw signUpErr;
        if (!data.session) {
          setNotice('Бүртгэл үүслээ. Имэйлээ баталгаажуулаад нэвтэрнэ үү.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Нэвтрэхэд алдаа гарлаа.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.href,
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google нэвтрэлт амжилтгүй.');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#111214] p-4">
      <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#1B1D21] p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#5865F2] text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-white">LOREVERSE Community</h1>
            <p className="text-xs text-[#949BA4]">
              Supabase Auth ба 4 шатлалт RBAC эрхийн систем
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-1 rounded-lg bg-[#141518] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('quick');
              setError(null);
            }}
            className={`rounded-md py-1.5 text-xs font-semibold whitespace-nowrap ${
              mode === 'quick' ? 'bg-[#5865F2] text-white' : 'text-[#949BA4] hover:text-white'
            }`}
          >
            Шууд орох
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-md py-1.5 text-xs font-semibold whitespace-nowrap ${
              mode === 'login' ? 'bg-[#5865F2] text-white' : 'text-[#949BA4] hover:text-white'
            }`}
          >
            Нэвтрэх
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-md py-1.5 text-xs font-semibold whitespace-nowrap ${
              mode === 'signup' ? 'bg-[#5865F2] text-white' : 'text-[#949BA4] hover:text-white'
            }`}
          >
            Бүртгүүлэх
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-[#DA373C]/40 bg-[#DA373C]/10 px-3 py-2 text-xs text-[#F87171]">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-lg border border-[#23A55A]/40 bg-[#23A55A]/10 px-3 py-2 text-xs text-[#4ADE80]">
            {notice}
          </div>
        )}

        {mode === 'quick' ? (
          <form onSubmit={handleQuickJoin} className="mt-4 space-y-4">
            <div>
              <label htmlFor="quick-name" className="mb-1.5 block text-xs font-medium text-[#B5BAC1]">
                Хэрэглэгчийн нэр
              </label>
              <input
                id="quick-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Жишээ: Бат-Эрдэнэ"
                className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2.5 text-sm text-white placeholder-[#80848E] outline-none focus:border-[#5865F2]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#5865F2] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4752C4] disabled:opacity-50"
            >
              {loading ? 'Холбогдож байна...' : 'LOREVERSE-т нэвтрэх'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleEmailAuth} className="mt-4 space-y-3">
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="mb-1 block text-xs font-medium text-[#B5BAC1]">
                  Хэрэглэгчийн нэр
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Жишээ: Анужин"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
                />
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-[#B5BAC1]">
                Имэйл хаяг
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
              />
            </div>
            <div>
              <label htmlFor="auth-pass" className="mb-1 block text-xs font-medium text-[#B5BAC1]">
                Нууц үг
              </label>
              <input
                id="auth-pass"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-lg border border-white/[0.1] bg-[#141518] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#5865F2] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4752C4] disabled:opacity-50"
            >
              {loading
                ? 'Шалгаж байна...'
                : mode === 'login'
                  ? 'Имэйлээр нэвтрэх'
                  : 'Шинэ бүртгэл үүсгэх'}
            </button>
          </form>
        )}

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/[0.08]" />
          <span className="text-[11px] text-[#80848E]">эсвэл</span>
          <div className="h-px flex-1 bg-white/[0.08]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleLogin}
          className="w-full rounded-lg border border-white/[0.1] bg-[#141518] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.06] disabled:opacity-50"
        >
          Google бүртгэлээр үргэлжлүүлэх
        </button>
      </div>
    </div>
  );
}
