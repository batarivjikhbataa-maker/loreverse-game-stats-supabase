# LOREVERSE GAME

LOREVERSE Supabase Auth болон PostgreSQL (`nfacspfctvunwbxtvvyi`) дээр суурилсан тоглоомын профайл, тоглоомын сан, статистик, зах зээл болон нийгэмлэгийн платформ.

## Source code
Бүх эх код `loreverse-game-stats-mvp/` хавтаст байрлана:

- Монгол заавар: [README-MN.md](loreverse-game-stats-mvp/README-MN.md)
- Supabase migration ба заавар: [supabase/README-MIGRATION.md](loreverse-game-stats-mvp/supabase/README-MIGRATION.md)
- Node.js тохиргоо: [package.json](loreverse-game-stats-mvp/package.json)
- Вэб интерфэйс: [public/index.html](loreverse-game-stats-mvp/public/index.html)
- Сервер: [src/app.ts](loreverse-game-stats-mvp/src/app.ts) / [src/server.ts](loreverse-game-stats-mvp/src/server.ts)

## Local development
```bash
cd loreverse-game-stats-mvp
npm install
cp ../.env.example .env
npm run dev
```

`.env` дотор `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MARKETPLACE_ADMIN_USER_ID` утгуудыг тохируулна. Нууц түлхүүрийг GitHub-д бүү байршуул.