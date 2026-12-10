# LOREVERSE GAME — Supabase Auth & PostgreSQL

Node.js + TypeScript + Express + Supabase (`nfacspfctvunwbxtvvyi`) дээр суурилсан LOREVERSE Game платформ.

## Шаардлага
- Node.js 22+
- Supabase төсөл: `nfacspfctvunwbxtvvyi` (`SUPABASE_URL`, `SUPABASE_ANON_KEY` эсвэл `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- Админ эрх: `MARKETPLACE_ADMIN_USER_ID` (админ хэрэглэгчийн Supabase `auth.users(id)` UUID)
- Сонголтоор: `STEAM_LINK_STATE_SECRET` (32+ тэмдэгт), `STEAM_API_KEY` (зөвхөн Steam тоглоомын албан ёсны статистик татахад), `OPENAI_API_KEY` (LOREVERSE AI)

## Ажиллуулах
1. Supabase SQL Editor дээр `supabase/migrations/20261201000000_loreverse_game_platform.sql` файлыг ажиллуулна.
2. `npm install`
3. `.env.example`-ийг `.env` болгон хуулж `SUPABASE_ANON_KEY` (эсвэл `SUPABASE_PUBLISHABLE_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, `MARKETPLACE_ADMIN_USER_ID`, `STEAM_LINK_STATE_SECRET` (32+ тэмдэгт) утгуудыг тохируулна.
4. `npm run dev`
5. `http://localhost:3000` нээнэ.

## Render Deployment
- Одоо байгаа `loreverse-game-stats-api-mf0x` service дээр `batarivjikhbataa-maker/loreverse-game-stats-supabase` (`main`, `rootDir: loreverse-game-stats-mvp`) репозиторио холбоно; давхар шинэ service үүсгэхгүй.

## Хэрэгжсэн боломжууд
- **Supabase Auth**: LOREVERSE бүртгэлээр нэвтрэх (`Authorization: Bearer` JWT баталгаажуулалт, `auth.uid()` UUID холбоос).
- **Game Profiles**: Нэг хэрэглэгч олон тоглоомын профайл үүсгэж удирдах, Supabase Storage (`game-assets`) руу avatar хуулах.
- **Game Library**: Тоглоом нэмэх, засах, устгах, платформ болон төлөвөөр хайх/шүүх.
- **Game Stats**: Албан ёсны API-тай Steam тоглоомд `STEAM_API_KEY`-ээр баталгаажсан цаг татах; бусад тоглоомд гараар статистик оруулах (`verified = false`).
- **Game Marketplace**: Одоо байгаа `marketplace_listings`-аас тусдаа `game_marketplace_listings` хүснэгт, зар үүсгэх/засах/устгах/мэдээлэх, болон `MARKETPLACE_ADMIN_USER_ID`-тэй яг таарах баталгаажсан Supabase JWT-ээр админ шалгалт хийнэ (`reviewed_by`-д админы UID бичигдэнэ).
- **Community**: Нийтийн тоглогчдын профайл хайх, шүүх.
- **RLS ба Аюулгүй байдал**: Бүх хүснэгтэд `auth.uid()` RLS идэвхтэй, `SUPABASE_SERVICE_ROLE_KEY` зөвхөн серверт хадгалагдана.
## LOREVERSE AI — Монгол анимэ туслах
- Community UI-ийн баруун доод буланд байрлах ✦ товчоор 2D анимэ дүртэй туслахыг нээнэ.
- Supabase-д нэвтэрсэн хэрэглэгч /api/ai/chat endpoint-оор асуулт илгээнэ. Endpoint нь одоо байгаа Supabase JWT баталгаажуулалт болон rate limit-ийг ашиглана.
- AI хариулт Монгол хэлээр гарна; сүүлийн 12 хүртэлх харилцан ярианы мөрийг контекст болгон дамжуулна. Энэ контекст одоогоор тухайн хөтчийн санах ойд байна, төхөөрөмж хооронд синк хийхгүй.
- Сервер дээр OPENAI_API_KEY тохируулна. Сонголтоор OPENAI_MODEL тохируулж болно; default нь gpt-4.1-mini. API key-г frontend-д бүү байршуул.
- Дуугаар асуух нь browser-ийн Web Speech Recognition-ийг, хариултыг унших нь browser-ийн Speech Synthesis-ийг ашиглана. Монгол хэлний танилт болон Монгол TTS дуу хоолой нь хэрэглэгчийн browser/OS дэмжлэгээс хамаарна; дэмжлэггүй үед текст чат ажиллана.
- Хөгжүүлэлтийн шалгалт: npm run typecheck (API workspace), мөн npm --prefix community-ui run lint ба npm --prefix community-ui run build.
