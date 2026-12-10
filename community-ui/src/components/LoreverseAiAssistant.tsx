import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Mic, MicOff, Volume2, VolumeX, X, Sparkles, RotateCcw } from 'lucide-react';

type ChatLine = { role: 'user' | 'assistant'; content: string };
type RecognitionResult = { results: ArrayLike<{ 0: { transcript: string } }> };
type RecognitionLike = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((event: RecognitionResult) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start: () => void; stop: () => void;
};

function getAccessToken(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !/^sb-.+-auth-token$/.test(key)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { access_token?: string; currentSession?: { access_token?: string } };
      const token = parsed.access_token ?? parsed.currentSession?.access_token;
      if (token) return token;
    }
  } catch { /* Ignore malformed local session data. */ }
  return null;
}

export function LoreverseAiAssistant() {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<ChatLine[]>([
    { role: 'assistant', content: 'Сайн уу! Би LOREVERSE AI. Тоглоом, анимэ болон бусад асуултад чинь Монгол хэлээр тусална. Юу асуух вэ?' }
  ]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const feedRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<RecognitionLike | null>(null);

  useEffect(() => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines, open]);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    recognitionRef.current?.stop();
  }, []);

  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) {
      setError('Энэ хөтөч дуугаар унших боломжгүй байна.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'mn-MN';
    utterance.rate = 0.96;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    const voices = window.speechSynthesis.getVoices();
    const mongolian = voices.find((voice) => voice.lang.toLowerCase().startsWith('mn'));
    if (mongolian) utterance.voice = mongolian;
    window.speechSynthesis.speak(utterance);
  };

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const SpeechRecognitionCtor = (window as Window & { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike }).SpeechRecognition
      ?? (window as Window & { webkitSpeechRecognition?: new () => RecognitionLike }).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setError('Энэ хөтөч яриа таних боломжгүй байна. Chrome ашиглах эсвэл текстээр бичнэ үү.');
      return;
    }
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'mn-MN';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) setDraft((current) => current ? current + ' ' + transcript : transcript);
    };
    recognition.onerror = () => {
      setError('Дуу танихад алдаа гарлаа. Микрофоны зөвшөөрлөө шалгана уу.');
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setError('');
    setListening(true);
    try { recognition.start(); } catch { setListening(false); setError('Микрофон эхлүүлэх боломжгүй байна.'); }
  };

  const send = async () => {
    const message = draft.trim();
    if (!message || busy) return;
    const token = getAccessToken();
    if (!token) {
      setError('AI ашиглахын тулд эхлээд LOREVERSE аккаунтаараа нэвтэрнэ үү.');
      return;
    }
    const nextLines: ChatLine[] = [...lines, { role: 'user', content: message }];
    setLines(nextLines);
    setDraft('');
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message,
          history: nextLines.slice(-13, -1).map(({ role, content }) => ({ role, content }))
        })
      });
      const payload = await response.json() as { answer?: string; error?: string };
      if (!response.ok || !payload.answer) throw new Error(payload.error || 'AI хариу өгөх боломжгүй байна.');
      setLines((current) => [...current, { role: 'assistant', content: payload.answer! }]);
      speak(payload.answer);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Холболтын алдаа гарлаа.');
    } finally {
      setBusy(false);
    }
  };

  const clearChat = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setLines([{ role: 'assistant', content: 'Шинэ яриа эхэллээ. Юу ярилцах вэ?' }]);
    setError('');
  };

  return (
    <>
      <button type="button" onClick={() => setOpen((value) => !value)} aria-label="LOREVERSE AI туслах нээх"
        className="fixed bottom-5 right-5 z-[80] h-14 w-14 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-2xl shadow-indigo-950/40 flex items-center justify-center hover:scale-105 transition-transform border border-white/20">
        {open ? <X className="w-6 h-6" /> : <span className="text-2xl" aria-hidden="true">✦</span>}
      </button>
      {open && (
        <section aria-label="LOREVERSE AI анимэ туслах" className="fixed bottom-24 right-4 sm:right-5 z-[80] w-[min(390px,calc(100vw-2rem))] h-[min(650px,calc(100dvh-8rem))] rounded-2xl overflow-hidden border border-violet-300/20 bg-[#171521] text-slate-100 shadow-2xl flex flex-col">
          <header className="px-4 py-3 flex items-center gap-3 bg-gradient-to-r from-[#292044] to-[#20203a] border-b border-white/10">
            <div className="w-14 h-14 shrink-0 rounded-xl bg-gradient-to-br from-violet-300/20 to-indigo-400/10 border border-violet-200/20 overflow-hidden">
              <svg viewBox="0 0 96 96" role="img" aria-label="LOREVERSE AI анимэ дүр" className="w-full h-full">
                <defs><linearGradient id="hair" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#c4a5ff"/><stop offset="1" stopColor="#6354c7"/></linearGradient></defs>
                <path d="M17 83Q5 39 23 17Q45-3 70 16Q96 35 79 84L68 70H28Z" fill="url(#hair)"/>
                <path d="M26 42Q25 20 48 20Q73 20 72 47L68 69Q48 87 29 68Z" fill="#f6d8d1"/>
                <path d="M24 43Q23 17 49 17Q68 17 75 38Q61 34 55 27Q45 41 25 48Z" fill="url(#hair)"/>
                <path d="M33 51Q40 45 45 51M54 51Q61 45 66 51" fill="none" stroke="#493c7b" strokeWidth="3" strokeLinecap="round"/>
                <circle cx="40" cy="55" r="3" fill="#5549a5"/><circle cx="60" cy="55" r="3" fill="#5549a5"/>
                <path d="M44 65Q49 69 55 65" fill="none" stroke="#c47d91" strokeWidth="2" strokeLinecap="round"/>
                <path d="M20 42Q9 55 19 77M75 39Q88 55 78 78" fill="none" stroke="#d7c6ff" strokeWidth="5" strokeLinecap="round"/>
                <path d="M29 78Q48 67 68 78L79 96H16Z" fill="#7665c9"/>
                <circle cx="78" cy="18" r="5" fill="#a5f3fc"/><path d="M78 8V3M88 18H93" stroke="#a5f3fc" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-bold tracking-wide">LOREVERSE AI</div>
              <div className="text-xs text-violet-200/80 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"/> Монгол хэлний анимэ туслах</div>
            </div>
            <button type="button" onClick={clearChat} title="Яриаг цэвэрлэх" className="p-2 rounded-lg hover:bg-white/10"><RotateCcw className="w-4 h-4"/></button>
            <button type="button" onClick={() => { window.speechSynthesis?.cancel(); setSpeaking(false); setOpen(false); }} aria-label="Хаах" className="p-2 rounded-lg hover:bg-white/10"><X className="w-4 h-4"/></button>
          </header>
          <div ref={feedRef} className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 bg-[radial-gradient(ellipse_at_top,_rgba(113,83,190,.13),_transparent_65%)]">
            {lines.map((line, index) => (
              <div key={index} className={`flex ${line.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-3 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${line.role === 'user' ? 'bg-indigo-600 text-white rounded-br-md' : 'bg-white/[0.07] border border-white/[0.07] text-slate-100 rounded-bl-md'}`}>
                  {line.content}
                  {line.role === 'assistant' && <button type="button" onClick={() => speak(line.content)} title="Хариултыг унших" className="ml-2 inline-flex align-middle text-violet-200 hover:text-white"><Volume2 className="w-3.5 h-3.5"/></button>}
                </div>
              </div>
            ))}
            {busy && <div className="text-xs text-violet-200 animate-pulse">LOREVERSE AI хариулт бэлдэж байна…</div>}
          </div>
          {error && <div role="alert" className="mx-3 mb-2 text-xs text-rose-300">{error}</div>}
          <div className="p-3 border-t border-white/10 bg-[#1d1b2a]">
            <div className="flex items-end gap-2 rounded-xl bg-white/[0.07] border border-white/10 p-2">
              <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(); } }}
                placeholder="Монгол хэлээр асуултаа бич…" rows={2} className="flex-1 min-w-0 resize-none bg-transparent outline-none text-sm placeholder:text-slate-500 px-1 py-1"/>
              <button type="button" onClick={toggleListening} title={listening ? 'Дуу танилтыг зогсоох' : 'Дуугаар асуух'} className={`p-2 rounded-lg ${listening ? 'bg-rose-500 text-white' : 'text-violet-200 hover:bg-white/10'}`}>{listening ? <MicOff className="w-4 h-4"/> : <Mic className="w-4 h-4"/>}</button>
              <button type="button" onClick={() => { window.speechSynthesis?.cancel(); setSpeaking(false); }} title="Дууг зогсоох" className="p-2 rounded-lg text-violet-200 hover:bg-white/10"><VolumeX className="w-4 h-4"/></button>
              <button type="button" disabled={!draft.trim() || busy} onClick={() => void send()} aria-label="Илгээх" className="p-2 rounded-lg bg-indigo-600 text-white disabled:opacity-40 hover:bg-indigo-500"><Send className="w-4 h-4"/></button>
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500"><span className="flex items-center gap-1"><Sparkles className="w-3 h-3"/> Хариулт Монгол хэлээр</span><span>{listening ? 'Сонсож байна…' : speaking ? 'Ярьж байна…' : 'Enter илгээх · Shift+Enter шинэ мөр'}</span></div>
          </div>
        </section>
      )}
    </>
  );
}
