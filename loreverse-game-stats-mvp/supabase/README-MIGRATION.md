# LOREVERSE GAME — Supabase Integration & Migration Guide

## Зорилтот төсөл
- **Supabase Project ID**: `nfacspfctvunwbxtvvyi`
- **URL**: `https://nfacspfctvunwbxtvvyi.supabase.co`

## 1. Аюулгүй байдлын баталгаа
- Одоо байгаа production хүснэгтүүдийг (жишээ нь `marketplace_listings` болон үндсэн LOREVERSE хүснэгтүүд) **огт устгахгүй, өөрчлөхгүй**.
- Бүх шинэ хүснэгтүүд (`game_profiles`, `game_library`, `game_stats`, `game_marketplace_listings`, `game_marketplace_reports`) `auth.users(id)` UUID-тай холбогдож, RLS (`auth.uid()`) бодлоготой ажиллана.
- `SUPABASE_SERVICE_ROLE_KEY` нь зөвхөн серверийн `process.env`-д хадгалагдах бөгөөд frontend руу хэзээ ч илгээгдэхгүй.

## 2. Migration ажиллуулах заавар
Production өгөгдөлд санамсаргүй өөрчлөлт хийхгүйн тулд migration-ийг эхлээд SQL Editor эсвэл `supabase db push`-оор шалгаж ажиллуулна:

1. Supabase Dashboard -> `nfacspfctvunwbxtvvyi` -> **SQL Editor** нээнэ.
2. `loreverse-game-stats-mvp/supabase/migrations/20261201000000_loreverse_game_platform.sql` файлын агуулгыг хуулж ажиллуулна.
3. Дараах environment variable-уудыг серверт тохируулна:
   - `SUPABASE_URL=https://nfacspfctvunwbxtvvyi.supabase.co`
   - `SUPABASE_ANON_KEY=<publishable_anon_key>`
   - `SUPABASE_SERVICE_ROLE_KEY=<service_role_key>` (админ баталгаажуулалт ба албан ёсны API статистик sync-д)
   - `MARKETPLACE_ADMIN_USER_ID=<админ хэрэглэгчийн Supabase auth.users(id) UUID>`
   - `STEAM_API_KEY=<сонголтоор — зөвхөн CS2/Dota 2 зэрэг Steam тоглоомын албан ёсны статистик татахад>`
   - `OPENAI_API_KEY=<сонголтоор — LOREVERSE AI туслахад>`
