import { ShieldCheck, ExternalLink } from 'lucide-react';

// Keep authentication on the same origin as the embedded Community app so
// the Supabase session is shared with /community-app/ through same-origin storage.
const LOREVERSE_PROFILE_URL = '/?section=profiles&returnTo=%2Fcommunity-app%2F';

export function AuthGate() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#111214] p-4">
      <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#1B1D21] p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#5865F2] text-white">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-lg font-bold text-white">LOREVERSE Community</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#949BA4]">
          Community ашиглахын тулд үндсэн LOREVERSE профайлаараа нэвтэрнэ үү.
          Шинэ Community аккаунт үүсгэх шаардлагагүй.
        </p>
        <a
          href={LOREVERSE_PROFILE_URL}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#5865F2] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#4752C4]"
        >
          <span>Нэвтрэх / Профайл руу очих</span>
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}
