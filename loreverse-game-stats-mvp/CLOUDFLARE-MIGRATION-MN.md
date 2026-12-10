# Cloudflare Workers руу нүүлгэх төлөвлөгөө

## Энэ үе шатанд нэмэгдсэн

- `worker/index.ts`: Cloudflare Worker entry point.
- `/api/health`: Worker runtime-ийн health endpoint.
- `/api/config`: Supabase public config-ийг Worker-оос буцаана (Anon Key л public; Service Role Key огт гаргахгүй).
- `/api/me`: Supabase Auth JWT-г шалгаж нэвтэрсэн хэрэглэгчийн identity-г буцаана.
- `/api/ai/chat`: Supabase Auth JWT-г баталгаажуулж, OpenAI Responses API-г Worker-оос дуудна.
- `/api/genshin/showcase/:uid`: Enka.Network showcase мэдээллийг Worker-оос авна; UID 9–10 оронтой эсэхийг шалгаж cache header тохируулна.
- `GET /api/stats` болон `POST /api/stats/manual`: хэрэглэгчийн JWT-г баталгаажуулж Supabase REST API-г RLS эрхээр ашиглана.
- `AiRateLimiter`: Durable Object ашиглан хэрэглэгч бүрийн AI хүсэлтийг 60 секундэд 10-аар хязгаарлана.
- Бусад `/api/*` endpoint-уудыг түр хугацаанд `LEGACY_API_ORIGIN`-оор одоогийн backend рүү дамжуулна.
- Бусад хүсэлтүүдийг Worker Assets binding-ээр static файлаас үйлчилнэ.

## Deploy хийхээс өмнөх тохиргоо

Cloudflare Worker-ийн Settings > Variables and Secrets хэсэгт дараах утгуудыг тохируул:

- Secret: `SUPABASE_URL`
- Secret: `SUPABASE_ANON_KEY`
- Secret: `OPENAI_API_KEY`
- Variable: `OPENAI_MODEL` (сонголтоор, default нь `gpt-4.1-mini`)
- Variable: `LEGACY_API_ORIGIN`: одоогийн Render API origin, жишээ нь `https://loreverse-game-stats-api-mf0x.onrender.com`

Нууц утгуудыг GitHub source code-д commit хийж болохгүй.

## Local build / preview

```bash
cd loreverse-game-stats-mvp
npm install
npm run build
npx wrangler whoami
npx wrangler dev
```

Worker local preview хийхэд шаардлагатай secrets-ийг Wrangler secret/local vars байдлаар тохируул.

## Эхний deploy

```bash
npx wrangler deploy
```

Deploy хийсний дараа:

1. `/api/health` нь `runtime: cloudflare-workers` буцаах.
2. Supabase нэвтэрсэн хэрэглэгч `/api/ai/chat` руу хүсэлт илгээхэд AI хариу ирэх.
3. Нэг хэрэглэгч 60 секундэд 10-аас олон хүсэлт илгээвэл 429 буцах.
4. Дээр жагсаасан нүүлгэсэн endpoint-ууд Worker дээр ажиллана; бусад Steam, Riot, Marketplace, Profile, Library, Community болон Stats-ийн үлдсэн үйлдлүүд `LEGACY_API_ORIGIN`-оор Render рүү proxy хийгдэнэ.

## Нүүлгэлтийн хязгаарлалт

Энэ нь бүрэн нүүлгэлт биш, аюулгүй үе шаттай шилжилт. Нүүлгэсэн API-уудын CI build/typecheck амжилттай байх нь production secrets, RLS policy, live upstream болон хэрэглэгчийн урсгал production-д баталгаажсан гэсэн үг биш. Express route-ууд, Steam OpenID callback, Tenger Community WebSocket сервер, сервер талын файл унших хэсгүүд одоогоор Render backend дээр үлдэнэ. Tenger Community-г Durable Objects/WebSocket-д тусад нь шилжүүлнэ.

Render-ийг дараах бүх зүйл биелтэл унтрааж болохгүй:

- Бүх API route Cloudflare дээр шууд ажилладаг болсон.
- Steam OpenID callback, Marketplace admin, Supabase auth, community WebSocket шалгалт амжилттай болсон.
- Production домэйн болон frontend Worker руу чиглэсэн.
- Production smoke test болон rollback туршилт амжилттай болсон.
