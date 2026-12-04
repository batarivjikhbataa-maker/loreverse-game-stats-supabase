# LOREVERSE Community — Supabase PostgreSQL Интеграцийн Аудит ба Migration Төлөвлөгөө

**Supabase Project Ref:** `nfacspfctvunwbxtvvyi`  
**Supabase URL:** `https://nfacspfctvunwbxtvvyi.supabase.co`  
**Төлөв:** Кодын бүрэн аудит хийгдэж, Fail-Closed хадгалалт болон Schema Audit хамгаалалт хэрэгжүүлэгдсэн. Production өгөгдлийн сан ба хүснэгтийн бүтэц **огт өөрчлөгдөөгүй**.

---

## 1. Live Supabase Схемийн Read-Only Аудитын Үр Дүн

Publishable түлхүүрээр (`SUPABASE_PUBLISHABLE_KEY`) зөвхөн унших (`GET /rest/v1/<table>?select=*&limit=0`) шалгалт хийхэд дараах бодит байдал баталгаажлаа:

### 1.1 Production дээр бодитоор оршин байгаа 7 хүснэгт (`nfacspfctvunwbxtvvyi`)
| Хүснэгтийн нэр | PostgREST хариу | Бодит төлөв |
|---|---|---|
| `community_servers` | `HTTP 401` (`42501`: `permission denied for function community_is_member`) | Оршин байгаа, RLS/helper function-оор хамгаалагдсан |
| `community_server_members` | `HTTP 200 []` | Оршин байгаа |
| `community_channels` | `HTTP 200 []` | Оршин байгаа |
| `community_messages` | `HTTP 200 []` | Оршин байгаа |
| `community_invites` | `HTTP 200 []` | Оршин байгаа |
| `direct_messages` | `HTTP 401` (`42501`: `permission denied for table direct_messages`) | Оршин байгаа, `anon` хандалт хаалттай |
| `profiles` | `HTTP 200 []` | Оршин байгаа (`id = auth.uid()`) |

### 1.2 OpenAPI / Баганын Схем Хязгаарлалт
- `GET /rest/v1/` (PostgREST OpenAPI schema listing) нь Publishable key-ээр **`HTTP 401 {"message":"Secret API key required"}`** буцааж байна.
- Орчны хувьсагчид (`SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`) тохируулагдаагүй тул дээрх 7 хүснэгтийн яг аль баганууд, ямар data type, NOT NULL / FK / default / RLS policy-тай байгааг серверээс автоматаар унших боломжгүй байна.
- Иймд **таамгаар SQL/PostgREST бичилт хийхгүй** бөгөөд `src/services/supabaseCommunityRepo.ts` дотор `SCHEMA_UNVERIFIED` хамгаалалт (`assertPostgresWritePreconditions`) идэвхтэй байна.

### 1.3 Репо дахь Migration ба Production Хүснэгтийн Зөрүү
Репо доторх `supabase/migrations/20261124_loreverse_community_rls_search.sql` файл нь production-д **огт ажиллаагүй** хүснэгтийн нэрс ашигладаг (`HTTP 404 PGRST205`):
- `servers`, `server_roles`, `server_members`, `channels`, `direct_threads`, `messages`, `message_reactions`, `custom_emojis`, `audit_logs` -> бүгд **`404 PGRST205`** (production-д байхгүй).
- Түүнчлэн `server.ts` нь одоогоор JSON store дотор дараах нэмэлт бүтцийг хадгалж байна:
  - `roles` (`ServerRole[]`), `memberRoles`, `customEmojis`, `bannedUserIds`, `auditLogs`, `categories`, `categoryColors`
  - `threads` (`ChannelThread[]`), `departedDefaultServers`
  - `directThreads` (`lastReadAt` map)
  - `cosmeticCollections`, `cosmeticNotifications`, `uploadedFiles`, `revokedSessionIds`, `websiteAccounts`

---

## 2. `server.ts` ба `storePersistence.ts` Бүрэн Аудит

### 2.1 JSON Store Механизмууд ба Илэрсэн Өгөгдөл Алдах Эрсдэлүүд (Засагдсан)
1. **`loadStore()` (`server.ts:488`)**:
   - `.data/huree-store.json` уншина; файл байхгүй бол `createSeedStore()` ашиглан seed дата (`user-temuulen`, `srv-tech`, `srv-gaming`, `srv-creative`, `ch-*`, `msg-*`) үүсгэнэ.
   - **Зөрүү:** Seed ID-ууд нь RFC-4122 UUID биш (`'srv-tech'`, `'user-temuulen'`, `'msg-welcome-1'`) тул PostgreSQL `uuid` баганад шууд бичих боломжгүй.
2. **`withAdvisoryFileLockSync()` (`src/utils/storePersistence.ts`)**:
   - **Өмнөх эрсдэл:** 1200ms түгжээ хүлээгээд авч чадаагүй тохиолдолд түгжээгүй хэвээр `fn()` ажиллуулж байсан.
   - **Засвар:** `STORE_LOCK_TIMEOUT` алдаа шидэж бичилтийг зогсоодог болгов.
3. **`persistStoreAtomicWithLock()` (`src/utils/storePersistence.ts`)**:
   - **Өмнөх эрсдэл:** Диск дээрх `storeRev > knownRev` байх эсвэл JSON уншихад алдаа гарсан ч диск дээрх өгөгдлийг чимээгүй дарж бичдэг байсан.
   - **Засвар:** `failOnConflict: true` үед `STORE_REVISION_CONFLICT` эсвэл `STORE_READ_ERROR` шидэж бичилтийг зогсооно.
4. **`flushStoreSync()` / `scheduleSave()` (`server.ts`)**:
   - **Өмнөх эрсдэл:** `flushStoreSync()` алдаа бариад зөвхөн `console.error` хийж амжилттай мэт цааш үргэлжилдэг байсан.
   - **Засвар:** `flushStoreSyncStrict()` нэмж, бүртгэл (`supabase-exchange`), гарах (`logout`), файл байршуулах (`/api/uploads`), гоо сайхны зүйл (`/api/cosmetics/equip`), сервер/суваг/thread-ийн үндсэн үйлдлүүд дээр алдаа гарвал санах ойн өөрчлөлтийг буцааж (rollback) HTTP `500` эсвэл WS `{ type: 'error' }` буцаадаг болгов.

### 2.2 Өгөгдөл Унших/Бичих Бүх HTTP API ба WebSocket Цэгүүд
- **HTTP Auth & Profile:** `GET /api/website/auth/config`, `GET /api/website/auth/session`, `POST /api/website/auth/supabase-exchange` (`profiles` хүснэгтийг user JWT-ээр уншина), `POST /api/website/auth/logout`, `POST /api/website/auth/moderate` (+ dev-only `register`, `claim-profile`, `login`).
- **HTTP Discovery / Delete / Uploads / Search / Cosmetics / RTC / Audit:**
  - `DELETE /api/servers/:serverId`, `GET /api/servers/discover`
  - `POST /api/uploads`, `GET /api/uploads/:fileId`
  - `GET /api/search`, `GET /api/search/suggestions`, `GET /api/messages/context`
  - `GET /api/cosmetics`, `POST /api/cosmetics/equip`, `POST/PATCH /api/cosmetics/admin/*`
  - `GET /api/rtc/ice-servers`, `POST /api/rtc/turn-credentials`
  - `GET /api/health`, `GET /api/supabase/schema-audit`
- **WebSocket Events (`/ws`):**
  - Session & Profile: `auth:identify`, `user:update`
  - Messages: `message:send`, `message:edit`, `message:delete`, `message:pin`, `message:react`, `typing:start`, `typing:stop`
  - Servers & Invites: `server:create`, `server:join`, `server:joinDiscoverable`, `server:leave`, `server:update`, `server:regenerateInvite`, `server:transferOwnership`, `server:delete`
  - Channels, Categories, Threads: `channel:create`, `channel:update`, `channel:reorder`, `channel:delete`, `category:create`, `category:update`, `category:reorder`, `category:delete`, `thread:create`, `thread:update`, `thread:join`
  - Roles, Members, Emojis: `role:create`, `role:update`, `role:delete`, `role:reorder`, `member:setRoles`, `member:mute`, `member:unmute`, `member:kick`, `member:ban`, `member:unban`, `emoji:create`, `emoji:delete`
  - DM & Voice/Calls: `dm:open`, `dm:read`, `voice:join`, `voice:leave`, `voice:state`, `voice:serverMute`, `voice:disconnect`, `rtc:signal`, `call:invite`, `call:accept`, `call:reject`, `call:end`, `call:signal`

---

## 3. Production Схемийг Эвдэхгүйгээр Шилжүүлэх Тусдаа Migration Төлөвлөгөө

### Алхам 1 — Одоогийн 7 хүснэгтийн схемийг Read-Only шалгах
Supabase Dashboard → SQL Editor дээр доорх **зөвхөн унших** SQL-ийг ажиллуулж, баганын нэр, төрөл, constraint болон RLS policy-г баталгаажуулна уу:
```sql
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles',
    'community_servers',
    'community_server_members',
    'community_channels',
    'community_messages',
    'community_invites',
    'direct_messages'
  )
ORDER BY table_name, ordinal_position;

SELECT schemaname, tablename, policyname, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename LIKE 'community_%'
   OR tablename IN ('profiles', 'direct_messages')
ORDER BY tablename, policyname;
```

### Алхам 2 — Баганын Mapping ба Зөрүүг Тодорхойлох
1. **`profiles`** (`id = auth.uid()`): `username`, `display_name`/`full_name`, `avatar_url`, `avatar_color`, `custom_status`, `bio`, `role_title`, `is_suspended`, `is_global_banned`.
2. **`community_servers` + `community_invites`**: `server.ts`-ийн `Server` объект дотор `inviteCode` шууд талбар байхад production-д тусдаа `community_invites` хүснэгт байна. Иймд `server:create`, `server:join`, `server:regenerateInvite` нь `community_invites` хүснэгттэй холбогдох adapter шаардлагатай.
3. **`community_server_members`**: `server.memberIds` болон `server.memberRoles`, `mutedUserIds`, `bannedUserIds`-ийг production хүснэгтийн role/status баганаар mapping хийнэ.
4. **`community_channels` & `community_messages`**: Channel `category`, `position`, `permissionOverwrites`, Message `reactions`, `attachments`, `mentions`, `replyToId`, `pinned` баганууд production хүснэгтэд байгаа эсэхийг Алхам 1-ийн үр дүнгээр баталгаажуулна.
5. **`direct_messages`**: Production-д тусдаа `direct_threads` хүснэгт байхгүй тул `direct_messages` дотор `sender_id`, `receiver_id` (эсвэл `thread_key`), `read_at` хэрхэн зохион байгуулагдсаныг шалгаж adapter бичнэ.
6. **Хүснэгтэд хараахан байхгүй функцүүд:** `roles` (нарийвчилсан RBAC эрхүүд), `customEmojis`, `threads`, `cosmetics`, `audit_logs` нь production-д тусдаа хүснэгтгүй эсвэл JSONB баганад байх ёстойг шалгаж, шаардлагатай бол **одоогийн хүснэгтийг өөрчлөхгүйгээр** шинэ нэмэлт migration эсвэл JSONB metadata баганаар өргөтгөх саналыг батлуулна.

### Алхам 3 — UUID Стандартчилал ба Backfill
- Supabase Auth-аар нэвтэрсэн бүх хэрэглэгч аль хэдийн UUID (`profiles.id = auth.uid()`) авч байгаа.
- Шинэ үүсэх сервер, суваг, мессеж, урилгад `crypto.randomUUID()` ашиглахад шилжинэ.
- Одоогийн `.data/huree-store.json` доторх non-UUID (`srv-tech`, `ch-*`, `msg-*`) бичлэгүүдийг production-д оруулах эсвэл deterministic UUIDv5 mapping хүснэгтээр хөрвүүлэх эсэхийг тусад нь шийдвэрлэнэ (production-д туршилтын өгөгдөл шууд оруулахгүй).

### Алхам 4 — Dual-Write ба Шилжилт (Cutover)
1. Алхам 1-ийн schema output баталгаажсаны дараа `src/services/supabaseCommunityRepo.ts` дотор яг тохирсон баганын mapping + RLS-тэй user JWT бичилтүүдийг идэвхжүүлнэ (`primaryPostgresWritesEnabled = true`).
2. Хэрэглэгчийн үйлдэл бүр дээр эхлээд PostgreSQL гүйлгээ амжилттай болсон эсэхийг шалгаж, амжилтгүй бол бичилтийг зогсоож алдаа буцаана; амжилттай болсны дараа локал JSON backup-д хадгална.
3. Бүх read/write замууд production дээр баталгаажсаны дараа JSON fallback-ийг зөвхөн яаралтай нөөц болгож үлдээнэ.
