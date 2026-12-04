# LOREVERSE — Discord маягийн Монгол Чат & Nitro Чимэглэлийн Апп

## Файлын бүтэц
- `index.html` — Үндсэн аппликейшн (Серверүүд, сувгууд, бодит цагийн чат, Nitro чимэглэл, гишүүдийн карт)
- `css/style.css` — `#0B0B12` болон `#7C3AED` өнгөний систем, Avatar Decoration хөдөлгөөнт хүрээ, гар утасны responsive загвар
- `js/config.js` — Supabase холболтын тохиргоо
- `js/app.js` — Чат, суваг солих, чимэглэл сонгох, `localStorage` болон Supabase Realtime логик
- `supabase/schema.sql` — Supabase SQL Editor дээр хуулж ажиллуулах хүснэгтийн бүтэц

## Хэрхэн ажиллуулах вэ?
1. **Шууд турших (Локал горим):** ZIP файлыг задлаад `index.html` файлыг хөтөч дээр нээнэ. Мессеж болон сонгосон чимэглэлүүд таны хөтөч дээр хадгалагдана.
2. **Олон хэрэглэгч зэрэг чатладаг болгох (Supabase Realtime):**
   - Supabase төслийнхөө **SQL Editor** руу орж `supabase/schema.sql` доторх кодыг ажиллуулна.
   - `js/config.js` файл дотор `SUPABASE_URL` болон `SUPABASE_ANON_KEY` утгуудыг оруулна.
   - Cloudflare Pages, GitHub Pages эсвэл Capacitor Android апп руу шууд байршуулна.
