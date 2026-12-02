# LOREVERSE — Genshin Impact Data Foundation (MN)

## Goal
Build a Mongolian Genshin Impact information area inside LOREVERSE. Visitors should be able to browse LOREVERSE-authored guides and independently licensed game data without needing to leave the site for ordinary reference tasks.

## Verified source boundaries (2026-12-02)
- Official news source: https://genshin.hoyoverse.com/en/news/
- Official notices source: https://www.hoyolab.com/official/1/notices
- HoYoverse Terms of Service: https://genshin.hoyoverse.com/en-us/company/terms
- The current HoYoverse terms state that its services/content are protected IP and prohibit copying, scraping, displaying, framing, or redistributing content without express prior written permission. Therefore this project must NOT scrape the official site, mirror full articles, hotlink/rehost official artwork, or iframe official pages unless written permission or an applicable explicit license is obtained.
- Community-maintained static game-data API: https://github.com/genshindev/api (hosted at https://genshin.jmp.blue). Its own documentation describes it as fan-made and says it serves static game data; it is NOT an official HoYoverse API and does not provide live player-account data. Verify its current license, attribution requirements, availability, and asset terms before production use.

## Product rules
1. Keep the existing WordPress home page, Featured Game banner, and 10-game catalogue intact.
2. Add a dedicated Genshin area with Mongolian navigation: Тойм, Дүрүүд, Зэвсэг, Artifact, Материал, Дайсан, Хөтөч, Мэдээ.
3. Mark every dataset with provenance: source name, source URL, license/permission status, language, last checked time, and whether it is official, community-maintained, or LOREVERSE-authored.
4. Never label community data as official. Never mark user-entered data as verified.
5. Use LOREVERSE-authored Mongolian summaries and guides. For official announcements, show only content that is permitted to republish; otherwise show a short independently written description plus source title/date/link, subject to legal review, without copying article body or artwork.
6. Do not request or store HoYoverse passwords, session cookies, authentication tokens, or other credentials. UID lookup must use a documented, permitted public interface and must be labelled third-party if applicable.

## Proposed backend contract
- GET /api/games/genshin/overview
- GET /api/games/genshin/catalog/:type where type is characters | weapons | artifacts | materials | enemies
- GET /api/games/genshin/catalog/:type/:slug
- GET /api/games/genshin/news (only from an approved feed/API or a manually curated source registry; no scraping of HoYoverse pages)
- GET /api/games/genshin/status (source health, provenance, last successful sync)

All public endpoints should use bounded timeouts, rate limits, input allowlists, response validation, caching, and graceful stale-data fallback. No arbitrary upstream URL proxying.

## Proposed data model
- game_data_sources: game_id, source_key, source_name, source_url, source_type, license_url, permission_status, attribution_text, enabled
- game_catalog_items: game_id, entity_type, slug, source_key, source_item_id, language, payload_json, image_url, fetched_at, content_hash
- game_news_items: game_id, source_key, external_id, title, category, published_at, source_url, summary_mn, permission_status, fetched_at
- game_sync_runs: source_key, started_at, finished_at, status, records_seen, records_changed, error_code

Apply RLS so public reads expose only approved published catalogue/news records; writes are server-only. Never expose Supabase service-role credentials.

## Implementation sequence
1. Source/license gate: verify the selected community dataset license and image rights; obtain written HoYoverse permission before republishing official text/artwork or scraping official services.
2. Database migration: add provenance-aware source, catalogue, news, and sync-run tables with indexes and RLS.
3. Backend: add typed Genshin routes and a controlled adapter for the approved data source; validate upstream JSON and cache it.
4. Frontend: add a responsive Genshin subpage and catalogue views, keeping the existing WordPress design language.
5. Tests: schema validation, source attribution, stale cache, upstream timeout, unsupported type/slug, and RLS/public-read behavior.
6. Release only after migration, environment configuration, tests, and production smoke checks.

## Acceptance criteria
- User can browse characters, weapons, artifacts, materials, and enemies inside LOREVERSE.
- Every item visibly identifies its data source and provenance.
- No content is falsely labelled as official.
- No prohibited scraping, full-article copying, iframe framing, or unlicensed artwork redistribution.
- Mobile and desktop layouts work.
- If an upstream source fails, cached data remains readable and its stale timestamp is shown.
- Production deployment is not considered complete until the migration and smoke tests are confirmed.
