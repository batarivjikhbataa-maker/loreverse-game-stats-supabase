(() => {
  const $ = id => document.getElementById(id);
  const esc = v =>
    String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeHttps = url => {
    try {
      const u = new URL(String(url || ""));
      return u.protocol === "https:" ? u.toString() : "";
    } catch {
      return "";
    }
  };
  const money = v => new Intl.NumberFormat("mn-MN").format(Number(v || 0)) + " ₮";

  // Distinct cover artwork per catalog game. External artwork sources are used until
  // approved copies are stored in the platform's own public assets directory.
  const GAME_COVERS = {
    genshin_impact: "https://img.youtube.com/vi/5DuZblVxG3I/maxresdefault.jpg",
    cs2: "https://m.media-amazon.com/images/M/MV5BYjdlZjZlMTQtMTQwNS00MTBjLWE3YjQtM2Y3NjQ5ZWEzMzRmXkEyXkFqcGc%40._V1_FMjpg_UX1000_.jpg",
    valorant: "https://cdn.mos.cms.futurecdn.net/QotLyoh6LR4VT8KvE3tGze.jpg",
    pubg_mobile: "https://1.bp.blogspot.com/-5Pac6QAl42g/X2Czl-uMwnI/AAAAAAAABMA/zcz9A2QHm08vbK8NE9qDOcu4UPZR0YYiACNcBGAsYHQ/s1304/pubg-mobile-1.png",
    free_fire: "https://pro-wave.net/files/Free%20Fire.webp",
    dota2: "https://i.blogs.es/34f2bc/blob/original.jpeg",
    mobile_legends: "https://img.gamesatis.com/editor-files/mobile-legends-ppp-3962.jpg",
    league_of_legends: "https://static1-es.millenium.gg/articles/1/49/86/1/%40/273016-league-of-legends-event-pass-orig-1-full-1.jpg",
    honkai_star_rail: "https://image.jeuxvideo.com/medias/170652/1706516871-7124-jaquette-avant.jpg",
    roblox: "/images/roblox-cover.svg"
  };
  const getGameCover = gameId => GAME_COVERS[gameId] || "/images/game-scifi-rpg.jpg";
  const getGameCoverFallback = gameId => {
    if (gameId === "genshin_impact") return "https://img.youtube.com/vi/5DuZblVxG3I/maxresdefault.jpg";
    if (gameId === "mobile_legends") return "https://cdn.prod.website-files.com/65956e2711516206d2d1258f/67d16acac5515372f3f3af70_MLBB%20rank%20cover.jpeg";
    if (gameId === "roblox") return "";
    return "";
  };

  const state = {
    config: null,
    supabase: null,
    storageMode: "localStorage",
    getStorageDiagnostics: null,
    authDiagnostics: { storage: null, getSession: "pending", sessionPresent: false, apiMe: "not_checked", apiMeStatus: null, apiMeError: null, checkedAt: null },
    session: null,
    authMode: "signin",
    authBusy: false,
    lastHandledToken: null,
    configReadyPromise: null,
    loadAllPromise: null,
    loadAllQueued: false,
    drawerApi: null,
    selectedGameId: null,
    mktPage: 1,
    mktPageSize: 24,
    mktTotal: 0,
    catalog: [],
    profiles: [],
    library: [],
    stats: [],
    links: [],
    myListings: [],
    publicListings: [],
    community: [],
    communityPosts: [],
    communityPlayers: [],
    communityRooms: [],
    activeCommunityRoomId: null,
    communityFeedMode: "global",
    communityFeedPosts: [],
    activeCommunityRoom: null,
    communityRoomMessages: [],
    roomRealtimeChannel: null,
    roomVoiceChannel: null,
    roomVoiceStream: null,
    roomVoicePeers: {},
    roomVoiceMuted: false,
    roomVoiceMembers: [],
    roomCustomEmojis: [],
    roomMediaFiles: [],
    friendRequests: [],
    friendSearchResults: [],
    steamProfile: null
  };

  window.loreverseGetAccessToken = () => state.session?.access_token || null;

  function showGlobalNotice(message, type = "warn") {
    const el = $("global-notice");
    if (!message) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.className = "notice " + type;
    el.textContent = message;
    el.hidden = false;
  }

  async function api(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (state.session?.access_token) {
      headers.Authorization = "Bearer " + state.session.access_token;
    }
    const res = await fetch(url, { ...options, headers });
    const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Хүсэлт амжилтгүй боллоо");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function mountUnifiedProfileDashboard() {
    const profile = $("sec-profiles");
    const library = $("sec-library");
    const stats = $("sec-stats");
    const libraryMount = $("profile-library-mount");
    const statsMount = $("profile-stats-mount");
    if (!profile || !library || !stats || !libraryMount || !statsMount) return;

    const top = profile.querySelector(".profile-top-header");
    if (top) top.id = "profile-overview";
    const friends = profile.querySelector(".friends-panel");
    if (friends) friends.id = "profile-friends";

    // Keep all account features in one profile page and preserve their existing handlers.
    while (library.firstChild) libraryMount.appendChild(library.firstChild);
    while (stats.firstChild) statsMount.appendChild(stats.firstChild);
    library.remove();
    stats.remove();

    const gameHeading = [...profile.querySelectorAll(":scope > .section-header")]
      .find(node => node.textContent.includes("Миний тоглоомын профайлууд"));
    const gameForm = $("profile-form-panel");
    const gameList = $("profiles-list");
    if (gameHeading && gameForm && gameList) {
      const gameSection = document.createElement("section");
      gameSection.id = "profile-game-profiles";
      gameSection.className = "profile-dashboard-section";
      gameHeading.parentNode.insertBefore(gameSection, gameHeading);
      gameSection.append(gameHeading, gameForm, gameList);
    }

    // The Steam Web API panel is the target of the profile's Steam information tab.
    const steamPanel = $("steam-profile-fetch-btn")?.closest(".panel");
    if (steamPanel) steamPanel.id = "profile-steam-details";

    // Put friends last so the profile flows from identity -> accounts -> games -> stats -> social.
    if (friends) profile.appendChild(friends);

    document.querySelectorAll('[data-goto="library"], [data-goto="stats"]').forEach(button => {
      button.dataset.goto = "profiles";
    });
  }

  function bindGenshinUidTracker(formId, inputId, statusId, outputId, submitId) {
    const uidForm = $(formId);
    const uidInput = $(inputId);
    const uidStatus = $(statusId);
    const uidOutput = $(outputId);
    if (uidForm) uidForm.onsubmit = async event => {
      event.preventDefault();
      const uid = String(uidInput.value || "").trim();
      if (!/^\d{9,10}$/.test(uid)) { uidStatus.textContent = "UID нь 9–10 оронтой тоо байх ёстой."; return; }
      const submit = $(submitId);
      submit.disabled = true;
      uidStatus.textContent = "Enka.Network-оос Character Showcase татаж байна…";
      uidOutput.innerHTML = "";
      try {
        const response = await fetch("/api/profiles/genshin-uid/" + encodeURIComponent(uid));
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "UID мэдээлэл татаж чадсангүй.");
        const player = data.playerInfo || {};
        const characters = Array.isArray(data.avatarInfoList) ? data.avatarInfoList : [];
        const statNames = {1:"HP",2:"ATK",3:"DEF",4:"Elemental Mastery",5:"CRIT Rate",6:"CRIT DMG",7:"Energy Recharge",8:"Healing Bonus",9:"Incoming Healing Bonus",20:"Physical DMG Bonus",40:"Pyro DMG Bonus",41:"Electro DMG Bonus",42:"Hydro DMG Bonus",43:"Dendro DMG Bonus",44:"Anemo DMG Bonus",45:"Geo DMG Bonus",46:"Cryo DMG Bonus"};
        const fmt = value => typeof value === "number" ? (value < 1 && value > 0 ? (value * 100).toFixed(1) + "%" : Number(value.toFixed(1)).toLocaleString("en-US")) : String(value ?? "—");
        const playerName = player.nickname || "Нэр тодорхойгүй";
        const profile = '<section class="gi-uid-player"><div><span class="kicker">GENSHIN PLAYER</span><h3>' + esc(playerName) + '</h3><small>UID: ' + esc(uid) + '</small></div><div class="gi-uid-player-stats"><span>Adventure Rank <b>' + esc(player.level ?? "—") + '</b></span><span>World Level <b>' + esc(player.worldLevel ?? "—") + '</b></span><span>Achievements <b>' + esc(player.finishAchievementNum ?? "—") + '</b></span><span>Spiral Abyss <b>' + esc(player.towerFloorIndex ? player.towerFloorIndex + "-" + (player.towerLevelIndex || 0) : "—") + '</b></span></div></section>';
        const characterTabs = characters.map((character,index) => '<button type="button" class="gi-character-tab' + (index===0?' active':'') + '" data-gi-character="' + index + '"><span>' + esc(character.avatarId || ("#" + (index+1))) + '</span><small>Lv. ' + esc(character.propMap?.["4001"]?.val ?? "—") + '</small></button>').join("");
        const renderCharacter = (character,index) => {
          const props = character.fightPropMap || {};
          const stats = Object.entries(props).filter(([key]) => statNames[Number(key)]).map(([key,value]) => '<div class="gi-detail-stat"><span>' + esc(statNames[Number(key)]) + '</span><b>' + esc(fmt(value)) + '</b></div>').join("");
          const equips = Array.isArray(character.equipList) ? character.equipList : [];
          const weapon = equips.find(item => item.weapon);
          const artifacts = equips.filter(item => item.reliquary);
          const weaponData = weapon?.weapon || {};
          const weaponFlat = weapon?.flat || {};
          const weaponStats = Array.isArray(weaponFlat.weaponStats) ? weaponFlat.weaponStats.map(x => esc(x.appendPropId || "") + " " + esc(fmt(Number(x.statValue || 0)))).join(" · ") : "";
          const weaponHtml = weapon ? '<article class="gi-detail-equipment"><div><span class="kicker">WEAPON</span><h4>' + esc(weaponFlat.nameTextMapHash || "Зэвсэг") + '</h4><p>Lv. ' + esc(weaponData.level ?? "—") + ' · Refinement ' + esc(weaponData.affixMap ? Object.values(weaponData.affixMap)[0] ?? "—" : "—") + '</p><small>' + weaponStats + '</small></div></article>' : '<div class="empty-box">Зэвсгийн мэдээлэл байхгүй.</div>';
          const artifactHtml = artifacts.length ? artifacts.map((item,i) => {
            const flat=item.flat||{}, relic=item.reliquary||{};
            const main=flat.reliquaryMainstat||{};
            const subs=Array.isArray(flat.reliquarySubstats)?flat.reliquarySubstats:[];
            const mainName=main.mainPropId||"Main stat";
            return '<article class="gi-artifact-card"><div class="gi-artifact-head"><div><small>ARTIFACT ' + (i+1) + '</small><h4>' + esc(flat.nameTextMapHash || "Artifact") + '</h4><span>Lv. ' + esc(relic.level ?? "—") + ' · ' + esc("★".repeat(Math.max(0,Math.min(5,Number(flat.rankLevel)||0)))) + '</span></div></div><div class="gi-artifact-main"><span>' + esc(mainName) + '</span><b>' + esc(fmt(Number(main.statValue||0))) + '</b></div><div class="gi-artifact-sub">' + (subs.length?subs.map(sub=>'<div><span>' + esc(sub.appendPropId||"") + '</span><b>' + esc(fmt(Number(sub.statValue||0))) + '</b></div>').join(""):'<span class="muted">Нэмэлт үзүүлэлт байхгүй</span>') + '</div></article>';
          }).join("") : '<div class="empty-box">Artifact мэдээлэл байхгүй.</div>';
          const talents=character.skillLevelMap||{};
          const talentHtml=Object.entries(talents).map(([key,value])=>'<div class="gi-talent"><span>Talent ' + esc(key) + '</span><b>Lv. ' + esc(value) + '</b></div>').join("");
          return '<section class="gi-character-detail"><header class="gi-character-hero"><div><span class="kicker">CHARACTER DETAILS · ' + (index+1) + '</span><h2>Character ID ' + esc(character.avatarId || "—") + '</h2><p>Lv. ' + esc(character.propMap?.["4001"]?.val ?? "—") + ' · Constellation ' + esc(character.talentIdList?.length ?? 0) + ' · Friendship ' + esc(character.fetterInfo?.expLevel ?? "—") + '</p></div></header><section class="gi-detail-panel"><h3>Character Stats</h3><div class="gi-detail-stats">' + (stats || '<p class="muted">Stat мэдээлэл байхгүй.</p>') + '</div></section><section class="gi-detail-panel"><h3>Talents</h3><div class="gi-talent-grid">' + (talentHtml || '<span class="muted">Talent түвшний мэдээлэл байхгүй.</span>') + '</div></section><section class="gi-detail-panel"><h3>Weapons</h3>' + weaponHtml + '</section><section class="gi-detail-panel"><h3>Artifacts</h3><div class="gi-artifact-grid">' + artifactHtml + '</div></section></section>';
        };
        uidOutput.innerHTML = profile + '<div class="gi-character-tabs" role="group" aria-label="Дүр сонгох">' + characterTabs + '</div><div id="gi-selected-character">' + (characters.length ? renderCharacter(characters[0],0) : '<div class="empty-box">Нээлттэй Character Showcase-д дүр байхгүй байна.</div>') + '</div><p class="gi-source-note">Эх сурвалж: Enka.Network · Зөвхөн тоглоомын нээлттэй Character Showcase-д байршуулсан дүрүүд харагдана. API-аас ирээгүй зураг, мэдээллийг зохиомлоор нэмээгүй.</p>';
        uidOutput.querySelectorAll("[data-gi-character]").forEach(button => button.addEventListener("click", () => {
          const index = Number(button.dataset.giCharacter);
          uidOutput.querySelectorAll(".gi-character-tab").forEach(tab => tab.classList.toggle("active", tab === button));
          const target = $("gi-selected-character");
          if (target && characters[index]) target.innerHTML = renderCharacter(characters[index],index);
        }));
        uidStatus.textContent = characters.length + " дүрийн мэдээлэл амжилттай татагдлаа. Cache TTL: " + Math.max(1, Math.round((Number(data.ttl) || 60) / 60)) + " мин.";
      } catch (error) {
        uidStatus.textContent = error.message || "Алдаа гарлаа.";
      } finally { submit.disabled = false; }
    };
  }

  function renderGameStatus() {
    const panel = $("game-status-panel");
    if (!panel) return;
    const playing = (state.library || []).filter(game => game.status === "playing");
    const playingHtml = !state.session
      ? '<div class="empty-box">Тоглоомын төлөв харахын тулд LOREVERSE бүртгэлээрээ нэвтэрнэ үү.</div>'
      : playing.length
        ? '<div class="grid-3">' + playing.map(game => `
            <article class="item-card">
              <div class="meta-line"><span>${esc(game.platform || "Платформ тодорхойгүй")}</span><span>·</span><span class="verified-text">Тоглож байгаа</span></div>
              <h3 style="margin-top:8px">${esc(game.gameTitle || "Тоглоом")}</h3>
              ${game.genre ? `<p class="small muted">${esc(game.genre)}</p>` : ""}
            </article>
          `).join("") + '</div>'
        : '<div class="empty-box">Одоогоор тоглож байгаа гэж тэмдэглэсэн тоглоом алга.</div>';
    panel.innerHTML = `
      <section class="game-status-playing">
        <h3>Тоглож байгаа тоглоомууд</h3>
        ${playingHtml}
      </section>
      <section class="gi-uid-lookup game-status-tracker">
        <div><span class="kicker">GENSHIN IMPACT · CHARACTER BUILD</span><h3>Дүрийн үзүүлэлт харах</h3><p class="small muted">UID оруулж, нээлттэй Character Showcase-д байгаа дүр, зэвсэг, Artifact болон статистикаа татна.</p></div>
        <form id="status-gd-uid-form" class="gi-uid-form">
          <input id="status-gd-uid-input" inputmode="numeric" autocomplete="off" maxlength="10" pattern="[0-9]{9,10}" placeholder="Genshin UID (9–10 орон)" aria-label="Genshin UID" required>
          <button class="btn" type="submit" id="status-gd-uid-submit">UID хайх</button>
        </form>
        <div id="status-gd-uid-status" class="small muted" aria-live="polite">Show Character Details тохиргоогоо тоглоом дотроос нээсэн байх шаардлагатай.</div>
        <div id="status-gd-uid-output"></div>
      </section>`;
    bindGenshinUidTracker("status-gd-uid-form", "status-gd-uid-input", "status-gd-uid-status", "status-gd-uid-output", "status-gd-uid-submit");
  }

  function switchSection(name) {
    const aliases = { profile: "profiles", player: "profiles", game_status: "status" };
    name = aliases[String(name || "").toLowerCase()] || String(name || "").toLowerCase();
    if (name === "library" || name === "stats") name = "profiles";
    const target = document.getElementById("sec-" + name);
    if (!target) {
      console.warn("Unknown LOREVERSE section:", name);
      return false;
    }
    document.querySelectorAll(".app-section").forEach(sec => {
      sec.hidden = sec !== target;
      sec.setAttribute("aria-hidden", sec === target ? "false" : "true");
    });
    const hero = $("hero-banner");
    if (hero) hero.hidden = name !== "dashboard";
    document.querySelectorAll(".nav-btn[data-section]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.section === name);
    });
    if (state.drawerApi) state.drawerApi.setOpen(false);
    if (name === "status") {
      try { renderGameStatus(); }
      catch (err) { console.error("Game status render failed:", err); }
    }
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set("section", name);
    if (location.search !== nextUrl.search) history.replaceState(null, "", nextUrl.pathname + nextUrl.search + "#" + name);
    return true;
  }

  function populateGameSelects() {
    const options = state.catalog.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("");
    $("lib-preset").innerHTML = `<option value="">Өөр тоглоом гараар бичих</option>` + options;
    $("prof-game-select").innerHTML = `<option value="custom">Өөр тоглоом</option>` + options;
    $("stat-game-select").innerHTML = options + `<option value="custom">Өөр тоглоом</option>`;
    $("stats-filter-game").innerHTML = `<option value="">Бүх тоглоом</option>` + options;
    $("mkt-game").innerHTML = `<option value="">Сонгох</option>` + options;
    $("mkt-filter-game").innerHTML = `<option value="">Бүх тоглоом</option>` + options;
    $("comm-filter-game").innerHTML = `<option value="">Бүх тоглоом</option>` + options;
    if ($("community-player-game")) $("community-player-game").innerHTML = `<option value="">Бүх тоглоом</option>` + options;
    if ($("room-game")) $("room-game").innerHTML = options;
    $("community-post-game").innerHTML = `<option value="general">Ерөнхий</option>` + options;
    if (state.catalog[0]) {
      $("stat-game-title").value = state.catalog[0].name;
    }
  }

  function renderAuthDiagnostics() {
    const el = $("auth-diagnostics");
    if (!el) return;
    const d = state.authDiagnostics || {};
    const s = d.storage || {};
    const rows = [
      ["Storage mode", s.mode || state.storageMode || "unknown"],
      ["localStorage available", s.primaryAvailable ? "yes" : "no"],
      ["sessionStorage available", s.secondaryAvailable ? "yes" : "no"],
      ["Last storage write", s.lastWrite || "not_attempted"],
      ["Last storage read", (s.lastRead || "not_attempted") + " / " + (s.lastReadStore || "none")],
      ["getSession()", d.getSession || "pending"],
      ["Session present", d.sessionPresent ? "yes" : "no"],
      ["/api/me", (d.apiMe || "not_checked") + (d.apiMeStatus ? " (" + d.apiMeStatus + ")" : "")],
      ["API error", d.apiMeError || "none"],
      ["Checked at", d.checkedAt || "pending"]
    ];
    el.innerHTML = "<strong>Auth diagnostics (temporary)</strong><dl>" + rows.map(([k,v]) => "<dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd>").join("") + "</dl>";
  }

  function renderAuthUI() {
    const user = state.session?.user || null;
    const label = user?.email || user?.id || "";
    $("auth-open-btn").hidden = Boolean(user);
    $("auth-logout-btn").hidden = !user;
    $("hero-login-btn").hidden = Boolean(user);
    $("nav-user-email").hidden = !user;
    $("nav-user-email").textContent = label;
    if ($("mobile-drawer-user")) {
      $("mobile-drawer-user").textContent = user ? `Нэвтэрсэн: ${label}` : "Зочин горим";
    }
    const badge = $("hero-auth-badge");
    if (badge) {
      badge.hidden = !user;
      badge.textContent = user ? `Нэвтэрсэн: ${label}` : "";
    }
    $("my-listings-panel").hidden = !user;
    const wordpressSyncButton = $("wordpress-sync-btn");
    if (wordpressSyncButton) wordpressSyncButton.hidden = !user;
  }

  async function syncWordPressDrafts() {
    const button = $("wordpress-sync-btn");
    if (!state.session?.access_token || !state.supabase) {
      showGlobalNotice("WordPress синк хийхийн тулд LOREVERSE бүртгэлээрээ нэвтэрнэ үү.", "warn");
      return;
    }
    if (button?.dataset.busy === "1") return;
    if (button) { button.dataset.busy = "1"; button.disabled = true; button.textContent = "Синк хийж байна…"; }
    try {
      const { data, error } = await state.supabase.functions.invoke("wordpress-draft-sync", { body: {} });
      if (error) {
        let detail = error.message || "Edge Function хүсэлт амжилтгүй боллоо.";
        try {
          const payload = await error.context?.json?.();
          if (payload?.error) detail = payload.error;
          else if (payload?.message) detail = payload.message;
        } catch {}
        throw new Error(detail);
      }
      const results = Array.isArray(data?.results) ? data.results : [];
      const synced = results.filter(item => item.status === "synced").length;
      const failed = results.filter(item => item.status === "failed").length;
      const skipped = results.filter(item => item.status === "skipped" || item.status === "skipped_busy").length;
      showGlobalNotice(`WordPress синк дууслаа: ${synced} Draft амжилттай, ${failed} алдаа, ${skipped} алгассан. Нийт боловсруулсан: ${data?.processed ?? results.length}.`, failed ? "warn" : "ok");
      console.info("WordPress draft sync result:", data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "WordPress синк амжилтгүй боллоо.";
      showGlobalNotice("WordPress синк амжилтгүй: " + message, "error");
      console.error("WordPress draft sync failed:", error);
    } finally {
      if (button) { button.dataset.busy = "0"; button.disabled = false; button.textContent = "WordPress синк"; }
    }
  }

  function renderDashboardCatalogPreview() {
    const el = $("dash-catalog-preview");
    if (!el) return;
    if (!state.catalog.length) {
      el.innerHTML = `<div class="empty-box" style="grid-column:1/-1">Тоглоомын каталог ачаалагдаагүй байна.</div>`;
      return;
    }
    const prioritized = [...state.catalog].sort((a, b) => {
      if (a.id === "genshin_impact") return -1;
      if (b.id === "genshin_impact") return 1;
      return 0;
    });
    const slice = prioritized.slice(0, 3);
    el.innerHTML = slice
      .map(
        g => `
        <article class="item-card">
          <div>
            <div class="thumb-box">
              <img src="${esc(getGameCover(g.id))}" alt="${esc(g.name)}" loading="lazy" referrerpolicy="no-referrer" data-fallback-text="${esc(g.name)}" data-fallback-src="${esc(getGameCoverFallback(g.id))}">
            </div>
            <div class="meta-line" style="margin-top:12px">
              <span>${esc(g.genre)}</span>
              <span>·</span>
              <span>${esc((g.platforms || []).join(" / "))}</span>
            </div>
            <h3 style="margin-top:6px">${esc(g.name)}</h3>
            <p class="small muted">${esc(g.apiNote)}</p>
          </div>
          <button class="btn secondary sm" type="button" data-open-game="${esc(g.id)}" style="width:100%">Дэлгэрэнгүй үзэх</button>
        </article>`
      )
      .join("");
    if (window.LoreverseUI) window.LoreverseUI.bindImageFallbacks(el);
    el.querySelectorAll("[data-open-game]").forEach(btn => {
      btn.onclick = () => openGameDetail(btn.dataset.openGame);
    });
  }

  function renderDashboardGameCategories() {
    const totalEl = $("dash-total-games");
    const grid = $("dash-game-categories");
    if (!totalEl || !grid) return;

    const games = Array.isArray(state.catalog) ? state.catalog : [];
    totalEl.textContent = String(games.length);
    if (!games.length) {
      grid.innerHTML = `<div class="muted small">Тоглоомын каталог ачаалагдаагүй байна.</div>`;
      return;
    }

    const groups = new Map();
    games.forEach(game => {
      const genre = String(game.genre || "Бусад").trim() || "Бусад";
      groups.set(genre, (groups.get(genre) || 0) + 1);
    });

    const genreIcons = {
      "FPS": "🎯", "Tactical FPS": "🎯", "MOBA": "⚔️",
      "Battle Royale": "🏆", "Action RPG": "🗡️", "RPG": "✨",
      "Sandbox": "🧱", "Racing": "🏎️", "Sports": "🏅",
      "Strategy": "♟️", "Simulation": "🛠️", "Бусад": "🎮"
    };
    grid.innerHTML = [...groups.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([genre, count]) => `
        <button class="game-category-card" type="button" data-game-genre="${esc(genre)}">
          <span class="game-category-icon" aria-hidden="true">${genreIcons[genre] || "🎮"}</span>
          <span class="game-category-name">${esc(genre)}</span>
          <strong class="game-category-count">${count}</strong>
          <span class="game-category-caption">тоглоом</span>
        </button>`)
      .join("");

    grid.querySelectorAll("[data-game-genre]").forEach(button => {
      button.addEventListener("click", () => {
        switchSection("games");
        const search = $("games-search");
        if (search) {
          search.value = button.dataset.gameGenre;
          renderGamesCatalog();
        }
      });
    });
  }

  function renderDashboard() {
    renderDashboardGameCategories();

    const recentLib = state.library.slice(0, 5);
    $("dash-recent-library").innerHTML = recentLib.length
      ? recentLib
          .map(
            g =>
              `<div class="row-divider"><strong>${esc(
                g.gameTitle
              )}</strong><div class="meta-line"><span>${esc(g.platform)}</span><span>·</span><span>${esc(
                g.genre
              )}</span>${g.playerIdentifier ? `<span>·</span><span class="mono">${esc(g.playerIdentifier)}</span>` : ""}</div></div>`
          )
          .join("")
      : `<div class="muted">${
          state.session ? "Одоогоор тоглоомын санд бүртгэл алга." : "Нэвтэрсний дараа таны тоглоомын сан энд харагдана."
        }</div>`;

    const recentStats = state.stats.slice(0, 5);
    $("dash-recent-stats").innerHTML = recentStats.length
      ? recentStats
          .map(
            s =>
              `<div class="row-divider"><strong>${esc(
                s.gameTitle
              )}</strong><div class="meta-line"><span class="${
                s.verified ? "verified-text" : "manual-text"
              }">${s.verified ? "Баталгаажсан · Steam API" : "Гараар оруулсан · Баталгаажаагүй"}</span><span>·</span><span class="tabular">${
                s.hoursPlayed !== null ? esc(s.hoursPlayed) + " цаг" : "—"
              }</span></div></div>`
          )
          .join("")
      : `<div class="muted">${
          state.session ? "Одоогоор статистик бүртгэгдээгүй байна." : "Тоглоом бүрийн баталгаажсан болон гараар оруулсан статистик энд гарна."
        }</div>`;

    renderDashboardCatalogPreview();
  }

  function openGameDetail(gameId) {
    state.selectedGameId = gameId || null;
    switchSection("games");
    renderGameDetail();
    const panel = $("game-detail-panel");
    if (panel && !panel.hidden) {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function renderGameDetail() {
    const panel = $("game-detail-panel");
    if (!panel) return;
    if (!state.selectedGameId) {
      panel.hidden = true;
      panel.innerHTML = "";
      return;
    }
    const g = state.catalog.find(x => x.id === state.selectedGameId);
    if (!g) {
      panel.hidden = true;
      panel.innerHTML = "";
      return;
    }

    const userLib = state.library.filter(x => x.gameId === g.id);
    const userProfs = state.profiles.filter(x => x.gameId === g.id);
    const userStats = state.stats.filter(x => x.gameId === g.id);
    const gameListings = state.publicListings.filter(x => x.gameId === g.id);
    const isGenshin = g.id === "genshin_impact";

    panel.hidden = false;
    panel.innerHTML = `
      <div class="section-header">
        <div>
          <div class="kicker">ТОГЛООМЫН ДЭЛГЭРЭНГҮЙ</div>
          <h2 style="margin:0">${esc(g.name)}</h2>
          <div class="meta-line" style="margin-top:6px">
            <span>${esc(g.genre)}</span>
            <span>·</span>
            <span>${esc((g.platforms || []).join(" / "))}</span>
            <span>·</span>
            <span class="${g.officialApiProvider === "steam" ? "verified-text" : "manual-text"}">${
              g.officialApiProvider === "steam" ? "Steam API дэмждэг" : "Гараар бүртгэх горим"
            }</span>
          </div>
        </div>
        <button class="btn secondary sm" type="button" id="close-game-detail">Хаах</button>
      </div>

      <div class="grid-2" style="margin-bottom:18px">
        <div class="thumb-box" style="aspect-ratio:16/9">
          <img src="${esc(getGameCover(g.id))}" alt="${esc(g.name)}" referrerpolicy="no-referrer" data-fallback-text="${esc(g.name)}" data-fallback-src="${esc(getGameCoverFallback(g.id))}">
        </div>
        <div style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
          <div>
            <h3>Системийн холболт ба статус</h3>
            <p class="small muted">${esc(g.apiNote)}</p>
            <div class="meta-line" style="margin-top:10px">
              <span class="tabular">Таны сан: ${userLib.length}</span>
              <span>·</span>
              <span class="tabular">Профайл: ${userProfs.length}</span>
              <span>·</span>
              <span class="tabular">Статистик: ${userStats.length}</span>
              <span>·</span>
              <span class="tabular">Зах зээл: ${gameListings.length}</span>
            </div>
          </div>
          <div class="actions-row">
            <button class="btn sm" type="button" id="gd-add-lib">+ Санд нэмэх</button>
            <button class="btn secondary sm" type="button" id="gd-add-prof">+ Профайл үүсгэх</button>
            <button class="btn secondary sm" type="button" id="gd-add-stat">+ Статистик оруулах</button>
            <button class="btn subtle sm" type="button" id="gd-view-mkt">Зах зээл (${gameListings.length})</button>
          </div>
        </div>
      </div>

      ${ 
        isGenshin
          ? `<section class="gi-public-catalog" id="gd-public-catalog">
              <div class="section-header"><div><div class="kicker">GENSHIN IMPACT DATABASE</div><h2 style="margin:0">Тоглоомын каталог</h2><p class="small muted">Дүр, зэвсэг, Artifact болон бусад тоглоомын мэдээлэл</p></div><span class="small muted">Нийтийн каталог</span></div>
              <div class="gi-public-search">
                <label>Ангилал<select id="gd-catalog-type"><option value="characters">Characters · Дүр</option><option value="weapons">Weapons · Зэвсэг</option><option value="artifacts">Artifacts · Artifact</option><option value="materials">Materials · Материал</option><option value="talents">Talents · Чадвар</option><option value="constellations">Constellations · Одны орд</option><option value="domains">Domains · Domain</option></select></label>
                
                <button class="btn" type="button" id="gd-catalog-search">Мэдээлэл ачаалах</button>
              </div>
              <div class="gi-uid-lookup">
                <div><strong>UID-аар Character Tracker нээх</strong><p class="small muted">Тоглоомын UID оруулж, нээлттэй Character Showcase мэдээллээ татна.</p></div>
                <form id="gd-uid-form" class="gi-uid-form"><input id="gd-uid-input" inputmode="numeric" autocomplete="off" maxlength="10" pattern="[0-9]{9,10}" placeholder="Genshin UID (9–10 орон)" aria-label="Genshin UID" required><button class="btn" type="submit" id="gd-uid-submit">UID хайх</button></form>
                <div id="gd-uid-status" class="small muted" aria-live="polite">Show Character Details тохиргоо асаалттай байх шаардлагатай.</div>
                <div id="gd-uid-output"></div>
              </div>
              <div id="gd-catalog-output" class="gi-public-results"><div class="empty-box">Ангиллаа сонгоод хайх нэрээ оруулна уу.</div></div>
              <p class="small muted">Эх сурвалж: genshin-db · MIT license. Тоглоомын лавлах мэдээлэл; таны UID профайлаас тусдаа.</p>
            </section>`
          : ""
      }

      <div class="grid-2">
        <div>
          <h3>Миний статистик (${esc(g.name)})</h3>
          ${
            !state.session
              ? `<div class="empty-box"><div>Өөрийн ${esc(g.name)} статистикийг харахын тулд нэвтэрнэ үү.</div><button class="btn secondary sm" type="button" id="gd-login-cta">Нэвтрэх</button></div>`
              : userStats.length
                ? userStats
                    .map(
                      s => `<div class="row-divider small"><strong>${esc(s.rankLabel || g.name)}</strong> · <span class="tabular">${
                        s.hoursPlayed !== null ? esc(s.hoursPlayed) + " цаг" : "—"
                      }</span> · <span class="${s.verified ? "verified-text" : "manual-text"}">${
                        s.verified ? "Баталгаажсан" : "Гараар оруулсан"
                      }</span></div>`
                    )
                    .join("")
                : `<div class="empty-box"><div>Энэ тоглоомд статистик бүртгэгдээгүй байна.</div></div>`
          }
        </div>
        <div>
          <h3>Идэвхтэй зах зээлийн зарууд (${esc(g.name)})</h3>
          ${
            gameListings.length
              ? gameListings
                  .slice(0, 4)
                  .map(
                    x => `<div class="row-divider small"><strong>${esc(x.title)}</strong><div class="meta-line"><span class="tabular">${esc(
                      money(x.priceMnt)
                    )}</span>${x.accountLevel ? `<span>·</span><span>${esc(x.accountLevel)}</span>` : ""}</div></div>`
                  )
                  .join("")
              : `<div class="empty-box"><div>Одоогоор ${esc(g.name)} идэвхтэй зар алга.</div></div>`
          }
        </div>
      </div>
    `;

    if (window.LoreverseUI) window.LoreverseUI.bindImageFallbacks(panel);

    $("close-game-detail").onclick = () => {
      state.selectedGameId = null;
      renderGameDetail();
    };
    if (isGenshin) {
      const searchBtn = $("gd-catalog-search");
      const output = $("gd-catalog-output");
      const runCatalogSearch = async () => {
        const folder = $("gd-catalog-type")?.value || "characters";
        searchBtn.disabled = true;
        output.innerHTML = '<div class="empty-box">Каталогын мэдээлэл ачаалж байна…</div>';
        try {
          const data = await api('/api/profiles/genshin-catalog/' + encodeURIComponent(folder));
          const raw = data.result;
          const source = raw && typeof raw === "object" && !Array.isArray(raw) && raw.result !== undefined ? raw.result : raw;
          const items = Array.isArray(source) ? source : source && typeof source === "object" ? Object.entries(source).map(([key,value]) => value && typeof value === "object" ? { name:key, ...value } : { name:key, description:value }) : [];
          if (!items.length) { output.innerHTML = '<div class="empty-box">Энэ ангиллын мэдээлэл одоогоор олдсонгүй.</div>'; return; }
          const visibleItems = items.slice(0, 500);
          const fieldLabels = {
            name:"Нэр", Name:"Нэр", title:"Гарчиг", description:"Тайлбар", desc:"Тайлбар",
            rarity:"Ховор чанар", stars:"Од", element:"Элемент", weaponType:"Зэвсгийн төрөл",
            type:"Төрөл", baseatk:"Үндсэн довтолгоо", hp:"Эрүүл мэнд", atk:"Довтолгоо",
            def:"Хамгаалалт", subStat:"Нэмэлт үзүүлэлт", effect:"Үйлчилгээ", setbonus:"Багцын бонус",
            location:"Байршил", story:"Түүх", passive:"Идэвхгүй чадвар", skill:"Чадвар",
            burst:"Элементын тэсрэлт", costs:"Сайжруулах материал", upgrade:"Сайжруулалт",
            version:"Хувилбар", region:"Бүс нутаг", affiliation:"Харьяалал", birthday:"Төрсөн өдөр",
            constellation:"Одны орд", images:"Зураг"
          };
          const formatValue = value => {
            if (value == null || value === "") return "";
            if (Array.isArray(value)) return value.map(formatValue).filter(Boolean).join(" · ");
            if (typeof value === "object") return Object.entries(value).filter(([key]) => !/filename|icon|url/i.test(key)).map(([key,val]) => (fieldLabels[key] || key) + ": " + formatValue(val)).join(" · ");
            return String(value);
          };
          output.innerHTML = visibleItems.map((item, index) => {
            const name = item.name || item.Name || item.title || item.key || "Тоглоомын мэдээлэл";
            const rarity = item.rarity || item.Rarity || item.stars || "";
            const translateTerm = value => {
              const terms = {Pyro:"Гал",Hydro:"Ус",Anemo:"Салхи",Electro:"Цахилгаан",Dendro:"Байгаль",Cryo:"Мөс",Geo:"Газар",Sword:"Нэг гарт сэлэм",Claymore:"Хоёр гарт сэлэм",Polearm:"Жад",Bow:"Нум",Catalyst:"Катализатор",Characters:"Дүр",Weapons:"Зэвсэг",Artifacts:"Артефакт",Materials:"Материал",Talents:"Чадвар",Constellations:"Одны орд",Domains:"Домэйн"};
              return terms[String(value)] || String(value);
            };
            const subtitle = [item.element,item.weaponType,item.type,rarity ? rarity + "★" : ""].filter(Boolean).map(translateTerm).join(" · ");
            const desc = item.description || item.desc || item.effect || item.setbonus || item.location || item.story || "";
            const images = item.images || {};
            const suppliedImage = images.filename_icon || images.filename || images.icon || item.icon || item.iconURL || "";
            const iconUrl = typeof suppliedImage === "string" && /^https?:\/\//i.test(suppliedImage) ? suppliedImage : "";
            const imageHtml = iconUrl
              ? '<img src="' + esc(iconUrl) + '" alt="" loading="lazy" onerror="this.hidden=true">'
              : '<span class="gi-public-icon" data-fandom-image="1" data-name="' + esc(name) + '" data-folder="' + esc(folder) + '">✦</span>';
            return '<article class="gi-public-item gi-public-item-clickable" role="button" tabindex="0" data-gi-item-index="' + index + '" aria-label="' + esc(name) + ' дэлгэрэнгүй харах">' + imageHtml + '<div><h3>' + esc(name) + '</h3><p>' + esc(subtitle || translateTerm(folder)) + '</p><div data-gi-translate="1">' + esc(String(desc).slice(0,500)) + '</div><small class="gi-card-hint">Бүрэн мэдээлэл харах →</small></div></article>';
          }).join("");
          const translateText = async value => {
            const textValue = String(value || "");
            if (!textValue.trim() || textValue.length > 1800) return textValue;
            try {
              const params = new URLSearchParams({ text: textValue });
              const response = await fetch("/api/profiles/genshin-translate?" + params.toString());
              if (response.ok) {
                const result = await response.json();
                return result.translatedText || textValue;
              }
            } catch { /* Keep source text if translation is unavailable. */ }
            return textValue;
          };
          const translationNodes = [...output.querySelectorAll("[data-gi-translate]")];
          let translationIndex = 0;
          const translateWorker = async () => {
            while (translationIndex < translationNodes.length) {
              const node = translationNodes[translationIndex++];
              const original = node.textContent || "";
              if (!original.trim()) continue;
              node.textContent = await translateText(original);
            }
          };
          await Promise.all(Array.from({ length: Math.min(5, translationNodes.length) }, translateWorker));

          const openItemDetail = async index => {
            const item = visibleItems[index];
            if (!item) return;
            const name = item.name || item.Name || item.title || item.key || "Тоглоомын мэдээлэл";
            const image = output.querySelector('[data-gi-item-index="' + index + '"] img');
            const modal = document.createElement("div");
            modal.className = "gi-detail-backdrop";
            modal.innerHTML = '<section class="gi-detail-modal" role="dialog" aria-modal="true" aria-label="' + esc(name) + '">' +
              '<header><div><span class="kicker">GENSHIN IMPACT · ДЭЛГЭРЭНГҮЙ МЭДЭЭЛЭЛ</span><h2>' + esc(name) + '</h2></div><button type="button" class="btn secondary sm" data-gi-detail-close>Хаах</button></header>' +
              (image && image.src ? '<img class="gi-detail-art" src="' + esc(image.src) + '" alt="' + esc(name) + '">' : '') +
              '<div class="empty-box" data-gi-detail-loading>Дэлгэрэнгүй мэдээлэл ачаалж байна…</div><div data-gi-detail-content></div></section>';
            output.appendChild(modal);
            const close = () => modal.remove();
            modal.querySelector("[data-gi-detail-close]").onclick = close;
            modal.addEventListener("click", event => { if (event.target === modal) close(); });
            const content = modal.querySelector("[data-gi-detail-content]");
            try {
              const entries = Object.entries(item).filter(([key, value]) =>
                !/^(images|icon|iconURL|url|filename)$/i.test(key) && value != null && value !== ""
              );
              const detailRows = await Promise.all(entries.map(async ([key, value]) => {
                let formatted = formatValue(value);
                if (typeof value === "string" && /description|desc|story|effect|passive|skill|burst|setbonus|location|lore|overview/i.test(key)) formatted = await translateText(value);
                return '<div class="gi-detail-row"><strong>' + esc(fieldLabels[key] || key.replace(/([A-Z])/g, " $1")) + '</strong><span>' + esc(formatted) + '</span></div>';
              }));
              let statsSection = "";
              if (["characters", "weapons"].includes(folder)) {
                try {
                  const statsParams = new URLSearchParams({ folder, name });
                  const statsResponse = await fetch("/api/profiles/genshin-stats?" + statsParams.toString());
                  if (statsResponse.ok) {
                    const statsPayload = await statsResponse.json();
                    const rawStats = statsPayload.result;
                    const statsValue = rawStats && typeof rawStats === "object" && rawStats.result !== undefined ? rawStats.result : rawStats;
                    const statEntries = statsValue && typeof statsValue === "object" ? Object.entries(statsValue) : [];
                    const statLabel = key => ({
                      hp:"HP", basehp:"Суурь HP", atk:"Довтолгоо", baseatk:"Суурь довтолгоо",
                      def:"Хамгаалалт", basedef:"Суурь хамгаалалт", critical:"Крит. магадлал",
                      criticaldamage:"Крит. гэмтэл", physicaldmg:"Биеийн гэмтэл",
                      pyro:"Галын гэмтэл", hydro:"Усны гэмтэл", anemo:"Салхины гэмтэл",
                      electro:"Цахилгааны гэмтэл", dendro:"Байгалийн гэмтэл", cryo:"Мөсний гэмтэл",
                      geo:"Газрын гэмтэл", mastery:"Элементийн эзэмшил", recharge:"Энерги нөхөлт"
                    }[String(key).toLowerCase().replace(/[^a-z]/g,"")] || String(key).replace(/([A-Z])/g," $1"));
                    const rows = statEntries.map(([level, values]) => {
                      const stats = values && typeof values === "object" ? Object.entries(values) : [["Үзүүлэлт", values]];
                      const cells = stats.map(([key, value]) => '<td>' + esc(statLabel(key)) + ': <b>' + esc(formatValue(value)) + '</b></td>').join("");
                      return '<tr><th>' + esc(level) + '</th>' + cells + '</tr>';
                    }).join("");
                    if (rows) {
                      statsSection = '<section class="gi-detail-section"><h3>' + (folder === "characters" ? "Түвшний үзүүлэлт ба өсөлт" : "Зэвсгийн түвшний үзүүлэлт") + '</h3><p class="muted small">Түвшин бүрийн суурь үзүүлэлт. “+” тэмдэгтэй түвшин нь өргөлтийн дараах үзүүлэлт.</p><div class="table-wrap gi-stats-table"><table><tbody>' + rows + '</tbody></table></div></section>';
                    }
                  }
                } catch { /* Keep details usable if upstream stats are unavailable. */ }
              }
              const categoryTitle = ({characters:"Дүрийн мэдээлэл",weapons:"Зэвсгийн мэдээлэл",artifacts:"Артефактын мэдээлэл",materials:"Материалын мэдээлэл",talents:"Авьяас чадварын мэдээлэл",constellations:"Одны орны мэдээлэл",domains:"Домэйны мэдээлэл"})[folder] || "Дэлгэрэнгүй мэдээлэл";
              const sourceUrl = "https://genshin-impact.fandom.com/wiki/" + encodeURIComponent(name.replace(/ /g, "_"));
              content.innerHTML = '<section class="gi-detail-section"><h3>' + categoryTitle + '</h3><div class="gi-detail-fields">' + detailRows.join("") + '</div></section>' + statsSection + '<p class="gi-source-note">Мэдээллийн сан: genshin-db · Эх сурвалж: <a href="' + esc(sourceUrl) + '" target="_blank" rel="noopener noreferrer">Genshin Impact Wiki (Fandom)</a>.</p>';
              modal.querySelector("[data-gi-detail-loading]")?.remove();
            } catch (error) {
              modal.querySelector("[data-gi-detail-loading]").textContent = "Мэдээлэл ачаалж чадсангүй. Дахин оролдоно уу.";
            }
          };
          output.querySelectorAll("[data-gi-item-index]").forEach(card => {
            const open = () => openItemDetail(Number(card.dataset.giItemIndex));
            card.addEventListener("click", open);
            card.addEventListener("keydown", event => {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
            });
          });
          const imagePlaceholders = [...output.querySelectorAll("[data-fandom-image]")];
          for (const placeholder of imagePlaceholders) {
            const image = document.createElement("img");
            image.alt = "";
            image.loading = "lazy";
            image.width = 64;
            image.height = 64;
            image.className = "gi-fandom-image";
            placeholder.replaceWith(image);
            const params = new URLSearchParams({ name: placeholder.dataset.name || "", folder: placeholder.dataset.folder || folder });
            fetch("/api/profiles/genshin-image?" + params.toString())
              .then(response => { if (!response.ok) throw new Error("image unavailable"); return response.json(); })
              .then(result => { if (result.url) { image.src = result.url; image.title = result.title || ""; } else image.replaceWith(Object.assign(document.createElement("span"), { className: "gi-public-icon", textContent: "✦" })); })
              .catch(() => image.replaceWith(Object.assign(document.createElement("span"), { className: "gi-public-icon", textContent: "✦" })));
          }
        } catch (error) { output.innerHTML = '<div class="empty-box">' + esc(error.message || "Каталог ачааллахад алдаа гарлаа.") + '</div>'; }
        finally { searchBtn.disabled = false; }
      };
      bindGenshinUidTracker("gd-uid-form", "gd-uid-input", "gd-uid-status", "gd-uid-output", "gd-uid-submit");
      searchBtn.onclick = runCatalogSearch;
      $("gd-catalog-type")?.addEventListener("change", runCatalogSearch);
      runCatalogSearch();
    }
    const gdLogin = $("gd-login-cta");
    if (gdLogin) gdLogin.onclick = () => openAuthModal("signin");
    const gdAskAi = $("gd-ask-ai");
    if (gdAskAi) {
      gdAskAi.onclick = () => {
        const launcher = $("loreverse-ai-launcher");
        const aiPanel = $("loreverse-ai-panel");
        const aiInput = $("loreverse-ai-input");
        if (aiPanel && aiPanel.hidden && launcher) launcher.click();
        if (aiInput) {
          aiInput.value = "Genshin Impact ";
          aiInput.focus();
        }
      };
    }
    $("gd-add-lib").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      switchSection("library");
      $("library-form").reset();
      $("lib-id").value = "";
      $("lib-preset").value = g.id;
      $("lib-game-id").value = g.id;
      $("lib-game-title").value = g.name;
      $("lib-genre").value = g.genre;
      $("lib-platform").value = (g.platforms && g.platforms[0]) || "PC";
      $("library-form-title").textContent = `${g.name} — Санд нэмэх`;
      $("library-form-panel").hidden = false;
    };
    $("gd-add-prof").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      switchSection("profiles");
      $("profile-form").reset();
      $("prof-id").value = "";
      $("prof-game-select").value = g.id;
      $("prof-game-name").value = g.name;
      $("profile-form-title").textContent = `${g.name} — Шинэ профайл`;
      $("profile-form-panel").hidden = false;
    };
    $("gd-add-stat").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      switchSection("stats");
      $("stat-game-select").value = g.id;
      $("stat-game-title").value = g.name;
    };
    $("gd-view-mkt").onclick = () => {
      switchSection("marketplace");
      $("mkt-filter-game").value = g.id;
      state.mktPage = 1;
      loadMarketplace().catch(err => showGlobalNotice(err.message, "error"));
    };
  }

  function renderGamesCatalog() {
    const el = $("games-catalog-list");
    if (!el) return;
    if (!state.catalog.length) {
      el.innerHTML = window.LoreverseUI
        ? window.LoreverseUI.emptyStateHtml({ message: "Тоглоомын каталог ачаалагдаагүй байна." })
        : `<div class="empty-box" style="grid-column:1/-1">Тоглоомын каталог ачаалагдаагүй байна.</div>`;
      return;
    }

    const q = ($("games-search")?.value || "").trim().toLowerCase();
    const plat = $("games-filter-platform")?.value || "";
    const apiType = $("games-filter-api")?.value || "";

    const filtered = state.catalog.filter(g => {
      if (q && !g.name.toLowerCase().includes(q) && !g.genre.toLowerCase().includes(q) && !g.id.toLowerCase().includes(q)) {
        return false;
      }
      if (plat && !(g.platforms || []).includes(plat)) return false;
      if (apiType === "steam" && g.officialApiProvider !== "steam") return false;
      if (apiType === "manual" && g.officialApiProvider === "steam") return false;
      return true;
    });

    if (!filtered.length) {
      el.innerHTML = window.LoreverseUI
        ? window.LoreverseUI.emptyStateHtml({ message: "Хайлтад тохирох тоглоом олдсонгүй." })
        : `<div class="empty-box" style="grid-column:1/-1">Хайлтад тохирох тоглоом олдсонгүй.</div>`;
      return;
    }

    el.innerHTML = filtered
      .map(
        g => `
        <article class="item-card">
          <div>
            <div class="thumb-box">
              <img src="${esc(getGameCover(g.id))}" alt="${esc(g.name)}" loading="lazy" referrerpolicy="no-referrer" data-fallback-text="${esc(g.name)}" data-fallback-src="${esc(getGameCoverFallback(g.id))}">
            </div>
            <div class="meta-line" style="margin-top:12px">
              <span>${esc(g.genre)}</span>
              <span>·</span>
              <span>${esc((g.platforms || []).join(" / "))}</span>
            </div>
            <h3 style="margin-top:6px">${esc(g.name)}</h3>
            <p class="small muted">${esc(g.apiNote)}</p>
          </div>
          <button class="btn secondary sm" type="button" data-catalog-open="${esc(g.id)}" style="width:100%">Дэлгэрэнгүй үзэх</button>
        </article>`
      )
      .join("");

    if (window.LoreverseUI) window.LoreverseUI.bindImageFallbacks(el);
    el.querySelectorAll("[data-catalog-open]").forEach(btn => {
      btn.onclick = () => openGameDetail(btn.dataset.catalogOpen);
    });
  }

  function renderLibrary() {
    const el = $("library-list");
    const ui = window.LoreverseUI;
    if (!state.session) {
      el.innerHTML = ui
        ? ui.emptyStateHtml({
            message: "Тоглоомын сангаа удирдахын тулд LOREVERSE бүртгэлээрээ нэвтэрнэ үү.",
            actionLabel: "Нэвтрэх",
            actionAttr: 'data-empty-login="1"'
          })
        : `<div class="empty-box" style="grid-column:1/-1">Тоглоомын сангаа удирдахын тулд LOREVERSE бүртгэлээрээ нэвтэрнэ үү.</div>`;
      const loginBtn = el.querySelector("[data-empty-login]");
      if (loginBtn) loginBtn.onclick = () => openAuthModal("signin");
      return;
    }
    if (!state.library.length) {
      el.innerHTML = ui
        ? ui.emptyStateHtml({
            message: "Одоогоор тоглоом нэмээгүй байна.",
            actionLabel: "+ Тоглоом нэмэх",
            actionAttr: 'data-empty-add-lib="1"'
          })
        : `<div class="empty-box" style="grid-column:1/-1">Одоогоор тоглоом нэмээгүй байна.</div>`;
      const addBtn = el.querySelector("[data-empty-add-lib]");
      if (addBtn) addBtn.onclick = () => $("toggle-library-form").click();
      return;
    }
    const statusLabels = {
      playing: "Тоглож байгаа",
      completed: "Дуусгасан",
      paused: "Түр зогсоосон",
      wishlist: "Хүслийн жагсаалт"
    };
    el.innerHTML = state.library
      .map(
        g => `
        <article class="item-card">
          <div>
            <div class="meta-line">
              <span>${esc(g.platform)}</span>
              <span>·</span>
              <span>${esc(g.genre)}</span>
              <span>·</span>
              <span>${esc(statusLabels[g.status] || g.status)}</span>
            </div>
            <h3 style="margin-top:8px">${esc(g.gameTitle)}</h3>
            ${g.sourceType === "steam" ? `
              <div class="small muted">Steam AppID: <span class="mono">${esc(g.steamAppId)}</span></div>
              <div class="small muted">Тоглосон цаг: <strong>${(Number(g.playtimeMinutes || 0) / 60).toFixed(1)} цаг</strong>${Number(g.playtime2WeeksMinutes || 0) ? ` · 14 хоног: ${(Number(g.playtime2WeeksMinutes) / 60).toFixed(1)} цаг` : ""}</div>
              ${safeHttps(g.imageUrl || "") ? `<img src="${esc(safeHttps(g.imageUrl))}" alt="${esc(g.gameTitle)}" loading="lazy" style="width:100%;max-width:320px;border-radius:10px;margin-top:8px">` : ""}
              <span class="badge">Steam-ээс импортолсон</span>
            ` : ""}
            ${
              g.playerIdentifier
                ? `<div class="small muted">Тоглогчийн ID: <span class="mono">${esc(g.playerIdentifier)}</span></div>`
                : ""
            }
            ${g.notes ? `<p class="small muted" style="margin-bottom:0">${esc(g.notes)}</p>` : ""}
          </div>
          <div class="actions-row">
            <button class="btn secondary sm" type="button" data-edit-lib="${esc(g.id)}">Засах</button>
            <button class="btn danger sm" type="button" data-del-lib="${esc(g.id)}">Устгах</button>
          </div>
        </article>`
      )
      .join("");

    el.querySelectorAll("[data-edit-lib]").forEach(btn => {
      btn.onclick = () => {
        const item = state.library.find(x => x.id === btn.dataset.editLib);
        if (!item) return;
        $("lib-id").value = item.id;
        $("lib-game-id").value = item.gameId;
        $("lib-game-title").value = item.gameTitle;
        $("lib-genre").value = item.genre;
        $("lib-platform").value = item.platform;
        $("lib-player-id").value = item.playerIdentifier;
        $("lib-status").value = item.status;
        $("lib-notes").value = item.notes;
        $("library-form-title").textContent = "Тоглоомын мэдээлэл засах";
        $("library-form-panel").hidden = false;
        $("library-form-panel").scrollIntoView({ behavior: "smooth" });
      };
    });

    el.querySelectorAll("[data-del-lib]").forEach(btn => {
      btn.onclick = async () => {
        if (btn.dataset.confirm !== "1") {
          btn.dataset.confirm = "1";
          btn.textContent = "Баталгаажуулах?";
          return;
        }
        try {
          await api("/api/library/" + encodeURIComponent(btn.dataset.delLib), { method: "DELETE" });
          await loadLibrary();
          renderDashboard();
          if (state.selectedGameId) renderGameDetail();
        } catch (err) {
          showGlobalNotice(err.message, "error");
        }
      };
    });
  }

  function renderPresenceSettings() {
    const user = state.session?.user || null;
    const form = $("presence-settings-form");
    if (!form) return;
    const controls = form.querySelectorAll("select,button");
    if (!user) {
      controls.forEach(el => { el.disabled = true; });
      $("presence-status-preview").textContent = "Статусаа удирдахын тулд нэвтэрнэ үү.";
      return;
    }
    controls.forEach(el => { el.disabled = false; });
    const meta = user.user_metadata?.loreverse_profile || {};
    const presence = ["auto","online","active","away","busy","dnd","playing","offline"].includes(meta.presenceStatus) ? meta.presenceStatus : "auto";
    const select = $("presence-status-select");
    const gameSelect = $("presence-playing-game");
    select.value = presence;
    gameSelect.innerHTML = state.catalog.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("");
    gameSelect.value = meta.playingGameId || state.catalog[0]?.id || "";
    $("presence-playing-game-wrap").hidden = presence !== "playing";
    const labels = {auto:"Автомат",online:"Онлайн",active:"Идэвхтэй",away:"Түр эзгүй",busy:"Завгүй",dnd:"Бүү саад бол",playing:"Тоглож байна",offline:"Офлайн"};
    const gameName = state.catalog.find(g => g.id === gameSelect.value)?.name || "";
    $("presence-status-preview").textContent = "Одоогийн төлөв: " + labels[presence] + (presence === "playing" && gameName ? " · " + gameName : "");
  }

  function renderAccountProfile() {
    const user = state.session?.user || null;
    const preview = $("account-profile-preview");
    const form = $("account-profile-form");
    if (!preview || !form) return;
    // Keep the live presence form node when preview.innerHTML is rebuilt.
    const presenceForm = $("presence-settings-form");
    if (presenceForm?.parentElement === preview) presenceForm.remove();
    if (!user) {
      preview.innerHTML = '<div class="empty-box">Үндсэн профайлаа тохируулахын тулд нэвтэрнэ үү.</div>';
      form.querySelectorAll("input,textarea,select,button").forEach(el => { el.disabled = true; });
      return;
    }
    form.querySelectorAll("input,textarea,select,button").forEach(el => { el.disabled = false; });
    const meta = user.user_metadata?.loreverse_profile || {};
    form.hidden = true;
    const editButton = $("profile-top-edit");
    if (editButton) editButton.hidden = false;
    const fallbackName = user.user_metadata?.full_name || user.user_metadata?.name || (user.email || "Тоглогч").split("@")[0];
    const displayName = String(meta.displayName || fallbackName).slice(0, 40);
    const avatar = safeHttps(meta.avatarUrl || "");
    const presenceStatus = ["auto","online","active","away","busy","dnd","playing","offline"].includes(meta.presenceStatus) ? meta.presenceStatus : "auto";
    const presenceLabels = { auto: "Автомат", online: "Онлайн", active: "Идэвхтэй", away: "Түр эзгүй", busy: "Завгүй", dnd: "Бүү саад бол", playing: "Тоглож байна", offline: "Офлайн" };
    const playingGameName = presenceStatus === "playing"
      ? (state.catalog.find(game => game.id === meta.playingGameId)?.name || "")
      : "";
    const presenceText = presenceLabels[presenceStatus] + (playingGameName ? " · " + playingGameName : "");
    $("account-profile-name").value = displayName;
    $("account-profile-country").value = String(meta.country || "");
    $("account-profile-bio").value = String(meta.bio || "");
    $("account-profile-avatar-url").value = String(meta.avatarUrl || "");
    $("account-profile-visibility").value = meta.visibility === "public" ? "public" : "private";
    renderPresenceSettings();
    preview.innerHTML = `
      <div class="account-profile-identity">
        ${avatar
          ? `<img class="avatar-img" src="${esc(avatar)}" alt="${esc(displayName)}" referrerpolicy="no-referrer">`
          : `<div class="avatar-fallback">${esc(displayName.slice(0, 1).toUpperCase() || "L")}</div>`}
        <div>
          <strong>${esc(displayName)}</strong>
          <p class="small muted">${esc(meta.country || "Улс / бүс тохируулаагүй")} · LOREVERSE тоглогч</p>
          <span class="profile-presence-status presence-${esc(presenceStatus)}"><span aria-hidden="true">●</span> ${esc(presenceText)}</span>
          <p class="small muted">${esc(meta.bio || "Танилцуулга оруулаагүй байна.")}</p>
          <span class="small muted">${meta.visibility === "public" ? "Нийтийн профайл" : "Хувийн профайл"}</span>
        </div>
      </div>`;
    const steamLink = (state.links || []).find(link => link.provider === "steam" && link.verified);
    const steam = state.steamProfile;
    let steamCard = preview.querySelector(".account-steam-profile");
    if (steamLink) {
      if (!steamCard) {
        steamCard = document.createElement("section");
        steamCard.className = "account-steam-profile";
        steamCard.style.cssText = "grid-column:1/-1;margin-top:14px;padding:14px;border:1px solid var(--border);border-radius:14px;background:var(--surface,transparent)";
        preview.appendChild(steamCard);
      }
      const steamName = steam?.displayName || steamLink.displayName || "Steam хэрэглэгч";
      const steamAvatar = safeHttps(steam?.avatarUrl || "");
      const steamHours = steam?.hoursPlayed;
      steamCard.innerHTML = `
        <div class="row" style="display:flex;align-items:center;gap:12px">
          ${steamAvatar ? `<img src="${esc(steamAvatar)}" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover" referrerpolicy="no-referrer">` : ""}
          <div style="min-width:0;flex:1">
            <strong>Steam профайл</strong>
            <div>${esc(steamName)}</div>
            <div class="small muted mono">${esc(steamLink.externalId)}</div>
          </div>
          <span class="small verified-text">Баталгаажсан</span>
        </div>
        <div class="small muted" style="margin-top:8px">
          ${steam?.steamLevel != null ? `Steam түвшин: ${esc(steam.steamLevel)} · ` : ""}
          ${steamHours != null ? `CS2: ${esc(steamHours)} цаг · ` : ""}
          <a href="https://steamcommunity.com/profiles/${encodeURIComponent(steamLink.externalId)}" target="_blank" rel="noopener noreferrer">Steam профайл нээх ↗</a>
        </div>
        ${steam ? "" : '<div class="small muted" style="margin-top:6px">Steam-ийн нэмэлт мэдээлэл ачаалж байна эсвэл профайл нууцлалтай байна.</div>'}
      `;
    } else if (steamCard) {
      steamCard.remove();
    }
    if (presenceForm) {
      if (presenceForm.parentElement !== preview) preview.appendChild(presenceForm);
      presenceForm.hidden = false;
      presenceForm.style.display = "flex";
      presenceForm.style.visibility = "visible";
      presenceForm.style.opacity = "1";
    }
  }

  function renderProfiles() {
    renderAccountProfile();
    const el = $("profiles-list");
    const ui = window.LoreverseUI;
    if (!state.session) {
      el.innerHTML = ui
        ? ui.emptyStateHtml({
            message: "Тоглоомын профайл үүсгэхийн тулд нэвтэрнэ үү.",
            actionLabel: "Нэвтрэх",
            actionAttr: 'data-empty-login="1"'
          })
        : `<div class="empty-box" style="grid-column:1/-1">Тоглоомын профайл үүсгэхийн тулд нэвтэрнэ үү.</div>`;
      const loginBtn = el.querySelector("[data-empty-login]");
      if (loginBtn) loginBtn.onclick = () => openAuthModal("signin");
      return;
    }
    if (!state.profiles.length) {
      el.innerHTML = ui
        ? ui.emptyStateHtml({
            message: "Профайл хараахан үүсгээгүй байна. Нэг хэрэглэгч олон тоглоомын профайл үүсгэж болно.",
            actionLabel: "+ Профайл үүсгэх",
            actionAttr: 'data-empty-add-prof="1"'
          })
        : `<div class="empty-box" style="grid-column:1/-1">Профайл хараахан үүсгээгүй байна.</div>`;
      const addBtn = el.querySelector("[data-empty-add-prof]");
      if (addBtn) addBtn.onclick = () => $("toggle-profile-form").click();
      return;
    }
    el.innerHTML = state.profiles
      .map(p => {
        const avatar = safeHttps(p.avatarUrl);
        return `
        <article class="item-card">
          <div>
            <div class="avatar-row">
              ${
                avatar
                  ? `<img class="avatar-img" src="${esc(avatar)}" alt="${esc(p.displayName)}" referrerpolicy="no-referrer" data-fallback-text="${esc(p.displayName)}">`
                  : `<div class="avatar-fallback">${esc((p.displayName || "L").slice(0, 1).toUpperCase())}</div>`
              }
              <div>
                <h3 style="margin:0">${esc(p.displayName)}</h3>
                <div class="meta-line">
                  <span>${esc(p.gameName)}</span>
                  ${p.levelRank ? `<span>·</span><span>${esc(p.levelRank)}</span>` : ""}
                </div>
              </div>
            </div>
            <div class="small muted" style="margin-top:10px">
              ID: <span class="mono">${esc(p.playerIdentifier)}</span> · ${p.isPublic ? "Нийтийн" : "Хувийн"}
            </div>
            ${p.bio ? `<p class="small muted" style="margin-bottom:0">${esc(p.bio)}</p>` : ""}
          </div>
          <div class="actions-row">
            <button class="btn sm" type="button" data-details-prof="${esc(p.id)}" hidden aria-hidden="true" tabindex="-1">Load profile data</button>
            <button class="btn secondary sm" type="button" data-edit-prof="${esc(p.id)}">Засах</button>
            <button class="btn danger sm" type="button" data-del-prof="${esc(p.id)}">Устгах</button>
          </div>
          <div class="profile-details small" data-profile-details="${esc(p.id)}" hidden>Тоглоомын мэдээлэл автоматаар татаж байна…</div>
        </article>`;
      })
      .join("");
    if (ui) ui.bindImageFallbacks(el);

    el.querySelectorAll("[data-details-prof]").forEach(btn => {
      btn.onclick = async () => {
        const p = state.profiles.find(x => x.id === btn.dataset.detailsProf);
        if (!p) return;
        const box = el.querySelector(`[data-profile-details="${CSS.escape(p.id)}"]`);
        if (!box) return;
        if (!box.hidden) { box.hidden = true; btn.textContent = "UID мэдээлэл харах"; return; }
        box.hidden = false;
        box.textContent = "Нийтийн тоглоомын мэдээлэл татаж байна…";
        btn.disabled = true;
        try {
          const result = await api("/api/profiles/lookup", {
            method: "POST", body: JSON.stringify({ gameId: p.gameId, playerIdentifier: p.playerIdentifier })
          });
          const d = result.details || {};
          if (d.genshin) {
            if (!window.LoreverseGenshin) {
              throw new Error("Genshin модуль ачаалагдсангүй. Хуудсыг дахин ачаална уу.");
            }
            window.LoreverseGenshin.renderProfileDetails(p, d.genshin, box);

            const catalogButton = box.querySelector("[data-gi-search]");
            if (catalogButton) catalogButton.onclick = async () => {
              const folder = box.querySelector("[data-gi-folder]")?.value || "characters";
              const query = box.querySelector("[data-gi-query]")?.value?.trim() || "";
              const output = box.querySelector("[data-gi-results]");
              if (!query) { output.innerHTML = '<p class="gi-empty">Хайх нэрээ оруулна уу.</p>'; return; }
              catalogButton.disabled = true;
              output.innerHTML = '<p class="gi-empty">Каталог хайж байна…</p>';
              try {
                const found = await api(`/api/profiles/genshin-catalog/${encodeURIComponent(folder)}?q=${encodeURIComponent(query)}`);
                const raw = found.result;
                const items = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
                if (!items.length) { output.innerHTML = '<p class="gi-empty">Тохирох мэдээлэл олдсонгүй.</p>'; return; }
                output.innerHTML = items.slice(0,8).map(item => {
                  const name = item.name || item.Name || item.title || query;
                  const rarity = item.rarity || item.Rarity || "";
                  const desc = item.description || item.Description || item.desc || item.effect || item.setbonus || "";
                  const element = item.element || item.Element || item.weaponType || item.type || "";
                  const imageName = item.images?.filename_icon || item.images?.filename || item.image || "";
                  const imageUrl = typeof imageName === "string" && imageName.startsWith("http") ? imageName : "";
                  return `<article class="gi-catalog-item">${imageUrl ? `<img src="${esc(imageUrl)}" alt="" loading="lazy">` : '<span class="gi-catalog-placeholder">✦</span>'}<div><h3>${esc(name)}</h3><p>${esc([element,rarity ? `${rarity}★` : ""].filter(Boolean).join(" · ") || folder)}</p><small>${esc(String(desc).slice(0,360))}</small></div></article>`;
                }).join("");
              } catch (error) { output.innerHTML = `<p class="gi-empty">${esc(error.message || "Каталог хайхад алдаа гарлаа.")}</p>`; }
              finally { catalogButton.disabled = false; }
            };
            const catalogInput = box.querySelector("[data-gi-query]");
            if (catalogInput) catalogInput.onkeydown = event => { if (event.key === "Enter") catalogButton?.click(); };
            return;
          }
          const st = d.steam || {}, dota = d.dota2;
          const hours = st.gameHours == null ? "Нууц эсвэл мэдээлэл байхгүй" : st.gameHours + " цаг";
          const bans = st.bans ? `VAC: ${st.bans.vacBanned ? "Бан-тай" : "Бангүй"} · Game ban: ${st.bans.gameBanCount} · VAC ban: ${st.bans.vacBanCount} · Economy: ${esc(st.bans.economyBan)}` : "Бан мэдээлэл авах боломжгүй";
          let content = `<div class="profile-details-grid">
            <div><strong>Steam профайл</strong><p>${st.profileUrl ? `<a href="${esc(st.profileUrl)}" target="_blank" rel="noopener">Нээх</a>` : "—"}</p></div>
            <div><strong>Steam level</strong><p>${st.steamLevel ?? "Нууц / боломжгүй"}</p></div>
            <div><strong>${esc(p.gameName)} тоглосон цаг</strong><p>${hours}</p></div>
            <div><strong>Бан төлөв</strong><p>${bans}</p></div>
            <div><strong>Сүүлийн тоглосон тоглоомууд</strong><p>${(st.recentlyPlayedGames || []).map(g => `${esc(g.name)} · ${g.hoursTotal}ц нийт / ${g.hoursRecent}ц сүүлийн 2 долоо хоног`).join("<br>") || "Нийтийн мэдээлэл алга"}</p></div>
          </div>`;
          if (dota) {
            content += `<hr><strong>Dota 2 нэмэлт статистик (OpenDota)</strong>
              <p>Rank tier: ${dota.rankTier ?? "—"} · Leaderboard: ${dota.leaderboardRank ?? "—"} · MMR estimate: ${dota.mmrEstimate ?? "—"}</p>
              <p>Хожил: ${dota.wins ?? "—"} · Хожигдол: ${dota.losses ?? "—"}</p>
              <strong>Их тоглодог баатрууд</strong><p>${(dota.topHeroes || []).map(h => `Hero #${h.heroId}: ${h.games} тоглолт, ${h.wins} хожил`).join("<br>") || "Мэдээлэл алга"}</p>
              <strong>Сүүлийн тоглолтууд</strong><p>${(dota.recentMatches || []).map(m => `#${m.matchId} · K/D/A ${m.kills}/${m.deaths}/${m.assists} · ${m.win ? "Хожил" : "Хожигдол"}`).join("<br>") || "Мэдээлэл алга"}</p>`;
          }
          box.innerHTML = content + `<p class="muted">${esc(result.notice || "")}</p>`;
        } catch (err) { box.textContent = err.message || "Мэдээлэл татаж чадсангүй."; }
        finally { btn.disabled = false; btn.textContent = "Мэдээлэл нуух"; }
      };
      // Automatically fetch public game data as soon as the profile card is rendered.
      btn.click();
    });

    el.querySelectorAll("[data-edit-prof]").forEach(btn => {
      btn.onclick = () => {
        const p = state.profiles.find(x => x.id === btn.dataset.editProf);
        if (!p) return;
        $("prof-id").value = p.id;
        $("prof-display-name").value = p.displayName;
        $("prof-game-select").value = state.catalog.some(g => g.id === p.gameId) ? p.gameId : "custom";
        $("prof-game-name").value = p.gameName;
        $("prof-player-id").value = p.playerIdentifier;
        $("prof-level-rank").value = p.levelRank;
        $("prof-avatar-url").value = p.avatarUrl;
        $("prof-is-public").value = p.isPublic ? "true" : "false";
        $("prof-bio").value = p.bio;
        $("profile-form-title").textContent = "Профайл засах";
        $("profile-form-panel").hidden = false;
        $("profile-form-panel").scrollIntoView({ behavior: "smooth" });
      };
    });

    el.querySelectorAll("[data-del-prof]").forEach(btn => {
      btn.onclick = async () => {
        if (btn.dataset.confirm !== "1") {
          btn.dataset.confirm = "1";
          btn.textContent = "Баталгаажуулах?";
          return;
        }
        try {
          await api("/api/profiles/" + encodeURIComponent(btn.dataset.delProf), { method: "DELETE" });
          await Promise.all([loadProfiles(), loadCommunity()]);
          renderDashboard();
          if (state.selectedGameId) renderGameDetail();
        } catch (err) {
          showGlobalNotice(err.message, "error");
        }
      };
    });
  }

  function renderStats() {
    const tbody = $("stats-table-body");
    if (!state.session) {
      tbody.innerHTML = `<tr><td colspan="7" class="muted">Нэвтэрсний дараа таны статистик харагдана.</td></tr>`;
      return;
    }
    const filterGame = $("stats-filter-game").value;
    const rows = filterGame ? state.stats.filter(s => s.gameId === filterGame) : state.stats;
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="muted">Энэ тоглоомд статистик бүртгэгдээгүй байна.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows
      .map(s => {
        const metricsText = Object.entries(s.customMetrics || {})
          .map(([k, v]) => `${k}: ${v}`)
          .join(" · ");
        return `
        <tr>
          <td><strong>${esc(s.gameTitle)}</strong></td>
          <td class="${s.verified ? "verified-text" : "manual-text"}">
            ${s.verified ? "Баталгаажсан · Steam API" : "Гараар оруулсан · Баталгаажаагүй"}
          </td>
          <td>${esc(s.rankLabel || "—")}</td>
          <td class="num">${s.hoursPlayed !== null ? esc(s.hoursPlayed) + " ц" : "—"}</td>
          <td class="num">${
            s.matchesPlayed !== null ? `${esc(s.matchesPlayed)} / ${esc(s.wins ?? 0)}` : "—"
          }</td>
          <td class="small muted">${esc(metricsText || "—")}</td>
          <td><button class="btn danger sm" type="button" data-del-stat="${esc(s.id)}">Устгах</button></td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-del-stat]").forEach(btn => {
      btn.onclick = async () => {
        const statId = btn.dataset.delStat;
        if (!statId || !window.confirm("Энэ тоглоомын статистикийг бүрмөсөн устгах уу?")) return;
        btn.disabled = true;
        const originalText = btn.textContent;
        btn.textContent = "Устгаж байна…";
        try {
          await api("/api/stats/" + encodeURIComponent(statId), { method: "DELETE" });
          await loadStats();
          renderDashboard();
          if (state.selectedGameId) renderGameDetail();
          showGlobalNotice("Статистик амжилттай устгагдлаа.", "success");
        } catch (err) {
          btn.disabled = false;
          btn.textContent = originalText || "Устгах";
          showGlobalNotice("Статистик устгаж чадсангүй: " + err.message, "error");
        }
      };
    });
  }

  function renderMarketplace() {
    const ui = window.LoreverseUI;
    const gameNames = Object.fromEntries(state.catalog.map(g => [g.id, g.name]));
    const statusLabels = {
      pending: "Шалгагдаж байна",
      active: "Идэвхтэй",
      rejected: "Татгалзсан",
      sold: "Зарагдсан",
      removed: "Устгасан"
    };

    if (state.session) {
      const myEl = $("my-listings-list");
      myEl.innerHTML = state.myListings.length
        ? state.myListings
            .map(
              x => `
            <article class="item-card">
              <div>
                <div class="meta-line">
                  <span>${esc(gameNames[x.gameId] || x.gameId)}</span>
                  <span>·</span>
                  <span class="${x.status === "active" ? "verified-text" : "manual-text"}">${esc(
                statusLabels[x.status] || x.status
              )}</span>
                </div>
                <h3 style="margin-top:8px">${esc(x.title)}</h3>
                <div class="tabular price-text">${esc(money(x.priceMnt))}</div>
                ${
                  x.rejectionReason
                    ? `<p class="small danger-text">Шалтгаан: ${esc(x.rejectionReason)}</p>`
                    : ""
                }
              </div>
              <div class="actions-row">
                <button class="btn secondary sm" type="button" data-edit-mkt="${esc(x.id)}">Засах</button>
                <button class="btn danger sm" type="button" data-del-mkt="${esc(x.id)}">Устгах</button>
              </div>
            </article>`
            )
            .join("")
        : `<div class="empty-box" style="grid-column:1/-1">Та одоогоор зар оруулаагүй байна.</div>`;

      myEl.querySelectorAll("[data-edit-mkt]").forEach(btn => {
        btn.onclick = () => {
          const item = state.myListings.find(x => x.id === btn.dataset.editMkt);
          if (!item) return;
          $("mkt-id").value = item.id;
          $("mkt-game").value = item.gameId;
          $("mkt-price").value = String(item.priceMnt);
          $("mkt-title").value = item.title;
          $("mkt-level").value = item.accountLevel;
          $("mkt-region").value = item.serverRegion;
          $("mkt-contact").value = item.contactNote;
          $("mkt-desc").value = item.description;
          $("mkt-images").value = (item.images || []).join("\n");
          $("mkt-form-title").textContent = "Зар засах (дахин шалгалтад орно)";
          $("mkt-form-panel").hidden = false;
          $("mkt-form-panel").scrollIntoView({ behavior: "smooth" });
        };
      });

      myEl.querySelectorAll("[data-del-mkt]").forEach(btn => {
        btn.onclick = async () => {
          if (btn.dataset.confirm !== "1") {
            btn.dataset.confirm = "1";
            btn.textContent = "Баталгаажуулах?";
            return;
          }
          try {
            await api("/api/marketplace/listings/" + encodeURIComponent(btn.dataset.delMkt), {
              method: "DELETE"
            });
            await loadMarketplace();
            renderDashboard();
          } catch (err) {
            showGlobalNotice(err.message, "error");
          }
        };
      });
    }

    const pubEl = $("mkt-public-list");
    if (!state.publicListings.length) {
      pubEl.innerHTML = ui
        ? ui.emptyStateHtml({ message: "Одоогоор идэвхтэй зар алга." })
        : `<div class="empty-box" style="grid-column:1/-1">Одоогоор идэвхтэй зар алга.</div>`;
    } else {
      pubEl.innerHTML = state.publicListings
        .map(x => {
          const img = safeHttps(x.images && x.images[0]);
          const titleGame = gameNames[x.gameId] || x.gameId;
          return `
          <article class="item-card">
            <div>
              <div class="thumb-box">
                ${
                  img
                    ? `<img src="${esc(img)}" loading="lazy" alt="${esc(x.title)}" referrerpolicy="no-referrer" data-fallback-text="${esc(x.title)}">`
                    : `<div class="thumb-fallback"><div class="thumb-fallback-title">${esc(titleGame)}</div><div class="small muted">Зураг оруулаагүй</div></div>`
                }
              </div>
              <div class="meta-line" style="margin-top:12px">
                <span>${esc(titleGame)}</span>
                ${x.serverRegion ? `<span>·</span><span>${esc(x.serverRegion)}</span>` : ""}
                ${x.accountLevel ? `<span>·</span><span>${esc(x.accountLevel)}</span>` : ""}
              </div>
              <h3 style="margin-top:6px">${esc(x.title)}</h3>
              <div class="tabular price-text">${esc(money(x.priceMnt))}</div>
              <p class="small muted">${esc(String(x.description || "").slice(0, 140))}${
            String(x.description || "").length > 140 ? "…" : ""
          }</p>
              ${x.contactNote ? `<div class="small">Холбоо: ${esc(x.contactNote)}</div>` : ""}
            </div>
            <div>
              <button class="btn secondary sm" type="button" data-report-toggle="${esc(x.id)}" style="width:100%">Зар мэдээлэх</button>
              <form class="report-inline" data-report-form="${esc(x.id)}" hidden style="margin-top:8px">
                <input name="reason" minlength="5" maxlength="500" required placeholder="Мэдээлэх шалтгаан…">
                <button class="btn danger sm" type="submit" style="margin-top:6px;width:100%">Илгээх</button>
              </form>
            </div>
          </article>`;
        })
        .join("");
      if (ui) ui.bindImageFallbacks(pubEl);

      pubEl.querySelectorAll("[data-report-toggle]").forEach(btn => {
        btn.onclick = () => {
          if (!state.session) {
            openAuthModal("signin");
            return;
          }
          const form = pubEl.querySelector(`[data-report-form="${btn.dataset.reportToggle}"]`);
          if (form) form.hidden = !form.hidden;
        };
      });

      pubEl.querySelectorAll("[data-report-form]").forEach(form => {
        form.onsubmit = async e => {
          e.preventDefault();
          const reason = form.querySelector('input[name="reason"]').value.trim();
          try {
            const data = await api(
              "/api/marketplace/listings/" + encodeURIComponent(form.dataset.reportForm) + "/report",
              { method: "POST", body: JSON.stringify({ reason }) }
            );
            form.innerHTML = `<div class="small verified-text">${esc(data.message)}</div>`;
          } catch (err) {
            showGlobalNotice(err.message, "error");
          }
        };
      });
    }

    if (ui) {
      ui.renderPagination($("mkt-pagination"), {
        page: state.mktPage,
        pageSize: state.mktPageSize,
        total: state.mktTotal,
        onPageChange: nextPage => {
          state.mktPage = nextPage;
          loadMarketplace().catch(err => showGlobalNotice(err.message, "error"));
        }
      });
    }
  }

  function renderCommunity() {
    const el = $("community-list");
    const ui = window.LoreverseUI;
    if (!state.community.length) {
      el.innerHTML = `
        <div class="empty-box" style="grid-column:1/-1">
          <strong>Одоогоор нийтэд нээлттэй тоглогчийн профайл алга.</strong>
          <p class="small muted" style="margin:8px 0 12px">Хувийн тохиргоотой профайлууд энд харагдахгүй. Өөрийн тоглоомын профайлыг нийтэд харуулах эсэхээ Профайл хэсгээс тохируулна уу.</p>
          <button class="btn secondary sm" type="button" data-community-profile-settings>Профайл тохируулах</button>
        </div>`;
      const settingsButton = el.querySelector("[data-community-profile-settings]");
      if (settingsButton) settingsButton.onclick = () => switchSection("profiles");
      return;
    }
    el.innerHTML = state.community
      .map(p => {
        const avatar = safeHttps(p.avatarUrl);
        return `
        <article class="item-card">
          <div>
            <div class="avatar-row">
              ${
                avatar
                  ? `<img class="avatar-img" src="${esc(avatar)}" alt="${esc(p.displayName)}" referrerpolicy="no-referrer" data-fallback-text="${esc(p.displayName)}">`
                  : `<div class="avatar-fallback">${esc((p.displayName || "L").slice(0, 1).toUpperCase())}</div>`
              }
              <div>
                <h3 style="margin:0">${esc(p.displayName)}</h3>
                <div class="meta-line">
                  <span>${esc(p.gameName)}</span>
                  ${p.levelRank ? `<span>·</span><span>${esc(p.levelRank)}</span>` : ""}
                </div>
              </div>
            </div>
            <div class="small muted" style="margin-top:10px">ID: <span class="mono">${esc(p.playerIdentifier)}</span></div>
            ${p.bio ? `<p class="small muted" style="margin-bottom:0">${esc(p.bio)}</p>` : ""}
          </div>
        </article>`;
      })
      .join("");
    if (ui) ui.bindImageFallbacks(el);
  }

  async function loadLibrary() {
    const el = $("library-list");
    const ui = window.LoreverseUI;
    if (!state.session) {
      state.library = [];
      renderLibrary();
      return;
    }
    if (ui && el) el.innerHTML = ui.skeletonCardsHtml(3);
    try {
      const p = new URLSearchParams();
      if ($("lib-search").value.trim()) p.set("q", $("lib-search").value.trim());
      if ($("lib-filter-platform").value) p.set("platform", $("lib-filter-platform").value);
      if ($("lib-filter-status").value) p.set("status", $("lib-filter-status").value);
      const data = await api("/api/library?" + p.toString());
      state.library = data.games || [];
      renderLibrary();
      renderAccountSteamSummary();
    } catch (err) {
      if (ui && el) {
        el.innerHTML = ui.errorStateHtml({ message: err.message, retryId: "lib-retry-btn" });
        const retry = $("lib-retry-btn");
        if (retry) retry.onclick = loadLibrary;
      }
      throw err;
    }
  }

  async function loadProfiles() {
    const el = $("profiles-list");
    const ui = window.LoreverseUI;
    if (!state.session) {
      state.profiles = [];
      renderProfiles();
      return;
    }
    if (ui && el) el.innerHTML = ui.skeletonCardsHtml(3);
    try {
      const data = await api("/api/profiles");
      state.profiles = data.profiles || [];
      renderProfiles();
    } catch (err) {
      if (ui && el) {
        el.innerHTML = ui.errorStateHtml({ message: err.message, retryId: "prof-retry-btn" });
        const retry = $("prof-retry-btn");
        if (retry) retry.onclick = loadProfiles;
      }
      throw err;
    }
  }

  function renderFriends() {
    const incoming = $("friends-incoming-list");
    const outgoing = $("friends-outgoing-list");
    const accepted = $("friends-accepted-list");
    if (!incoming || !outgoing || !accepted) return;
    const card = (r, mode) => {
      const p = r.user || {};
      const name = esc(p.display_name || p.displayName || p.username || "LOREVERSE тоглогч");
      const avatar = safeHttps(p.avatar_url || p.avatarUrl || "");
      const face = avatar ? `<img class="avatar-img" src="${esc(avatar)}" alt="" loading="lazy">` : `<span class="avatar-fallback">${name.slice(0,1).toUpperCase()}</span>`;
      const actions = mode === "incoming"
        ? `<button class="btn sm" type="button" data-friend-accept="${esc(r.id)}">Зөвшөөрөх</button><button class="btn secondary sm" type="button" data-friend-reject="${esc(r.id)}">Татгалзах</button>`
        : mode === "outgoing" ? `<span class="small muted">Хариу хүлээж байна</span><button class="btn secondary sm" type="button" data-friend-cancel="${esc(r.id)}">Буцаах</button>` : '<span class="small verified-text">Найзууд</span>';
      return `<div class="friend-row">${face}<div class="friend-row-copy"><strong>${name}</strong><small class="muted">${esc(p.username ? "@"+p.username : p.country || "")}</small></div><div class="friend-row-actions">${actions}</div></div>`;
    };
    incoming.innerHTML = state.friendRequests.filter(r => r.direction === "incoming" && r.status === "pending").map(r => card(r,"incoming")).join("") || '<p class="small muted">Ирсэн хүсэлт алга.</p>';
    outgoing.innerHTML = state.friendRequests.filter(r => r.direction === "outgoing" && r.status === "pending").map(r => card(r,"outgoing")).join("") || '<p class="small muted">Илгээсэн хүсэлт алга.</p>';
    accepted.innerHTML = state.friendRequests.filter(r => r.status === "accepted").map(r => card(r,"accepted")).join("") || '<p class="small muted">Найз хараахан алга.</p>';
    const results = $("friends-search-results");
    if (results) results.innerHTML = state.friendSearchResults.map(u => {
      const name = esc(u.displayName || u.username || "LOREVERSE тоглогч");
      const avatar = safeHttps(u.avatarUrl);
      const face = avatar ? `<img class="avatar-img" src="${esc(avatar)}" alt="" loading="lazy">` : `<span class="avatar-fallback">${name.slice(0,1).toUpperCase()}</span>`;
      let action = '<button class="btn sm" type="button" data-friend-send="'+esc(u.userId)+'">Найз болох</button>';
      if (u.requestStatus === "accepted") action = '<span class="small verified-text">Найзууд</span>';
      else if (u.requestStatus === "pending" && u.direction === "outgoing") action = '<span class="small muted">Хүсэлт илгээсэн</span>';
      else if (u.requestStatus === "pending" && u.direction === "incoming") action = '<span class="small muted">Танд хүсэлт илгээсэн</span>';
      return `<div class="friend-row">${face}<div class="friend-row-copy"><strong>${name}</strong><small class="muted">${esc(u.username ? "@"+u.username : u.country || "")}</small></div><div class="friend-row-actions">${action}</div></div>`;
    }).join("") || ( $("friends-search-input")?.value.trim().length >= 2 ? '<p class="small muted">Тохирох нийтийн профайл олдсонгүй.</p>' : "");
  }

  async function loadFriendRequests() {
    if (!state.session) {
      state.friendRequests = [];
      state.friendSearchResults = [];
      renderFriends();
      return;
    }
    const user = state.session.user;
    const meta = user.user_metadata?.loreverse_profile || {};
    const fallbackName = user.user_metadata?.full_name || user.user_metadata?.name || (user.email || "Тоглогч").split("@")[0];
    await api("/api/profiles/social-profile", {
      method: "PUT",
      body: JSON.stringify({
        displayName: String(meta.displayName || fallbackName).slice(0, 60),
        avatarUrl: String(meta.avatarUrl || ""),
        bio: String(meta.bio || ""),
        country: String(meta.country || ""),
        isPublic: meta.visibility === "public"
      })
    });
    const data = await api("/api/profiles/friends/requests");
    state.friendRequests = data.requests || [];
    renderFriends();
  }

  async function searchFriends() {
    const input = $("friends-search-input");
    const q = input?.value.trim() || "";
    const msg = $("friends-message");
    if (q.length < 2) {
      state.friendSearchResults = [];
      renderFriends();
      if (msg) msg.textContent = "Хайхын тулд дор хаяж 2 тэмдэгт оруулна уу.";
      return;
    }
    if (msg) msg.textContent = "Хайж байна…";
    try {
      const data = await api("/api/profiles/friends/search?q=" + encodeURIComponent(q));
      state.friendSearchResults = data.users || [];
      renderFriends();
      if (msg) msg.textContent = state.friendSearchResults.length ? "Хайлтын үр дүн." : "Тохирох нийтийн профайл олдсонгүй.";
    } catch (err) { if (msg) msg.textContent = err.message; }
  }

  async function loadStats() {
    if (!state.session) {
      state.stats = [];
      renderStats();
      return;
    }
    const data = await api("/api/stats");
    state.stats = data.stats || [];
    renderStats();
  }

  async function loadMarketplace() {
    const pubEl = $("mkt-public-list");
    const ui = window.LoreverseUI;
    if (ui && pubEl) pubEl.innerHTML = ui.skeletonCardsHtml(3);
    try {
      const p = new URLSearchParams();
      if ($("mkt-q").value.trim()) p.set("q", $("mkt-q").value.trim());
      if ($("mkt-filter-game").value) p.set("game", $("mkt-filter-game").value);
      if ($("mkt-max-price").value) p.set("maxPrice", $("mkt-max-price").value);
      p.set("page", String(state.mktPage || 1));
      const pub = await api("/api/marketplace/listings?" + p.toString());
      state.publicListings = pub.listings || [];
      state.mktTotal = Number(pub.total || 0);
      state.mktPage = Number(pub.page || 1);
      state.mktPageSize = Number(pub.pageSize || 24);
      if (state.session) {
        const mine = await api("/api/marketplace/mine");
        state.myListings = mine.listings || [];
      } else {
        state.myListings = [];
      }
      renderMarketplace();
    } catch (err) {
      if (ui && pubEl) {
        pubEl.innerHTML = ui.errorStateHtml({ message: err.message, retryId: "mkt-sec-retry-btn" });
        const retry = $("mkt-sec-retry-btn");
        if (retry) retry.onclick = loadMarketplace;
      }
      throw err;
    }
  }


  async function loadCommunityRooms() {
    const list = $("community-room-list");
    if (!list) return;
    if (!state.session) {
      list.innerHTML = '<div class="empty-box">Өрөө үзэх, нэгдэхийн тулд LOREVERSE-д нэвтэрнэ үү.</div>';
      $("room-create-message").textContent = "Өрөө үүсгэхийн тулд нэвтэрнэ үү.";
      return;
    }
    list.innerHTML = '<div class="muted small">Өрөөнүүдийг ачаалж байна…</div>';
    const [publicResult, mineResult] = await Promise.allSettled([
      api("/api/community/rooms"),
      api("/api/community/rooms/mine")
    ]);
    if (publicResult.status === "rejected") {
      list.innerHTML = '<div class="empty-box">' + esc(publicResult.reason.message) + '</div>';
      return;
    }
    const publicRooms = publicResult.value.rooms || [];
    const mine = mineResult.status === "fulfilled" ? (mineResult.value.rooms || []) : [];
    const byId = new Map();
    [...publicRooms,...mine].forEach(room => byId.set(room.id,{...(byId.get(room.id)||{}),...room,isMember:room.isMember ?? Boolean(room.role)}));
    state.communityRooms = [...byId.values()].filter(r => r.status === "open");
    renderCommunityRooms();
  }

  function renderCommunityRooms() {
    const el = $("community-room-list");
    if (!el) return;
    const rooms = state.communityRooms || [];
    $("room-count").textContent = rooms.length + " өрөө";
    if (!rooms.length) {
      el.innerHTML = '<div class="empty-box">Одоогоор нээлттэй өрөө алга. Эхний өрөөг та үүсгээрэй.</div>';
      return;
    }
    el.innerHTML = rooms.map(room => {
      const logo = (String(room.title || "L").trim().slice(0, 2) || "L").toLocaleUpperCase("mn-MN");
      const logoMarkup = room.logoUrl ? `<img class="community-room-logo-image" src="${esc(safeHttps(room.logoUrl))}" alt="">` : esc(logo);
      return `<article class="community-room-card">
        <button class="community-room-profile-trigger" type="button" data-room-profile="${esc(room.id)}" aria-label="${esc(room.title)} өрөөний профайл нээх">
          <span class="community-room-logo" aria-hidden="true">${logoMarkup}</span>
        </button>
      </article>`;
    }).join("");
    el.querySelectorAll("[data-room-profile]").forEach(btn => {
      btn.onclick = async () => {
        const room = (state.communityRooms || []).find(item => item.id === btn.dataset.roomProfile);
        if (!room) return;
        if (!room.isMember) {
          openCommunityRoomProfile(room.id);
          return;
        }
        await openCommunityRoom(room.id);
      };
    });
  }

  function openCommunityRoomProfile(roomId) {
    const room = (state.communityRooms || []).find(item => item.id === roomId);
    if (!room) return;
    const el = $("community-room-list");
    if (!el) return;
    const joined = Boolean(room.isMember);
    const mine = room.createdBy === state.session?.user?.id;
    // Selecting a joined room enables its post tab without forcing the user into room chat.
    if (joined) {
      state.activeCommunityRoomId = room.id;
      state.activeCommunityRoom = room;
      updateCommunityFeedTabs();
    }
    const profile = document.createElement("div");
    profile.className = "room-profile-backdrop";
    profile.innerHTML = `<section class="room-profile-dialog" role="dialog" aria-modal="true" aria-labelledby="room-profile-title">
      <button class="room-profile-close" type="button" aria-label="Хаах">×</button>
      <div class="room-profile-logo" aria-hidden="true">${room.logoUrl ? `<img src="${esc(safeHttps(room.logoUrl))}" alt="">` : esc((String(room.title || "L").trim().slice(0, 2) || "L").toLocaleUpperCase("mn-MN"))}</div>
      <h3 id="room-profile-title">${esc(room.title)}</h3>
      <p class="room-profile-game">${esc(room.gameName)}</p>
      <div class="room-profile-facts">
        <span>${room.visibility === "private" ? "Хувийн өрөө" : "Нээлттэй өрөө"}</span>
        <span>${Number(room.memberCount || (joined ? 1 : 0))} / ${Number(room.maxMembers || 0)} гишүүн</span>
        <span>${room.voiceEnabled ? "Дуут чат" : "Текст чат"}</span>
      </div>
      ${room.description ? `<p class="room-profile-description">${esc(room.description)}</p>` : ""}
      <div class="room-profile-actions">
        ${joined ? '<button class="btn sm" type="button" data-room-profile-open>Өрөөнд орох</button>' : room.visibility === "public" ? `<button class="btn sm" type="button" data-room-profile-join>Нэгдэх</button>` : '<span class="small muted">Хувийн өрөөнд урилгын кодоор нэгдэнэ.</span>'}
        ${mine ? '<button class="btn secondary sm" type="button" data-room-edit>✎ Өрөө засах</button>' : ""}
      </div>
    </section>`;
    el.append(profile);
    const close = () => profile.remove();
    profile.querySelector(".room-profile-close").onclick = close;
    const editBtn=profile.querySelector("[data-room-edit]");
    if(editBtn)editBtn.onclick=()=>{close();openCommunityRoomEdit(room);};
    profile.addEventListener("click", event => { if (event.target === profile) close(); });
    const openBtn = profile.querySelector("[data-room-profile-open]");
    if (openBtn) openBtn.onclick = async () => { close(); await openCommunityRoom(room.id); };
    const joinBtn = profile.querySelector("[data-room-profile-join]");
    if (joinBtn) joinBtn.onclick = async () => {
      joinBtn.disabled = true;
      try {
        await api("/api/community/rooms/" + encodeURIComponent(room.id) + "/join", {method:"POST", body:"{}"});
        close();
        await loadCommunityRooms();
        await openCommunityRoom(room.id);
      } catch (err) {
        showGlobalNotice(err.message, "error");
        joinBtn.disabled = false;
      }
    };
  }


  async function openCommunityRoomRoles(room) {
    const backdrop=document.createElement("div");backdrop.className="room-roles-backdrop";
    backdrop.innerHTML=`<section class="room-roles-dialog" role="dialog" aria-modal="true" aria-labelledby="room-roles-title">
      <header><h3 id="room-roles-title">Өрөөний эрх удирдах</h3><button type="button" class="room-roles-close" aria-label="Хаах">×</button></header>
      <p class="small muted">Зөвхөн өрөөний эзэмшигч эрх олгоно. Дээд хэмжээ: 3 админ, 5 модератор.</p>
      <button type="button" class="btn secondary sm" id="room-owner-emoji-toggle">Эможи удирдах</button>
      <div class="room-owner-emoji-manager" id="room-owner-emoji-manager" hidden>
        <strong>Өрөөний эможи</strong>
        <div class="room-custom-emoji-list" id="room-owner-emoji-list"><small class="muted">Эможи ачаалж байна…</small></div>
        <form id="room-owner-emoji-form">
          <input name="name" maxlength="32" required placeholder="Эможигийн нэр">
          <input name="file" type="file" accept="image/png,image/gif,image/webp" required>
          <button class="btn secondary sm" type="submit">Эможи нэмэх</button>
          <small class="muted">PNG/GIF/WEBP · 512KB хүртэл. Зөвхөн энэ өрөөнд ашиглана.</small>
        </form>
      </div>
      <div class="room-roles-add">
        <label for="room-role-member-search">Админ эсвэл модератор нэмэх</label>
        <input id="room-role-member-search" type="search" placeholder="Гишүүний нэрээр хайх…" autocomplete="off">
        <small class="muted">Зөвхөн энэ өрөөнд бүртгэлтэй гишүүдийг сонгоно.</small>
      </div>
      <div class="room-roles-list"><div class="muted small">Гишүүд ачаалж байна…</div></div>
      <small class="room-roles-status muted" aria-live="polite"></small>
    </section>`;
    document.body.append(backdrop);
    const close=()=>backdrop.remove();
    backdrop.querySelector(".room-roles-close").onclick=close;
    backdrop.addEventListener("click",e=>{if(e.target===backdrop)close();});
    const list=backdrop.querySelector(".room-roles-list"),status=backdrop.querySelector(".room-roles-status");
    const search=backdrop.querySelector("#room-role-member-search");
    const emojiToggle=backdrop.querySelector("#room-owner-emoji-toggle");
    const emojiManager=backdrop.querySelector("#room-owner-emoji-manager");
    const emojiList=backdrop.querySelector("#room-owner-emoji-list");
    const loadOwnerEmojis=async()=>{
      const data=await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis");
      const emojis=data.emojis||[];
      emojiList.innerHTML=emojis.map(em=>`<span><img src="${esc(safeHttps(em.image_url))}" alt=""><small>${esc(em.name)}</small><button type="button" data-owner-emoji-delete="${esc(em.id)}" aria-label="Устгах">×</button></span>`).join("")||'<small class="muted">Одоогоор эможи нэмээгүй.</small>';
      emojiList.querySelectorAll("[data-owner-emoji-delete]").forEach(btn=>btn.onclick=async()=>{
        btn.disabled=true;
        try{
          await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis/"+encodeURIComponent(btn.dataset.ownerEmojiDelete),{method:"DELETE"});
          await loadOwnerEmojis();
          if(state.activeCommunityRoomId===room.id){const fresh=await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis");state.roomCustomEmojis=fresh.emojis||[];renderCommunityRoomChat();}
        }catch(err){status.textContent=err.message||"Эможи устгаж чадсангүй.";btn.disabled=false;}
      });
    };
    emojiToggle.onclick=async()=>{
      emojiManager.hidden=!emojiManager.hidden;
      if(!emojiManager.hidden){emojiList.innerHTML='<small class="muted">Ачаалж байна…</small>';try{await loadOwnerEmojis();}catch(err){emojiList.textContent=err.message;}}
    };
    backdrop.querySelector("#room-owner-emoji-form").onsubmit=async e=>{
      e.preventDefault();
      const form=e.currentTarget,file=form.elements.file.files[0],name=form.elements.name.value.trim();
      if(!file||file.size>512*1024){status.textContent="Эможи 512KB-аас бага PNG/GIF/WEBP файл байна.";return;}
      if(!state.supabase){status.textContent="Зураг хадгалах үйлчилгээ холбогдоогүй.";return;}
      const submit=form.querySelector('button[type="submit"]');submit.disabled=true;status.textContent="Эможи хадгалж байна…";
      try{
        const ext=file.name.split(".").pop().toLowerCase(),storagePath=room.id+"/"+crypto.randomUUID()+"."+ext;
        const {error}=await state.supabase.storage.from("room-emojis").upload(storagePath,file,{contentType:file.type,upsert:false});
        if(error)throw error;
        const {data}=state.supabase.storage.from("room-emojis").getPublicUrl(storagePath);
        await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis",{method:"POST",body:JSON.stringify({name,imageUrl:data.publicUrl,storagePath})});
        form.reset();await loadOwnerEmojis();status.textContent="Эможи нэмэгдлээ.";
        if(state.activeCommunityRoomId===room.id){const fresh=await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis");state.roomCustomEmojis=fresh.emojis||[];renderCommunityRoomChat();}
      }catch(err){status.textContent=err.message||"Эможи нэмэхэд алдаа гарлаа.";}
      finally{submit.disabled=false;}
    };
    const roleNames={owner:"Эзэмшигч",admin:"Админ",moderator:"Модератор",member:"Гишүүн"};
    let members=[];
    const renderMembers=()=>{
      const query=(search.value||"").trim().toLocaleLowerCase();
      const filtered=members.filter(m=>{
        const name=m.profile?.display_name||m.profile?.username||("Гишүүн "+String(m.user_id).slice(0,8));
        return !query||name.toLocaleLowerCase().includes(query);
      });
      list.innerHTML=filtered.map(m=>{
        const name=m.profile?.display_name||m.profile?.username||("Гишүүн "+String(m.user_id).slice(0,8));
        const role=m.isOwner?"owner":m.role;
        return `<div class="room-role-row" data-user-id="${esc(m.user_id)}">
          <div class="room-role-person"><strong>${esc(name)}</strong><small>${esc(roleNames[role]||role)}</small></div>
          ${m.isOwner?'<span class="room-role-owner">Эзэмшигч</span>':`<select aria-label="${esc(name)} эрх"><option value="member" ${role==="member"?"selected":""}>Гишүүн</option><option value="admin" ${role==="admin"?"selected":""}>Админ</option><option value="moderator" ${role==="moderator"?"selected":""}>Модератор</option></select><button type="button" class="btn secondary sm" data-save-role>Хадгалах</button>`}
        </div>`;
      }).join("")||'<div class="empty-box">Тохирох гишүүн олдсонгүй.</div>';
      list.querySelectorAll("[data-save-role]").forEach(button=>button.onclick=async()=>{
        const row=button.closest(".room-role-row"),userId=row.dataset.userId,role=row.querySelector("select").value;
        button.disabled=true;status.textContent="Эрх шинэчилж байна…";
        try{
          await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/members/"+encodeURIComponent(userId)+"/role",{method:"PATCH",body:JSON.stringify({role})});
          const member=members.find(m=>m.user_id===userId);
          if(member)member.role=role;
          status.textContent="Эрх шинэчлэгдлээ.";
          renderMembers();
        }catch(err){status.textContent=err.message||"Эрх шинэчилж чадсангүй.";button.disabled=false;}
      });
    };
    search.addEventListener("input",renderMembers);
    try{
      const data=await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/members");
      members=data.members||[];
      renderMembers();
    }catch(err){list.innerHTML='<div class="empty-box">'+esc(err.message)+'</div>';}
  }

  function openCommunityRoomEdit(room) {
    const host=document.body;
    const modal=document.createElement("div"); modal.className="room-edit-backdrop";
    const games=state.catalog||[];
    modal.innerHTML=`<section class="room-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="room-edit-title">
      <header class="room-edit-heading"><h3 id="room-edit-title">✎ Өрөө засах</h3><button type="button" class="room-edit-close" aria-label="Хаах">×</button></header>
      <form id="room-edit-form">
        <div class="room-edit-logo-wrap"><div class="room-edit-logo-preview">${room.logoUrl?`<img src="${esc(safeHttps(room.logoUrl))}" alt="">`:esc((room.title||"L").slice(0,2).toUpperCase())}</div>
          <label class="room-edit-logo-button" title="Лого зураг солих">📷<input id="room-edit-logo-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label>
        </div>
        <label>Өрөөний нэр *<input id="room-edit-title-input" minlength="3" maxlength="60" required value="${esc(room.title)}"></label>
        <label>Тоглоом / Ангилал<select id="room-edit-game">${games.map(g=>`<option value="${esc(g.id)}" ${g.id===room.gameId?"selected":""}>${esc(g.name)}</option>`).join("")}</select></label>
        <label>Төрөл<select id="room-edit-visibility"><option value="public" ${room.visibility==="public"?"selected":""}>Нээлттэй өрөө</option><option value="private" ${room.visibility==="private"?"selected":""}>Хувийн өрөө</option></select></label>
        <label>Гишүүдийн хязгаар<select id="room-edit-capacity">${[2,4,5,8,10,20].map(n=>`<option value="${n}" ${n===Number(room.maxMembers)?"selected":""}>${n} хүртэл гишүүн</option>`).join("")}</select></label>
        <label>Тодорхойлолт<textarea id="room-edit-description" maxlength="500" rows="3">${esc(room.description||"")}</textarea></label>
        <div class="room-edit-footer"><button type="button" class="btn danger sm" id="room-edit-cancel">Цуцлах</button><button type="submit" class="btn sm" id="room-edit-save">✓ Хадгалах</button></div>
        <small id="room-edit-status" class="muted" aria-live="polite"></small>
      </form>
    </section>`;
    host.append(modal);
    let logoUrl=room.logoUrl||null, selectedFile=null;
    const close=()=>modal.remove();
    modal.querySelectorAll(".room-edit-close,#room-edit-cancel").forEach(b=>b.onclick=close);
    modal.querySelector("#room-edit-logo-file").onchange=e=>{
      const file=e.target.files?.[0];if(!file)return;
      if(file.size>5*1024*1024){showGlobalNotice("Лого зураг 5MB-аас бага байх ёстой.","error");e.target.value="";return;}
      if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)){showGlobalNotice("PNG, JPG, WEBP эсвэл GIF зураг сонгоно уу.","error");e.target.value="";return;}
      selectedFile=file;const preview=modal.querySelector(".room-edit-logo-preview");preview.innerHTML="";const img=document.createElement("img");img.src=URL.createObjectURL(file);preview.append(img);
    };
    modal.querySelector("#room-edit-form").onsubmit=async e=>{
      e.preventDefault();const save=modal.querySelector("#room-edit-save"),status=modal.querySelector("#room-edit-status");save.disabled=true;status.textContent="Хадгалж байна…";
      try{
        if(selectedFile){
          const ext=selectedFile.name.split(".").pop().toLowerCase(),path=room.id+"/"+crypto.randomUUID()+"."+ext;
          const {error}=await state.supabase.storage.from("room-logos").upload(path,selectedFile,{contentType:selectedFile.type,upsert:true});if(error)throw error;
          logoUrl=state.supabase.storage.from("room-logos").getPublicUrl(path).data.publicUrl;
        }
        const game=games.find(g=>g.id===modal.querySelector("#room-edit-game").value);if(!game)throw new Error("Тоглоом сонгоно уу.");
        const data=await api("/api/community/rooms/"+encodeURIComponent(room.id),{method:"PATCH",body:JSON.stringify({
          title:modal.querySelector("#room-edit-title-input").value,description:modal.querySelector("#room-edit-description").value,
          gameId:game.id,gameName:game.name,visibility:modal.querySelector("#room-edit-visibility").value,
          maxMembers:Number(modal.querySelector("#room-edit-capacity").value),logoUrl
        })});
        Object.assign(room,data.room);if(state.activeCommunityRoomId===room.id)state.activeCommunityRoom=data.room;
        await loadCommunityRooms();close();showGlobalNotice("Өрөөний мэдээлэл шинэчлэгдлээ.","success");
        if(state.activeCommunityRoomId===room.id)renderCommunityRoomChat();
      }catch(err){status.textContent=err.message;save.disabled=false;}
    };
  }

  async function stopRoomVoiceChat() {
    Object.values(state.roomVoicePeers || {}).forEach(pc => { try { pc.close(); } catch {} });
    state.roomVoicePeers = {};
    if (state.roomVoiceStream) state.roomVoiceStream.getTracks().forEach(track => track.stop());
    state.roomVoiceStream = null;
    state.roomVoiceMuted = false;
    state.roomVoiceMembers = [];
    document.querySelectorAll("[id^=\"room-voice-audio-\"]").forEach(el=>el.remove());
    if (state.roomVoiceChannel && state.supabase) await state.supabase.removeChannel(state.roomVoiceChannel).catch(() => {});
    state.roomVoiceChannel = null;
  }

  async function startRoomVoiceChat(roomId) {
    if (!state.session || !state.supabase?.channel) throw new Error("Дуут чат ашиглахын тулд нэвтэрнэ үү.");
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error("Энэ браузер WebRTC дуудлага дэмжихгүй байна.");
    await stopRoomVoiceChat();
    state.roomVoiceStream = await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    const userId = state.session.user.id;
    const channel = state.supabase.channel("room-voice-"+roomId,{config:{broadcast:{self:false},presence:{key:userId}}});
    state.roomVoiceChannel = channel;
    const sendSignal = (to, signal) => channel.send({type:"broadcast",event:"signal",payload:{from:userId,to,signal}});
    const makePeer = async peerId => {
      if (state.roomVoicePeers[peerId]) return state.roomVoicePeers[peerId];
      const pc = new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});
      state.roomVoicePeers[peerId] = pc;
      state.roomVoiceStream.getTracks().forEach(track => pc.addTrack(track,state.roomVoiceStream));
      pc.onicecandidate = event => { if(event.candidate) sendSignal(peerId,{type:"ice",candidate:event.candidate}); };
      pc.ontrack = event => {
        let audio = document.getElementById("room-voice-audio-"+peerId);
        if(!audio){audio=document.createElement("audio");audio.id="room-voice-audio-"+peerId;audio.autoplay=true;audio.playsInline=true;document.body.append(audio);}
        audio.srcObject = event.streams[0]; audio.play().catch(()=>{});
      };
      pc.onconnectionstatechange = () => { if(["failed","closed","disconnected"].includes(pc.connectionState)){try{pc.close();}catch{} delete state.roomVoicePeers[peerId];} };
      return pc;
    };
    channel.on("broadcast",{event:"signal"},async({payload})=>{
      if(!payload || payload.to!==userId || payload.from===userId) return;
      try{
        const pc=await makePeer(payload.from), sig=payload.signal;
        if(sig.type==="offer"){
          await pc.setRemoteDescription(sig.description);
          const answer=await pc.createAnswer(); await pc.setLocalDescription(answer);
          await sendSignal(payload.from,{type:"answer",description:pc.localDescription});
        }else if(sig.type==="answer" && pc.signalingState==="have-local-offer"){
          await pc.setRemoteDescription(sig.description);
        }else if(sig.type==="ice" && sig.candidate){
          await pc.addIceCandidate(sig.candidate);
        }
      }catch(err){console.warn("Room voice signaling:",err);}
    }).on("presence",{event:"sync"},async()=>{
      const peers=channel.presenceState();
      for(const peerId of Object.keys(peers)){
        if(peerId===userId || peerId<userId || state.roomVoicePeers[peerId]) continue;
        try{
          const pc=await makePeer(peerId), offer=await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendSignal(peerId,{type:"offer",description:pc.localDescription});
        }catch(err){console.warn("Room voice offer:",err);}
      }
      const entries=Object.entries(peers).flatMap(([id,items])=>(items||[]).map(item=>({id,name:item.user_name||"Тоглогч"})));
      state.roomVoiceMembers=entries;
      const count=entries.length;
      const status=$("room-voice-status-text");
      if(status) status.textContent=count+" хүн дуут чатад холбогдсон";
      const memberList=$("room-voice-members");
      if(memberList) memberList.innerHTML=entries.map(item=>'<span class="room-voice-member">'+esc(item.name)+(item.id===userId?' (Та)':'')+'</span>').join("")||'<small class="muted">Одоогоор хүн алга</small>';
    }).subscribe(async status=>{
      if(status==="SUBSCRIBED") await channel.track({user_id:userId,user_name:state.userProfile?.display_name||state.userProfile?.username||"Тоглогч",joined_at:new Date().toISOString()});
    });
  }

  async function openCommunityRoom(roomId) {
    const room = state.communityRooms.find(r => r.id === roomId);
    if (!room) return;
    await stopRoomVoiceChat();
    state.activeCommunityRoomId = roomId;
    state.activeCommunityRoom = room;
    state.communityFeedMode = "room";
    await loadCommunityRoomPosts(roomId);
    updateCommunityFeedTabs();
    const panel = $("room-chat-panel");
    panel.classList.add("is-active");
    panel.innerHTML = '<div class="muted small">Чат ачаалж байна…</div>';
    try {
      const [data,emojiData] = await Promise.all([
        api("/api/community/rooms/"+encodeURIComponent(roomId)+"/messages"),
        api("/api/community/rooms/"+encodeURIComponent(roomId)+"/emojis")
      ]);
      state.communityRoomMessages = data.messages || [];
      state.roomCustomEmojis = emojiData.emojis || [];
      renderCommunityRoomChat();
      if (state.roomRealtimeChannel && state.supabase) {
        await state.supabase.removeChannel(state.roomRealtimeChannel).catch(() => {});
        state.roomRealtimeChannel = null;
      }
      if (state.supabase?.channel) {
        state.roomRealtimeChannel = state.supabase.channel("community-room-"+roomId)
          .on("postgres_changes",{event:"INSERT",schema:"public",table:"community_room_messages",filter:"room_id=eq."+roomId},payload=>{
            if (state.activeCommunityRoomId !== roomId || state.communityRoomMessages.some(m=>m.id===payload.new.id)) return;
            state.communityRoomMessages.push({...payload.new,author:null});
            renderCommunityRoomChat();
          }).subscribe();
      }
    } catch(err) {
      panel.innerHTML = '<div class="empty-box">'+esc(err.message)+'</div>';
    }
  }

  function renderCommunityRoomChat() {
    const room = state.activeCommunityRoom;
    const panel = $("room-chat-panel");
    if (!room || !panel) return;
    const messages = state.communityRoomMessages || [];
    const mediaHtml = media => (media||[]).map(item => item.type==="video"
      ? `<video class="room-message-media" controls playsinline preload="metadata" src="${esc(safeHttps(item.url))}"></video>`
      : `<img class="room-message-media" loading="lazy" src="${esc(safeHttps(item.url))}" alt="Өрөөний зураг">`).join("");
    const canManageEmojis = room.createdBy===state.session?.user?.id;
    panel.innerHTML = `<div class="room-chat-header"><div><strong>${esc(room.title)}</strong><div class="small muted">${esc(room.gameName)} · ${esc(room.visibility === "private" ? "Хувийн өрөө" : "Нээлттэй өрөө")}</div></div><div class="room-header-tools">${canManageEmojis?'<button type="button" class="btn secondary sm" id="room-emoji-manage">Өрөөний эможи</button>':""}<button type="button" class="btn secondary sm" id="room-leave-btn">Гарах</button></div></div>
      <div id="room-emoji-manager" class="room-emoji-manager" hidden><strong>Энэ өрөөний эможи</strong><div class="room-custom-emoji-list">${(state.roomCustomEmojis||[]).map(em=>`<span><img src="${esc(safeHttps(em.image_url))}" alt=""><small>${esc(em.name)}</small>${canManageEmojis?`<button type="button" data-room-emoji-delete="${esc(em.id)}" aria-label="Устгах">×</button>`:""}</span>`).join("")||'<small class="muted">Одоогоор эможи нэмээгүй.</small>'}</div>${canManageEmojis?'<form id="room-emoji-form"><input name="name" maxlength="32" required placeholder="Эможигийн нэр"><input name="file" type="file" accept="image/png,image/gif,image/webp" required><button class="btn secondary sm" type="submit">Эможи нэмэх</button><small class="muted">PNG/GIF/WEBP · 512KB хүртэл</small></form>':""}</div>
      <div class="room-chat-messages" id="room-chat-messages">${messages.length ? messages.map(m => `<div class="room-message"><strong>${esc(m.author?.display_name || m.author?.username || "Тоглогч")}</strong><p>${esc(m.body||"")}</p>${mediaHtml(m.media)}<time>${new Date(m.created_at).toLocaleString("mn-MN")}</time></div>`).join("") : '<div class="muted small">Эхний мессежийг бичээрэй.</div>'}</div>
      <div class="room-voice-status"><span class="voice-status-dot"></span><span id="room-voice-status-text">Дуут чат холбогдоогүй</span><button type="button" class="btn secondary sm" id="room-voice-join">Дуут чатад нэгдэх</button><button type="button" class="btn secondary sm" id="room-voice-mute" hidden>Микрофон унтраах</button><button type="button" class="btn secondary sm" id="room-voice-leave" hidden>Дуудлагаас гарах</button><div id="room-voice-members" class="room-voice-members" aria-live="polite"></div></div>
      <form id="room-message-form" class="room-message-form"><input id="room-message-input" maxlength="1500" placeholder="Багтаа мессеж бичих…"><label class="room-media-pick">Зураг / Видео<input id="room-message-media" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" multiple></label><button class="btn sm" type="submit">Илгээх</button></form><small class="muted room-upload-note">Зураг 8MB · Видео 40MB · Нэг мессежид 6 файл хүртэл</small>`;
    const msgBox = $("room-chat-messages");
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;
    $("room-leave-btn").onclick = async () => {
      try { await stopRoomVoiceChat(); await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/leave",{method:"POST",body:"{}"}); if(state.roomRealtimeChannel&&state.supabase){await state.supabase.removeChannel(state.roomRealtimeChannel).catch(()=>{});state.roomRealtimeChannel=null;} state.activeCommunityRoomId=null; state.activeCommunityRoom=null; state.communityFeedMode="global"; updateCommunityFeedTabs(); renderCommunity(); panel.classList.remove("is-active"); panel.innerHTML='<div class="room-chat-empty"><strong>Өрөөнөөс гарлаа</strong></div>'; await loadCommunityRooms(); }
      catch(err) { showGlobalNotice(err.message,"error"); }
    };
    $("room-voice-join").onclick = async () => {
      const btn=$("room-voice-join"); btn.disabled=true;
      try { await startRoomVoiceChat(room.id); btn.hidden=true; $("room-voice-leave").hidden=false; $("room-voice-mute").hidden=false; }
      catch(err) { showGlobalNotice(err.message,"error"); btn.disabled=false; }
    };
    $("room-voice-mute").onclick = () => {
      const tracks=state.roomVoiceStream?.getAudioTracks()||[];
      if(!tracks.length)return;
      state.roomVoiceMuted=!state.roomVoiceMuted;
      tracks.forEach(track=>track.enabled=!state.roomVoiceMuted);
      $("room-voice-mute").textContent=state.roomVoiceMuted?"Микрофон асаах":"Микрофон унтраах";
    };
    $("room-voice-leave").onclick = async () => { await stopRoomVoiceChat(); $("room-voice-mute").hidden=true; $("room-voice-mute").textContent="Микрофон унтраах"; $("room-voice-members").innerHTML=""; $("room-voice-join").hidden=false; $("room-voice-join").disabled=false; $("room-voice-leave").hidden=true; $("room-voice-status-text").textContent="Дуут чат холбогдоогүй"; };
    const emojiManage=$("room-emoji-manage"), emojiManager=$("room-emoji-manager");
    if(emojiManage) emojiManage.onclick=()=>{emojiManager.hidden=!emojiManager.hidden;};
    const emojiForm=$("room-emoji-form");
    if(emojiForm) emojiForm.onsubmit=async e=>{
      e.preventDefault(); const file=emojiForm.elements.file.files[0], name=emojiForm.elements.name.value.trim();
      if(!file||file.size>512*1024){showGlobalNotice("Эможи 512KB-аас бага PNG/GIF/WEBP файл байна.","error");return;}
      try{
        const ext=file.name.split(".").pop().toLowerCase(), storagePath=room.id+"/"+crypto.randomUUID()+"."+ext;
        const {error}=await state.supabase.storage.from("room-emojis").upload(storagePath,file,{contentType:file.type,upsert:false});
        if(error)throw error;
        const {data}=state.supabase.storage.from("room-emojis").getPublicUrl(storagePath);
        await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis",{method:"POST",body:JSON.stringify({name,imageUrl:data.publicUrl,storagePath})});
        const fresh=await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis"); state.roomCustomEmojis=fresh.emojis||[]; renderCommunityRoomChat();
      }catch(err){showGlobalNotice(err.message,"error");}
    };
    panel.querySelectorAll("[data-room-emoji-delete]").forEach(btn=>btn.onclick=async()=>{
      try{await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis/"+encodeURIComponent(btn.dataset.roomEmojiDelete),{method:"DELETE"});const fresh=await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/emojis");state.roomCustomEmojis=fresh.emojis||[];renderCommunityRoomChat();}
      catch(err){showGlobalNotice(err.message,"error");}
    });
    $("room-message-form").onsubmit = async e => {
      e.preventDefault();
      const input=$("room-message-input"), body=input.value.trim(), files=[...($("room-message-media")?.files||[])];
      if(!body&&!files.length)return;
      if(files.length>6){showGlobalNotice("Нэг мессежид 6 хүртэл файл оруулна.","error");return;}
      const submit=e.submitter; if(submit)submit.disabled=true;
      try {
        const media=await Promise.all(files.map(async file=>{
          const isVideo=file.type.startsWith("video/"), allowed=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","video/quicktime"].includes(file.type);
          if(!allowed||file.size>(isVideo?40:8)*1024*1024)throw new Error("Файлын төрөл эсвэл хэмжээ зөвшөөрөгдөхгүй байна.");
          const ext=file.name.split(".").pop().toLowerCase(), storagePath=room.id+"/"+state.session.user.id+"/"+crypto.randomUUID()+"."+ext;
          const {error}=await state.supabase.storage.from("room-media").upload(storagePath,file,{contentType:file.type,upsert:false}); if(error)throw error;
          const {data}=state.supabase.storage.from("room-media").getPublicUrl(storagePath);
          return {url:data.publicUrl,type:isVideo?"video":"image"};
        }));
        await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/messages",{method:"POST",body:JSON.stringify({body,media})});
        const data=await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/messages"); state.communityRoomMessages=data.messages||[]; renderCommunityRoomChat();
      } catch(err) { showGlobalNotice(err.message,"error"); }
      finally { const current=$("room-message-input"); if(current)current.focus(); if(submit)submit.disabled=false; }
    };
  }

  async function createCommunityRoom(event) {
    event.preventDefault();
    if (!state.session) { openAuthModal("signin"); return; }
    const game=state.catalog.find(g=>g.id===$("room-game").value);
    if(!game){showGlobalNotice("Тоглоом сонгоно уу.","error");return;}
    const submit=$("room-create-submit"), message=$("room-create-message");
    submit.disabled=true; message.textContent="Өрөө үүсгэж байна…";
    try {
      const data=await api("/api/community/rooms",{method:"POST",body:JSON.stringify({
        title:$("room-title").value,description:$("room-description").value,gameId:game.id,gameName:game.name,
        visibility:$("room-visibility").value,maxMembers:Number($("room-capacity").value),voiceEnabled:true
      })});
      $("room-title").value=""; $("room-description").value="";
      if(data.inviteCode) {
        message.textContent="Хувийн өрөө үүслээ. Урилгын код (дахин харагдахгүй): "+data.inviteCode;
        try { await navigator.clipboard.writeText(data.inviteCode); message.textContent += " · Код хуулсан."; } catch {}
      } else message.textContent="Өрөө амжилттай үүслээ.";
      await loadCommunityRooms();
      if(data.room) await openCommunityRoom(data.room.id);
    } catch(err) { message.textContent=err.message; }
    finally { submit.disabled=false; }
  }


  async function loadCommunity() {
    const el = $("community-post-list");
    const playersEl = $("community-player-list");
    if (el) el.innerHTML = '<div class="muted small">Нийтлэлүүд ачаалж байна…</div>';
    if (playersEl) playersEl.innerHTML = '<div class="muted small">Нийтийн профайлууд ачаалж байна…</div>';
    const results = await Promise.allSettled([
      api("/api/community/posts"),
      api("/api/community/players")
    ]);
    if (results[0].status === "fulfilled") {
      state.communityPosts = results[0].value.posts || [];
      renderCommunity();
    } else if (el) {
      el.innerHTML = `<div class="empty-box">${esc(results[0].reason.message)} <button class="btn secondary sm" id="community-retry-btn" type="button">Дахин оролдох</button></div>`;
      const retry = $("community-retry-btn");
      if (retry) retry.onclick = () => loadCommunity().catch(() => {});
    }
    if (results[1].status === "fulfilled") {
      state.communityPlayers = results[1].value.players || [];
      renderCommunityPlayers();
    } else if (playersEl) {
      playersEl.innerHTML = `<div class="empty-box">${esc(results[1].reason.message)} <button class="btn secondary sm" id="community-players-retry-btn" type="button">Дахин оролдох</button></div>`;
      const retry = $("community-players-retry-btn");
      if (retry) retry.onclick = () => loadCommunity().catch(() => {});
    }
    if (state.session) await loadCommunityRooms().catch(err => console.warn("Community rooms failed to load:",err));
    else if ($("community-room-list")) $("community-room-list").innerHTML = '<div class="empty-box">Өрөө үзэхийн тулд нэвтэрнэ үү.</div>';
    if (results[0].status === "rejected") throw results[0].reason;
  }

  async function loadCommunityRoomMembers(roomId) {
    const panel=$("community-room-members-panel");
    const list=$("community-room-members-list");
    const title=$("community-room-members-title");
    if(!panel||!list)return;
    if(state.communityFeedMode!=="room" || state.activeCommunityRoomId!==roomId){
      panel.hidden=true;list.innerHTML="";return;
    }
    panel.hidden=false;
    if(title)title.textContent="Өрөөний гишүүд";
    list.innerHTML='<div class="muted small">Гишүүдийг ачаалж байна…</div>';
    try{
      const data=await api("/api/community/rooms/"+encodeURIComponent(roomId)+"/members");
      if(state.activeCommunityRoomId!==roomId || state.communityFeedMode!=="room")return;
      const members=data.members||[];
      if(title)title.textContent="Гишүүд · "+members.length;
      const roleNames={owner:"Эзэмшигч",admin:"Админ",moderator:"Модератор",member:"Гишүүн"};
      list.innerHTML=members.map(m=>{
        const profile=m.profile||{};
        const name=profile.display_name||profile.username||"LOREVERSE тоглогч";
        const avatar=safeHttps(profile.avatar_url||"");
        const role=m.isOwner?"owner":m.role;
        const face=avatar?'<img class="room-member-avatar" src="'+esc(avatar)+'" alt="" loading="lazy">':'<span class="room-member-avatar room-member-fallback">'+esc(name.slice(0,1).toUpperCase())+'</span>';
        return '<button class="room-member-card" type="button" data-room-member="'+esc(m.user_id)+'" aria-label="'+esc(name)+' профайл харах">'+face+'<span class="room-member-copy"><strong>'+esc(name)+'</strong><small>'+esc(roleNames[role]||"Гишүүн")+'</small></span></button>';
      }).join("")||'<div class="empty-box">Одоогоор гишүүн алга.</div>';
      list.querySelectorAll("[data-room-member]").forEach(btn=>btn.onclick=()=>{
        const member=members.find(m=>m.user_id===btn.dataset.roomMember);
        if(!member)return;
        const profile=member.profile||{},role=member.isOwner?"owner":member.role;
        const name=profile.display_name||profile.username||"LOREVERSE тоглогч";
        const modal=document.createElement("div");modal.className="room-member-profile-backdrop";
        const avatar=safeHttps(profile.avatar_url||"");
        modal.innerHTML='<section class="room-member-profile-dialog" role="dialog" aria-modal="true" aria-label="Гишүүний профайл"><button type="button" class="room-member-profile-close" aria-label="Хаах">×</button>'+(avatar?'<img class="room-member-profile-avatar" src="'+esc(avatar)+'" alt="">':'<div class="room-member-profile-avatar room-member-fallback">'+esc(name.slice(0,1).toUpperCase())+'</div>')+'<strong>'+esc(name)+'</strong>'+(profile.username?'<span class="muted small">@'+esc(profile.username)+'</span>':'')+'<span class="room-member-profile-role">'+esc(roleNames[role]||"Гишүүн")+'</span></section>';
        document.body.append(modal);
        const close=()=>modal.remove();
        modal.querySelector(".room-member-profile-close").onclick=close;
        modal.addEventListener("click",e=>{if(e.target===modal)close();});
      });
    }catch(err){
      if(state.activeCommunityRoomId===roomId){list.innerHTML='<div class="empty-box">'+esc(err.message||"Гишүүд ачаалж чадсангүй.")+'</div>';}
    }
  }

  function renderCommunityPlayers() {
    const el = $("community-player-list");
    if (!el) return;
    const players = state.communityPlayers;
    if (!players.length) {
      el.innerHTML = '<div class="empty-box">Одоогоор онлайн тоглогч алга.</div>';
      return;
    }
    el.innerHTML = players.map(p => {
      const name = p.displayName || "LOREVERSE тоглогч";
      const avatar = safeHttps(p.avatarUrl || "");
      const face = avatar ? `<img class="community-player-avatar" src="${esc(avatar)}" alt="" loading="lazy">` : `<span class="community-player-avatar community-player-fallback">${esc(name.slice(0,1).toUpperCase())}</span>`;
      const status = ["online","away","dnd","playing"].includes(p.presenceStatus) ? p.presenceStatus : "online";
      const labels = {online:"Онлайн",active:"Идэвхтэй",away:"Түр эзгүй",busy:"Завгүй",dnd:"Бүү саад бол",playing:"Тоглож байна",offline:"Офлайн"};
      const game = status === "playing" && p.gameName ? " · " + p.gameName : "";
      return `<article class="community-player-card" title="${esc(name)} · ${labels[status]}${esc(game)}" aria-label="${esc(name)} · ${labels[status]}${esc(game)}">
        <div class="community-player-head">${face}<span class="community-online-dot community-status-${status}" title="${labels[status]}"></span></div>
      </article>`;
    }).join("");
  }

  async function loadCommunityRoomPosts(roomId) {
    const el=$("community-post-list");
    if(el) el.innerHTML='<div class="muted small">Өрөөний нийтлэлүүд ачаалж байна…</div>';
    try {
      const data=await api("/api/community/rooms/"+encodeURIComponent(roomId)+"/posts");
      state.communityFeedPosts=data.posts||[];
      renderCommunity();
    } catch(err) {
      if(el) el.innerHTML='<div class="empty-box">'+esc(err.message)+'</div>';
    }
  }

  function updateCommunityEmojiPicker() {
    const picker=document.querySelector(".community-emoji-picker");
    if(!picker)return;
    const room=state.activeCommunityRoom;
    const inRoom=state.communityFeedMode==="room" && Boolean(state.activeCommunityRoomId);
    const isOwner=Boolean(inRoom && room && state.session?.user?.id && room.createdBy===state.session.user.id);
    picker.style.display=isOwner?"flex":"none";
    picker.setAttribute("aria-hidden",String(!isOwner));
  }

  function updateCommunityFeedTabs() {
    const globalTab=$("community-global-tab"), roomTab=$("community-room-tab"), context=$("community-feed-context");
    const inRoom=state.communityFeedMode==="room" && Boolean(state.activeCommunityRoomId);
    updateCommunityEmojiPicker();
    const memberPanel=$("community-room-members-panel");
    if(memberPanel){
      if(inRoom && state.activeCommunityRoomId) loadCommunityRoomMembers(state.activeCommunityRoomId);
      else {memberPanel.hidden=true;const memberList=$("community-room-members-list");if(memberList)memberList.innerHTML="";}
    }
    if(globalTab){globalTab.classList.toggle("is-active",!inRoom);globalTab.classList.toggle("secondary",inRoom);globalTab.setAttribute("aria-selected",String(!inRoom));}
    if(roomTab){roomTab.disabled=!state.activeCommunityRoomId;roomTab.classList.toggle("is-active",inRoom);roomTab.classList.toggle("secondary",!inRoom);roomTab.setAttribute("aria-selected",String(inRoom));}
    if(context) context.textContent=inRoom ? "Өрөө: "+(state.activeCommunityRoom?.title||"Сонгосон өрөө")+" · Зөвхөн энэ өрөөний нийтлэл" : "Ерөнхий нийтлэлүүд";
    renderCommunityRoomAdminMenu();
  }

  function renderCommunityRoomAdminMenu() {
    const host=$("community-room-admin-menu");
    if(!host)return;
    const room=state.activeCommunityRoom;
    const isOwner=Boolean(room && state.session?.user?.id && room.createdBy===state.session.user.id);
    if(!isOwner){host.hidden=true;host.innerHTML="";return;}
    host.hidden=false;
    host.innerHTML=`<button class="btn secondary sm community-room-admin-trigger" type="button" aria-haspopup="true" aria-expanded="false">Админ цэс ▾</button>
      <div class="community-room-admin-dropdown" hidden>
        <button type="button" data-room-admin-action="edit">Өрөө засах</button>
        <button type="button" data-room-admin-action="roles">Эрх удирдах</button>
        <button type="button" data-room-admin-action="close" class="danger-text">Өрөө хаах</button>
      </div>`;
    const trigger=host.querySelector(".community-room-admin-trigger");
    const dropdown=host.querySelector(".community-room-admin-dropdown");
    trigger.onclick=()=>{
      const open=dropdown.hidden;
      dropdown.hidden=!open;
      trigger.setAttribute("aria-expanded",String(open));
    };
    host.querySelector('[data-room-admin-action="roles"]').onclick=()=>{
      dropdown.hidden=true;trigger.setAttribute("aria-expanded","false");
      openCommunityRoomRoles(room);
    };
    host.querySelector('[data-room-admin-action="edit"]').onclick=()=>{
      dropdown.hidden=true;trigger.setAttribute("aria-expanded","false");
      openCommunityRoomEdit(room);
    };
    host.querySelector('[data-room-admin-action="close"]').onclick=async()=>{
      dropdown.hidden=true;trigger.setAttribute("aria-expanded","false");
      if(!window.confirm("“"+room.title+"” өрөөг хаах уу? Хаасны дараа өрөө нээлттэй жагсаалтаас хасагдана."))return;
      try{
        await api("/api/community/rooms/"+encodeURIComponent(room.id)+"/close",{method:"POST",body:"{}"});
        state.communityRooms=(state.communityRooms||[]).filter(item=>item.id!==room.id);
        if(state.activeCommunityRoomId===room.id){
          state.activeCommunityRoomId=null;state.activeCommunityRoom=null;
          state.communityFeedMode="global";state.communityFeedPosts=[];
          updateCommunityFeedTabs();renderCommunity();
        }
        renderCommunityRooms();
        showGlobalNotice("Өрөө хаагдлаа.","success");
      }catch(err){showGlobalNotice(err.message||"Өрөө хааж чадсангүй.","error");}
    };
  }

  function renderCommunity() {
    const el = $("community-post-list");
    if (!el) return;
    const q = ($("comm-search")?.value || "").trim().toLocaleLowerCase();
    const game = $("comm-filter-game")?.value || "";
    const sourcePosts = state.communityFeedMode === "room" ? (state.communityFeedPosts || []) : state.communityPosts;
    const posts = sourcePosts.filter(p =>
      (!game || p.gameSlug === game) &&
      (!q || (p.body + " " + (p.gameSlug || "") + " " + (p.author?.display_name || p.author?.username || "")).toLocaleLowerCase().includes(q))
    );
    const categories = {discussion:"Хэлэлцүүлэг",question:"Асуулт",guide:"Гарын авлага",news:"Мэдээ",fanart:"Fan art",event:"Арга хэмжээ"};
    if (!posts.length) {
      el.innerHTML = '<div class="empty-box">Одоогоор нийтлэл алга. Эхний нийтлэлээ оруулна уу.</div>';
      return;
    }
    el.innerHTML = posts.map(p => {
      const author = p.author?.display_name || p.author?.username || "LOREVERSE тоглогч";
      const date = p.createdAt ? new Date(p.createdAt).toLocaleString("mn-MN") : "";
      const comments = (p.comments || []).map(c => `<div class="community-comment"><strong>${esc(c.author?.display_name || c.author?.username || "Тоглогч")}</strong><p>${esc(c.body)}</p></div>`).join("");
      return `<article class="community-post-card">
        <div class="community-post-meta"><strong>${esc(author)}</strong><span>${esc(categories[p.category] || "Хэлэлцүүлэг")}</span><span>${esc(p.gameSlug || "general")}</span><time>${esc(date)}</time></div>
        <p class="community-post-body">${esc(p.body)}</p>
        ${(p.media || []).length ? `<div class="community-post-media">${p.media.map(m => m.media_type === "video" ? `<video src="${esc(safeHttps(m.media_url))}" controls preload="metadata"></video>` : `<img src="${esc(safeHttps(m.media_url))}" alt="Нийтлэлийн зураг" loading="lazy">`).join("")}</div>` : ""}
        ${p.spoilerLevel && p.spoilerLevel !== "none" ? '<span class="badge">Spoiler</span>' : ""}
        <div class="community-comments">${comments || '<span class="muted small">Сэтгэгдэл хараахан алга.</span>'}</div>
      </article>`;
    }).join("");
  }

  function renderAccountSteamSummary() {
    const el = $("account-steam-summary");
    if (!el) return;
    const link = (state.links || []).find(item => item.provider === "steam" && item.verified);
    if (!link) {
      el.innerHTML = "";
      return;
    }
    const profile = state.steamProfile || {};
    const avatar = safeHttps(profile.avatarUrl || "");
    const name = profile.displayName || link.displayName || "Steam хэрэглэгч";
    const steamGames = (state.library || []).filter(game => game.sourceType === "steam").length;
    const profileUrl = "https://steamcommunity.com/profiles/" + encodeURIComponent(link.externalId);
    const meta = state.session?.user?.user_metadata?.loreverse_profile || {};
    const presenceStatus = ["auto","online","active","away","busy","dnd","playing","offline"].includes(meta.presenceStatus) ? meta.presenceStatus : "auto";
    const presenceLabels = { auto: "Автомат төлөв", online: "Онлайн", away: "Түр эзгүй", dnd: "Бүү саад бол", playing: "Тоглож байна", invisible: "Үл үзэгдэгч" };
    const playingGameName = presenceStatus === "playing" ? (state.catalog.find(game => game.id === meta.playingGameId)?.name || "Тоглоом сонгоогүй") : "";
    el.innerHTML = `
      <section class="account-steam-profile" style="margin-top:14px;padding:14px;border:1px solid var(--border);border-radius:14px;background:var(--surface,transparent)">
        <div style="display:flex;align-items:center;gap:12px">
          ${avatar ? `<img src="${esc(avatar)}" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover" referrerpolicy="no-referrer">` : '<div class="profile-steam-icon" aria-hidden="true">S</div>'}
          <div style="min-width:0;flex:1">
            <strong>Холбосон Steam аккаунт</strong>
            <div>${esc(name)}</div>
            <div class="small verified-text">Баталгаажсан</div>
          </div>
          <div style="text-align:right;flex:0 0 auto">
            <strong style="display:block;font-size:22px">${steamGames}</strong>
            <span class="small muted">Холбосон тоглоом</span>
          </div>
        </div>
        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border)"><strong style="display:block;margin-bottom:5px">Одоо тоглож байна</strong><span class="profile-presence-status presence-${esc(presenceStatus)}"><span aria-hidden="true">●</span> ${esc(presenceLabels[presenceStatus])}${playingGameName ? " · " + esc(playingGameName) : ""}</span><div class="small muted" style="margin-top:4px">LOREVERSE профайлын төлөв</div></div>
        <div class="small muted" style="margin-top:10px"><a href="${esc(profileUrl)}" target="_blank" rel="noopener noreferrer">Steam профайл нээх ↗</a></div>
      </section>`;
  }

  function renderSteamLinkUI() {
    const steamLink = (state.links || []).find(l => l.provider === "steam" && l.verified);
    const statusEl = $("steam-link-status"), linkBtn = $("steam-link-btn"), unlinkBtn = $("steam-unlink-btn"), syncBtn = $("steam-sync-btn");
    const profileStatus = $("profile-steam-link-status"), profileLinkBtn = $("profile-steam-link-btn"), profileUnlinkBtn = $("profile-steam-unlink-btn");
    const apiActive = Boolean(state.config?.steamStatsApiConfigured), linkActive = Boolean(state.config?.steamLinkConfigured);
    const linked = `<span class="verified-text">Баталгаажсан Steam ID:</span> <span class="mono">${esc(steamLink?.externalId || "")}</span>${steamLink?.displayName ? ` · ${esc(steamLink.displayName)}` : ""}`;
    if (statusEl) statusEl.innerHTML = steamLink ? linked : (state.session ? (linkActive ? "Steam аккаунт холбоогүй байна." : "Серверийн Steam холболтын тохиргоо идэвхгүй байна.") : "Steam холбохын тулд LOREVERSE-д нэвтэрнэ үү.");
    if (profileStatus) profileStatus.innerHTML = steamLink ? linked : "";
    if (profileStatus && !steamLink) profileStatus.textContent = state.session ? (linkActive ? "Одоогоор холбоогүй байна. Steam account холбож эзэмшлээ баталгаажуулна уу." : "Steam холболтын серверийн тохиргоо идэвхгүй байна. Админ тохиргоо шаардлагатай.") : "Steam холбохын тулд эхлээд LOREVERSE бүртгэлээрээ нэвтэрнэ үү.";
    [linkBtn, profileLinkBtn].filter(Boolean).forEach(btn => { btn.hidden = Boolean(steamLink); btn.disabled = Boolean(state.session && !steamLink && !linkActive); });
    [unlinkBtn, profileUnlinkBtn].filter(Boolean).forEach(btn => { btn.hidden = !steamLink; });
    if (syncBtn) syncBtn.disabled = !steamLink || !apiActive;
  }

  async function loadLinks() {
    if (!state.session) {
      state.links = [];
      state.steamProfile = null;
      renderSteamLinkUI();
      renderAccountProfile();
      renderAccountSteamSummary();
      return;
    }
    const data = await api("/api/links");
    state.links = data.links || [];
    const steamLink = state.links.find(link => link.provider === "steam" && link.verified);
    state.steamProfile = null;
    if (steamLink && /^\d{17}$/.test(String(steamLink.externalId || ""))) {
      try {
        const lookup = await api("/api/profiles/lookup", {
          method: "POST",
          body: JSON.stringify({ gameId: "cs2", playerIdentifier: steamLink.externalId })
        });
        state.steamProfile = lookup.profile || null;
        if (state.steamProfile) {
          state.steamProfile.steamLevel = lookup.details?.steam?.steamLevel ?? null;
        }
      } catch (err) {
        console.warn("Steam profile details unavailable:", err);
      }
    }
    renderSteamLinkUI();
    renderAccountProfile();
    renderAccountSteamSummary();
  }

  async function loadAllData() {
    if (state.loadAllPromise) {
      state.loadAllQueued = true;
      return state.loadAllPromise;
    }
    const run = async () => {
      const results = await Promise.allSettled([
        loadLibrary(),
        loadProfiles(),
        loadFriendRequests(),
        loadStats(),
        loadLinks(),
        loadMarketplace(),
        loadCommunity()
      ]);
      renderDashboard();
      if (state.selectedGameId) renderGameDetail();
      if (state.session) {
        const failed = results.filter(r => r.status === "rejected").map(r => r.reason);
        const unauthorized = failed.find(err => err?.status === 401);
        if (unauthorized) {
          state.session = null;
          state.lastHandledToken = null;
          renderAuthUI();
          showGlobalNotice(unauthorized.message || "Нэвтрэлтийн хугацаа дууссан байна. Дахин нэвтэрнэ үү.", "warn");
        } else if (failed.length && failed[0]?.message) {
          showGlobalNotice(failed[0].message, "warn");
        }
      }
    };
    state.loadAllPromise = run().finally(async () => {
      state.loadAllPromise = null;
      if (state.loadAllQueued) {
        state.loadAllQueued = false;
        await loadAllData();
      }
    });
    return state.loadAllPromise;
  }

  async function uploadToStorage(file, folder) {
    if (!state.supabase || !state.session?.user) {
      throw new Error("Зураг хуулахын тулд Supabase-д нэвтэрсэн байх шаардлагатай");
    }
    return window.LoreverseStorage.uploadAssetToStorage(state.supabase, state.session.user.id, folder, file);
  }

  function setAuthStatus(message, type = "") {
    const el = $("auth-status-msg");
    if (!message) {
      el.hidden = true;
      el.textContent = "";
      el.className = "auth-status-box";
      return;
    }
    el.textContent = message;
    el.className = "auth-status-box" + (type ? " " + type : "");
    el.hidden = false;
  }

  function openAuthModal(mode = "signin") {
    const allowedModes = new Set(["signin", "signup", "magic"]);
    state.authMode = allowedModes.has(mode) ? mode : "signin";

    document.querySelectorAll("[data-auth-mode]").forEach(button => {
      const selected = button.dataset.authMode === state.authMode;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-selected", String(selected));
    });

    const passwordWrap = $("auth-password-wrap");
    const passwordInput = $("auth-password");
    const submitButton = $("auth-submit-btn");
    const authForm = $("auth-form");

    if (passwordWrap) passwordWrap.hidden = state.authMode === "magic";
    if (passwordInput) {
      passwordInput.required = state.authMode !== "magic";
      passwordInput.setAttribute(
        "autocomplete",
        state.authMode === "signup" ? "new-password" : "current-password"
      );
    }

    if (submitButton) {
      submitButton.textContent =
        state.authMode === "signup"
          ? "Бүртгэл үүсгэх"
          : state.authMode === "magic"
            ? "Нэвтрэх холбоос илгээх"
            : "Нэвтрэх";
      submitButton.dataset.authMode = state.authMode;
    }
    if (authForm) authForm.dataset.authMode = state.authMode;

    const googleLink = $("auth-google-link");
    if (googleLink) googleLink.hidden = true;
    setAuthStatus("");
    $("auth-modal").hidden = false;
  }

  const ONBOARDING_GAMES = [
    ["cs2","CS2"],["dota2","Dota 2"],["pubg_mobile","PUBG Mobile"],["mobile_legends","Mobile Legends"],
    ["genshin_impact","Genshin Impact"],["valorant","Valorant"],["free_fire","Free Fire"],
    ["honkai_star_rail","Honkai: Star Rail"],["league_of_legends","League of Legends"],["roblox","Roblox"]
  ];

  function openOnboardingModal() {
    const modal = $("onboarding-modal");
    if (!modal || !state.session?.user) return;
    const user = state.session.user;
    const meta = user.user_metadata?.loreverse_profile || {};
    $("onboard-name").value = meta.displayName || user.user_metadata?.full_name || user.user_metadata?.name || (user.email || "Тоглогч").split("@")[0];
    $("onboard-country").value = meta.country || "Монгол";
    $("onboard-bio").value = meta.bio || "";
    $("onboard-avatar").value = meta.avatarUrl || "";
    $("onboard-visibility").value = meta.visibility === "public" ? "public" : "private";
    const selected = new Set(Array.isArray(meta.favoriteGames) ? meta.favoriteGames : []);
    $("onboard-games").innerHTML = ONBOARDING_GAMES.map(([id,name]) => `
      <label class="onboarding-game"><input type="checkbox" name="onboard-game" value="${id}" ${selected.has(id)?"checked":""}><span>${esc(name)}</span></label>
    `).join("");
    $("onboard-message").textContent = "";
    modal.hidden = false;
  }

  function closeOnboardingModal() {
    $("onboarding-modal").hidden = true;
  }

  async function saveOnboarding({ skipped = false } = {}) {
    if (!state.session?.user || !state.supabase) return;
    const button = $("onboard-submit");
    const msg = $("onboard-message");
    button.disabled = true;
    msg.textContent = "Тохиргоо хадгалж байна…";
    try {
      const current = state.session.user.user_metadata?.loreverse_profile || {};
      const profile = skipped ? current : {
        ...current,
        displayName: $("onboard-name").value.trim(),
        country: $("onboard-country").value.trim(),
        bio: $("onboard-bio").value.trim(),
        avatarUrl: safeHttps($("onboard-avatar").value.trim()),
        visibility: $("onboard-visibility").value,
        favoriteGames: [...document.querySelectorAll('input[name="onboard-game"]:checked')].map(el => el.value)
      };
      if (!skipped && profile.displayName.length < 2) throw new Error("Тоглогчийн нэр дор хаяж 2 тэмдэгт байна.");
      const { data, error } = await state.supabase.auth.updateUser({
        data: { loreverse_profile: profile, onboarding_completed: true }
      });
      if (error) throw error;
      if (data?.user) state.session.user = data.user;
      closeOnboardingModal();
      renderAccountProfile();
      showGlobalNotice(skipped ? "Анхны тохиргоог дараа үргэлжлүүлж болно." : "LOREVERSE профайлын тохиргоо хадгалагдлаа.", "ok");
      await loadAllData();
    } catch (err) {
      msg.textContent = err.message || "Хадгалахад алдаа гарлаа.";
      msg.className = "small error-text";
    } finally {
      button.disabled = false;
    }
  }

  function openSettingsModal() {
    const modal = $("settings-modal");
    const body = $("settings-body");
    if (!modal || !body) return;
    const user = state.session?.user || null;
    const steamLink = (state.links || []).find(l => l.provider === "steam" && l.verified);

    body.innerHTML = `
      <div class="row-divider">
        <div class="muted">Бүртгэлийн төлөв</div>
        <div style="font-weight:700;margin-top:4px">${
          user ? esc(user.email || user.id) : "Нэвтрээгүй (Зочин горим)"
        }</div>
        ${user?.id ? `<div class="mono muted" style="margin-top:4px">UUID: ${esc(user.id)}</div>` : ""}
      </div>
      <div class="row-divider">
        <div class="muted">Хөтчийн сесс хадгалалт</div>
        <div class="mono" style="margin-top:4px">${esc(state.storageMode)}</div>
      </div>
      <div class="row-divider">
        <div class="muted">Steam эзэмшлийн холболт</div>
        <div style="margin-top:4px">${
          steamLink
            ? `<span class="verified-text">Баталгаажсан</span> · <span class="mono">${esc(steamLink.externalId)}</span>`
            : "Холбоогүй байна (Сонголтоор)"
        }</div>
      </div>
      <div class="row-divider">
        <div class="muted">Хэрэглэгчийн өгөгдлийн сангийн тохиргоо</div>
        <p class="muted" style="margin:4px 0 0">
          Хэрэглэгчийн тусгай тохиргоо хадгалах тусдаа өгөгдлийн сангийн хүснэгт хараахан үүсгэгдээгүй тул зөвхөн бодит сесс ба холболтын мэдээллийг харуулж байна.
        </p>
      </div>
      <div class="actions-row" style="margin-top:16px">
        ${
          user
            ? `<button class="btn danger sm" type="button" id="settings-logout-btn">Системээс гарах</button>`
            : `<button class="btn sm" type="button" id="settings-login-btn">Нэвтрэх</button>`
        }
        <button class="btn secondary sm" type="button" id="settings-done-btn">Хаах</button>
      </div>
    `;
    modal.hidden = false;

    const lOut = $("settings-logout-btn");
    if (lOut) {
      lOut.onclick = async () => {
        modal.hidden = true;
        $("auth-logout-btn").click();
      };
    }
    const lIn = $("settings-login-btn");
    if (lIn) {
      lIn.onclick = () => {
        modal.hidden = true;
        openAuthModal("signin");
      };
    }
    const done = $("settings-done-btn");
    if (done) done.onclick = () => { modal.hidden = true; };
  }

  async function initConfigAndSupabase() {
    if (state.supabase) return state.supabase;
    if (state.config && !state.config.supabaseConfigured) return null;
    const cfg = await window.LoreverseAuth.withTimeout(
      api("/api/config", { cache: "no-store" }),
      12000,
      "Тохиргоо ачаалах хугацаа хэтэрлээ. Хуудсыг дахин ачаална уу."
    );
    state.config = cfg;
    if (!cfg.supabaseConfigured) {
      showGlobalNotice(
        cfg.configIssue ||
          `Supabase Auth (${cfg.projectRef}) тохиргоо дутуу байна (${
            (cfg.missingEnvVars || []).concat(cfg.invalidEnvVars || []).join(", ") || "SUPABASE_ANON_KEY"
          }).`,
        "warn"
      );
      return null;
    }
    if (!window.supabase?.createClient) {
      showGlobalNotice(
        "Supabase Auth клиент сан (/vendor/supabase.js) ачаалагдсангүй. Хуудсыг дахин ачаална уу.",
        "error"
      );
      return null;
    }
    const created = window.LoreverseAuth.createSupabaseAuthClient(window.supabase, cfg.supabaseUrl, cfg.supabaseAnonKey);
    state.supabase = created.client;
    state.storageMode = created.storageMode;
    state.getStorageDiagnostics = created.getStorageDiagnostics;
    return state.supabase;
  }

  async function ensureSupabaseReady() {
    if (state.supabase) return state.supabase;
    if (state.configReadyPromise) {
      await state.configReadyPromise;
    }
    if (!state.supabase) {
      await initConfigAndSupabase();
    }
    return state.supabase;
  }

  async function completeSignedInTransition(session, { fromExplicitLogin = false } = {}) {
    if (!session?.access_token) {
      throw new Error("Нэвтрэлтийн сесс баталгаажаагүй байна.");
    }
    state.session = session;
    state.lastHandledToken = session.access_token;

    try {
      const me = await window.LoreverseAuth.withTimeout(
        api("/api/me"),
        12000,
        "Сервер хэрэглэгчийн сессийг баталгаажуулахад хугацаа хэтэрлээ."
      );
      state.authDiagnostics.apiMe = "ok";
      state.authDiagnostics.apiMeStatus = 200;
      state.authDiagnostics.apiMeError = null;
      if (me?.user?.id && session.user && me.user.id !== session.user.id) {
        throw new Error("Хэрэглэгчийн сессийн мэдээлэл зөрлөө. Дахин нэвтэрнэ үү.");
      }
    } catch (err) {
      state.authDiagnostics.apiMe = "error";
      state.authDiagnostics.apiMeStatus = Number(err?.status) || null;
      state.authDiagnostics.apiMeError = err?.status === 401 ? "401" : err?.status === 403 ? "403" : err?.name === "AbortError" ? "timeout" : "network_or_server";
      if (err?.status === 401 || err?.status === 403) {
        state.session = null;
        state.lastHandledToken = null;
        renderAuthUI();
        throw err;
      }
      showGlobalNotice(err.message || "Сервертэй холбогдоход түр саатал гарлаа.", "warn");
    }

    $("auth-modal").hidden = true;
    renderAuthUI();
    await loadAllData();

    if (fromExplicitLogin) {
      const returnTo = new URLSearchParams(window.location.search).get("returnTo");
      if (returnTo && returnTo.startsWith("/community-app/") && !returnTo.startsWith("//")) {
        window.location.assign(returnTo);
        return;
      }
      const label = session.user?.email || session.user?.id || "";
      if (state.storageMode === "memory") {
        showGlobalNotice(
          `Нэвтэрлээ (${label}). Таны хөтчийн localStorage хязгаарлагдсан тул хуудсыг дахин ачаалахад дахин нэвтрэх шаардлагатай байж болно.`,
          "warn"
        );
      } else {
        showGlobalNotice(`Амжилттай нэвтэрлээ: ${label}`, "ok");
      }
    }
  }

  function bindEvents() {
    if (window.LoreverseUI) {
      state.drawerApi = window.LoreverseUI.initMobileDrawer({
        onNavigate: sec => switchSection(sec)
      });
    }

    const wordpressSyncButton = $("wordpress-sync-btn");
    if (wordpressSyncButton) wordpressSyncButton.onclick = syncWordPressDrafts;

    document.querySelectorAll("[data-section]").forEach(btn => {
      btn.onclick = () => switchSection(btn.dataset.section);
    });
    document.querySelectorAll("[data-goto]").forEach(btn => {
      btn.onclick = () => switchSection(btn.dataset.goto);
    });

    const genshinBtn = $("featured-genshin-btn");
    if (genshinBtn) {
      genshinBtn.onclick = () => openGameDetail("genshin_impact");
    }

    if ($("games-search")) $("games-search").oninput = renderGamesCatalog;
    if ($("games-filter-platform")) $("games-filter-platform").onchange = renderGamesCatalog;
    if ($("games-filter-api")) $("games-filter-api").onchange = renderGamesCatalog;
    if ($("games-reset-btn")) {
      $("games-reset-btn").onclick = () => {
        $("games-search").value = "";
        $("games-filter-platform").value = "";
        $("games-filter-api").value = "";
        renderGamesCatalog();
      };
    }

    if ($("settings-open-btn")) $("settings-open-btn").onclick = openSettingsModal;
    if ($("mobile-settings-btn")) {
      $("mobile-settings-btn").onclick = () => {
        if (state.drawerApi) state.drawerApi.setOpen(false);
        openSettingsModal();
      };
    }
    if ($("settings-close-btn")) $("settings-close-btn").onclick = () => { $("settings-modal").hidden = true; };
    if ($("settings-modal")) {
      $("settings-modal").onclick = e => {
        if (e.target === $("settings-modal")) $("settings-modal").hidden = true;
      };
    }

    $("auth-open-btn").onclick = () => openAuthModal("signin");
    $("hero-login-btn").onclick = () => openAuthModal("signin");
    $("auth-close-btn").onclick = () => {
      if (state.authBusy) return;
      $("auth-modal").hidden = true;
    };
    $("auth-modal").onclick = e => {
      if (e.target === $("auth-modal") && !state.authBusy) {
        $("auth-modal").hidden = true;
      }
    };
    document.querySelectorAll("[data-auth-mode]").forEach(btn => {
      btn.onclick = () => {
        if (!state.authBusy) openAuthModal(btn.dataset.authMode);
      };
    });

    $("auth-password-toggle").onclick = () => {
      const pwdInput = $("auth-password");
      const show = pwdInput.type === "password";
      pwdInput.type = show ? "text" : "password";
      $("auth-password-toggle").textContent = show ? "Нуух" : "Харах";
    };

    $("auth-logout-btn").onclick = async () => {
      if (state.supabase) await state.supabase.auth.signOut().catch(() => {});
      state.session = null;
      state.lastHandledToken = null;
      renderAuthUI();
      showGlobalNotice("Системээс гарлаа.", "ok");
      await loadAllData();
    };

    $("auth-google-btn").onclick = async () => {
      if (state.authBusy) return;
      state.authBusy = true;
      const gBtn = $("auth-google-btn");
      gBtn.disabled = true;
      $("auth-submit-btn").disabled = true;
      setAuthStatus("Google нэвтрэлт рүү шилжүүлж байна…");
      try {
        const sb = await ensureSupabaseReady();
        if (!sb) {
          throw new Error(state.config?.configIssue || "Supabase Auth идэвхжээгүй байна (/api/config шалгана уу).");
        }
        const redirectTo = location.origin + location.pathname + location.search;
        const inIframe = window.top !== window.self;
        const { data, error } = await window.LoreverseAuth.withTimeout(
          sb.auth.signInWithOAuth({
            provider: "google",
            options: {
              redirectTo,
              skipBrowserRedirect: inIframe
            }
          }),
          15000
        );
        if (error) throw error;
        if (data?.url) {
          if (inIframe) {
            const link = $("auth-google-link");
            link.href = data.url;
            link.hidden = false;
            try {
              window.top.location.href = data.url;
            } catch {
              setAuthStatus("Google нэвтрэлтийг үргэлжлүүлэхийн тулд дээрх “Шинэ цонхоор Google нэвтрэлт нээх” товчийг дарна уу.", "ok");
            }
          } else {
            location.assign(data.url);
          }
        }
      } catch (err) {
        setAuthStatus(window.LoreverseAuth.translateAuthError(err), "error");
      } finally {
        state.authBusy = false;
        gBtn.disabled = false;
        $("auth-submit-btn").disabled = false;
      }
    };

    $("auth-form").onsubmit = async e => {
      e.preventDefault();
      if (state.authBusy) return;

      const emailRaw = $("auth-email").value;
      const password = $("auth-password").value;
      const check = window.LoreverseAuth.validateAuthInputs({
        mode: state.authMode,
        email: emailRaw,
        password
      });
      if (!check.ok) {
        setAuthStatus(check.error, "error");
        return;
      }
      $("auth-email").value = check.email;

      state.authBusy = true;
      const btn = $("auth-submit-btn");
      btn.disabled = true;
      $("auth-google-btn").disabled = true;
      setAuthStatus("Шалгаж байна…");

      try {
        const sb = await ensureSupabaseReady();
        if (!sb) {
          throw new Error(
            state.config?.configIssue || "Supabase Auth идэвхжээгүй байна (/api/config шалгана уу)."
          );
        }

        if (state.authMode === "signin") {
          const { data, error } = await window.LoreverseAuth.withTimeout(
            sb.auth.signInWithPassword({ email: check.email, password: check.password }),
            15000
          );
          if (error) throw error;
          if (!data?.session?.access_token) {
            throw new Error("Нэвтрэлтийн сесс үүссэнгүй. Имэйлээ баталгаажуулсан эсэхээ шалгаад дахин оролдоно уу.");
          }
          await completeSignedInTransition(data.session, { fromExplicitLogin: true });
        } else if (state.authMode === "signup") {
          const { data, error } = await window.LoreverseAuth.withTimeout(
            sb.auth.signUp({
              email: check.email,
              password: check.password,
              options: { emailRedirectTo: location.origin + location.pathname + location.search }
            }),
            15000
          );
          if (error) throw error;
          if (data?.session?.access_token) {
            await completeSignedInTransition(data.session, { fromExplicitLogin: true });
            openOnboardingModal();
          } else {
            setAuthStatus("Баталгаажуулах имэйл илгээлээ. Имэйлээ баталгаажуулсны дараа анхны тохиргоогоо бөглөнө үү.", "ok");
          }
        } else {
          const { error } = await window.LoreverseAuth.withTimeout(
            sb.auth.signInWithOtp({
              email: check.email,
              options: { emailRedirectTo: location.origin + location.pathname + location.search }
            }),
            15000
          );
          if (error) throw error;
          setAuthStatus("Нэвтрэх холбоосыг имэйл рүү илгээлээ. Имэйлээ шалгана уу.", "ok");
        }
      } catch (err) {
        setAuthStatus(window.LoreverseAuth.translateAuthError(err), "error");
      } finally {
        state.authBusy = false;
        btn.disabled = false;
        $("auth-google-btn").disabled = false;
      }
    };

    // Game Library form
    $("toggle-library-form").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      $("library-form").reset();
      $("lib-id").value = "";
      $("library-form-title").textContent = "Шинэ тоглоом нэмэх";
      $("library-form-panel").hidden = !$("library-form-panel").hidden;
    };
    $("cancel-library-form").onclick = () => {
      $("library-form-panel").hidden = true;
    };
    $("lib-preset").onchange = () => {
      const g = state.catalog.find(x => x.id === $("lib-preset").value);
      if (!g) return;
      $("lib-game-id").value = g.id;
      $("lib-game-title").value = g.name;
      $("lib-genre").value = g.genre;
      $("lib-platform").value = g.platforms[0] || "PC";
    };
    $("library-form").onsubmit = async e => {
      e.preventDefault();
      const id = $("lib-id").value;
      const payload = {
        gameId: $("lib-game-id").value.trim(),
        gameTitle: $("lib-game-title").value.trim(),
        genre: $("lib-genre").value.trim(),
        platform: $("lib-platform").value,
        playerIdentifier: $("lib-player-id").value.trim(),
        status: $("lib-status").value,
        notes: $("lib-notes").value.trim()
      };
      $("library-form-msg").textContent = "Хадгалж байна…";
      try {
        if (id) {
          await api("/api/library/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify(payload) });
        } else {
          await api("/api/library", { method: "POST", body: JSON.stringify(payload) });
        }
        $("library-form-panel").hidden = true;
        $("library-form-msg").textContent = "";
        await loadLibrary();
        renderDashboard();
      } catch (err) {
        $("library-form-msg").textContent = err.message;
      }
    };
    $("lib-search-btn").onclick = () => loadLibrary().catch(err => showGlobalNotice(err.message, "error"));

    $("onboarding-form").onsubmit = async e => { e.preventDefault(); await saveOnboarding(); };
    $("onboard-skip").onclick = async () => { await saveOnboarding({ skipped: true }); };

    // Friend discovery and request actions on the main account profile.
    $("friends-search-btn").onclick = searchFriends;
    $("friends-search-input").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); searchFriends(); } });
    $("friends-refresh-btn").onclick = async () => {
      try { await loadFriendRequests(); $("friends-message").textContent = "Шинэчиллээ."; }
      catch (err) { $("friends-message").textContent = err.message; }
    };
    $("friends-search-results").addEventListener("click", async e => {
      const btn = e.target.closest("[data-friend-send]");
      if (!btn) return;
      btn.disabled = true;
      try {
        await api("/api/profiles/friends/requests", { method: "POST", body: JSON.stringify({ targetUserId: btn.dataset.friendSend }) });
        $("friends-message").textContent = "Найзын хүсэлт илгээгдлээ.";
        await Promise.all([loadFriendRequests(), searchFriends()]);
      } catch (err) { $("friends-message").textContent = err.message; btn.disabled = false; }
    });
    $("friends-outgoing-list").addEventListener("click", async e => {
      const btn = e.target.closest("[data-friend-cancel]");
      if (!btn) return;
      btn.disabled = true;
      try {
        await api("/api/profiles/friends/requests/" + encodeURIComponent(btn.dataset.friendCancel), { method: "DELETE" });
        $("friends-message").textContent = "Найзын хүсэлтийг буцаалаа.";
        await loadFriendRequests();
      } catch (err) { $("friends-message").textContent = err.message; btn.disabled = false; }
    });

    $("friends-incoming-list").addEventListener("click", async e => {
      const accept = e.target.closest("[data-friend-accept]");
      const reject = e.target.closest("[data-friend-reject]");
      const btn = accept || reject;
      if (!btn) return;
      btn.disabled = true;
      try {
        await api("/api/profiles/friends/requests/" + encodeURIComponent(btn.dataset.friendAccept || btn.dataset.friendReject), {
          method: "PATCH", body: JSON.stringify({ status: accept ? "accepted" : "rejected" })
        });
        $("friends-message").textContent = accept ? "Найзын хүсэлтийг зөвшөөрлөө." : "Хүсэлтээс татгалзлаа.";
        await loadFriendRequests();
      } catch (err) { $("friends-message").textContent = err.message; btn.disabled = false; }
    });

    const presenceSelect = $("presence-status-select");
    if (presenceSelect) presenceSelect.onchange = () => {
      $("presence-playing-game-wrap").hidden = presenceSelect.value !== "playing";
    };
    if ($("presence-settings-form")) $("presence-settings-form").onsubmit = async e => {
      e.preventDefault();
      if (!state.session || !state.supabase) return openAuthModal("signin");
      const msg = $("presence-settings-message");
      const save = e.currentTarget.querySelector('button[type="submit"]');
      save.disabled = true;
      msg.textContent = "Статус хадгалж байна…";
      try {
        const current = state.session.user?.user_metadata?.loreverse_profile || {};
        const presenceStatus = $("presence-status-select").value;
        const playingGameId = presenceStatus === "playing" ? $("presence-playing-game").value : "";
        const updated = { ...current, presenceStatus, playingGameId };
        const { data, error } = await state.supabase.auth.updateUser({ data: { loreverse_profile: updated } });
        if (error) throw error;
        if (data?.user) state.session.user = data.user;
        await api("/api/profiles/social-profile", {
          method: "PUT",
          body: JSON.stringify({
            displayName: updated.displayName || state.session.user?.user_metadata?.full_name || state.session.user?.email?.split("@")[0] || "Тоглогч",
            avatarUrl: updated.avatarUrl || "",
            bio: updated.bio || "",
            country: updated.country || "",
            isPublic: updated.visibility === "public",
            presenceStatus,
            playingGameId,
            playingGameName: state.catalog.find(g => g.id === playingGameId)?.name || ""
          })
        });
        renderPresenceSettings();
        renderAccountProfile();
        msg.textContent = "Статус амжилттай хадгалагдлаа.";
        msg.className = "small verified-text";
      } catch (err) {
        msg.textContent = err.message || "Статус хадгалахад алдаа гарлаа.";
        msg.className = "small error-text";
      } finally { save.disabled = false; }
    };

    // Single profile edit action; game UID is managed inside the edit form.
    $("profile-top-edit").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      $("account-profile-form").hidden = false;
      $("profile-top-edit").hidden = true;
      $("account-profile-msg").textContent = "";
      const gameSelect = $("account-profile-game");
      gameSelect.innerHTML = state.catalog.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("");
      const existingGameProfile = state.profiles[0] || null;
      if (existingGameProfile) {
        gameSelect.value = existingGameProfile.gameId;
        $("account-profile-game-uid").value = existingGameProfile.playerIdentifier || "";
      } else {
        $("account-profile-game-uid").value = "";
      }
      $("account-profile-uid-msg").textContent = "";
      $("account-profile-form").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    $("account-profile-cancel").onclick = () => {
      renderAccountProfile();
      $("account-profile-msg").textContent = "";
    };

    $("account-profile-uid-lookup").onclick = async () => {
      const gameId = $("account-profile-game").value;
      const playerIdentifier = $("account-profile-game-uid").value.trim();
      const msg = $("account-profile-uid-msg");
      if (!state.session) return openAuthModal("signin");
      if (!["cs2", "dota2", "genshin_impact"].includes(gameId)) {
        msg.textContent = "Энэ тоглоомын автомат хайлт холбогдоогүй. UID-г гараар хадгална.";
        msg.className = "small muted";
        return;
      }
      const validUid = gameId === "genshin_impact" ? /^\d{8,10}$/.test(playerIdentifier) : /^\d{17}$/.test(playerIdentifier);
      if (!validUid) {
        msg.textContent = gameId === "genshin_impact" ? "Genshin UID нь 8–10 оронтой байх ёстой." : "SteamID64 нь 17 оронтой байх ёстой.";
        msg.className = "small error-text";
        return;
      }
      const btn = $("account-profile-uid-lookup");
      btn.disabled = true;
      msg.textContent = gameId === "genshin_impact" ? "Genshin UID мэдээлэл хайж байна…" : "Steam профайл хайж байна…";
      msg.className = "small muted";
      try {
        const result = await api("/api/profiles/lookup", { method: "POST", body: JSON.stringify({ gameId, playerIdentifier }) });
        const found = result.profile || {};
        if (found.displayName) $("account-profile-name").value = found.displayName;
        if (found.avatarUrl) $("account-profile-avatar-url").value = found.avatarUrl;
        msg.textContent = result.notice || "Steam профайлын мэдээллийг бөгөллөө. Хадгалах товч дарж баталгаажуулна уу.";
        msg.className = "small verified-text";
      } catch (err) {
        msg.textContent = err.message || "UID хайхад алдаа гарлаа.";
        msg.className = "small error-text";
      } finally { btn.disabled = false; }
    };

    // Main LOREVERSE account profile
    $("account-profile-form").onsubmit = async e => {
      e.preventDefault();
      if (!state.session || !state.supabase) return openAuthModal("signin");
      const msg = $("account-profile-msg");
      msg.textContent = "Профайл хадгалж байна…";
      try {
        let avatarUrl = $("account-profile-avatar-url").value.trim();
        const file = $("account-profile-avatar-file").files?.[0];
        if (file) avatarUrl = await uploadToStorage(file, "avatars");
        const profile = {
          displayName: $("account-profile-name").value.trim(),
          country: $("account-profile-country").value.trim(),
          bio: $("account-profile-bio").value.trim(),
          avatarUrl,
          visibility: $("account-profile-visibility").value,
          presenceStatus: state.session.user?.user_metadata?.loreverse_profile?.presenceStatus || "auto",
          playingGameId: state.session.user?.user_metadata?.loreverse_profile?.playingGameId || ""
        };
        const { data, error } = await state.supabase.auth.updateUser({
          data: { loreverse_profile: profile }
        });
        if (error) throw error;
        if (data?.user) state.session.user = data.user;
        await api("/api/profiles/social-profile", {
          method: "PUT",
          body: JSON.stringify({
            displayName: profile.displayName, avatarUrl: profile.avatarUrl,
            bio: profile.bio, country: profile.country, isPublic: profile.visibility === "public",
            presenceStatus: profile.presenceStatus, playingGameId: profile.playingGameId,
            playingGameName: state.catalog.find(g => g.id === profile.playingGameId)?.name || ""
          })
        });
        const gameUid = $("account-profile-game-uid").value.trim();
        if (gameUid) {
          const gameId = $("account-profile-game").value;
          const game = state.catalog.find(g => g.id === gameId);
          const existing = state.profiles.find(p => p.gameId === gameId);
          const gamePayload = {
            displayName: profile.displayName,
            gameId,
            gameName: game?.name || gameId,
            playerIdentifier: gameUid,
            levelRank: existing?.levelRank || "",
            avatarUrl: existing?.avatarUrl || "",
            isPublic: existing?.isPublic ?? false,
            bio: existing?.bio || ""
          };
          if (existing) {
            await api("/api/profiles/" + encodeURIComponent(existing.id), { method: "PATCH", body: JSON.stringify(gamePayload) });
          } else {
            await api("/api/profiles", { method: "POST", body: JSON.stringify(gamePayload) });
          }
          await loadProfiles();
        }
        $("account-profile-avatar-file").value = "";
        renderAccountProfile();
        msg.textContent = "Үндсэн профайл амжилттай хадгалагдлаа.";
        msg.className = "small verified-text";
      } catch (err) {
        msg.textContent = err.message || "Профайл хадгалахад алдаа гарлаа.";
        msg.className = "small error-text";
      }
    };

    // Game Profiles form
    $("toggle-profile-form").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      $("profile-form").reset();
      $("prof-id").value = "";
      $("prof-avatar-clear").hidden = true;
      $("profile-form-msg").textContent = "";
      $("profile-form-title").textContent = "Шинэ тоглоомын профайл";
      $("profile-form-panel").hidden = !$("profile-form-panel").hidden;
    };
    $("cancel-profile-form").onclick = () => {
      $("profile-form-panel").hidden = true;
    };
    $("prof-avatar-file").onchange = () => {
      $("prof-avatar-clear").hidden = !$("prof-avatar-file").files?.length;
    };
    $("prof-avatar-clear").onclick = () => {
      $("prof-avatar-file").value = "";
      $("prof-avatar-clear").hidden = true;
      $("profile-form-msg").textContent = "";
    };
    $("profile-lookup-btn").onclick = async () => {
      const gameId = $("prof-game-select").value;
      const playerIdentifier = $("prof-player-id").value.trim();
      const msg = $("profile-lookup-msg");
      if (!state.session) return openAuthModal("signin");
      if (!["cs2", "dota2", "genshin_impact"].includes(gameId)) {
        msg.textContent = "Энэ тоглоомын автомат UID хайлт одоогоор холбогдоогүй. UID-г гараар хадгалж болно.";
        msg.className = "small muted";
        return;
      }
      const validUid = gameId === "genshin_impact" ? /^\d{8,10}$/.test(playerIdentifier) : /^\d{17}$/.test(playerIdentifier);
      if (!validUid) {
        msg.textContent = gameId === "genshin_impact" ? "Genshin UID нь 8–10 оронтой байх ёстой." : "SteamID64 17 оронтой байх ёстой. Steam профайлын URL-аас ID64-г ашиглана уу.";
        msg.className = "small error-text";
        return;
      }
      const btn = $("profile-lookup-btn");
      btn.disabled = true;
      msg.textContent = "Steam профайл хайж байна…";
      msg.className = "small muted";
      try {
        const result = await api("/api/profiles/lookup", { method: "POST", body: JSON.stringify({ gameId, playerIdentifier }) });
        const p = result.profile;
        $("prof-display-name").value = p.displayName || "";
        $("prof-game-name").value = p.gameName || "";
        $("prof-avatar-url").value = p.avatarUrl || "";
        $("prof-level-rank").value = p.levelRank || "";
        $("prof-bio").value = p.bio || "";
        msg.textContent = result.notice || "Профайлын мэдээлэл олдлоо. Хадгалахын өмнө шалгана уу.";
        msg.className = "small muted";
      } catch (err) {
        msg.textContent = err.message || "Профайл хайхад алдаа гарлаа.";
        msg.className = "small error-text";
      } finally {
        btn.disabled = false;
      }
    };
    $("prof-game-select").onchange = () => {
      const g = state.catalog.find(x => x.id === $("prof-game-select").value);
      if (g) $("prof-game-name").value = g.name;
    };
    $("profile-form").onsubmit = async e => {
      e.preventDefault();
      $("profile-form-msg").textContent = "Хадгалж байна…";
      try {
        let avatarUrl = $("prof-avatar-url").value.trim();
        const file = $("prof-avatar-file").files?.[0];
        if (file) {
          avatarUrl = await uploadToStorage(file, "avatars");
        }
        const id = $("prof-id").value;
        const payload = {
          displayName: $("prof-display-name").value.trim(),
          gameId: $("prof-game-select").value === "custom" ? "custom" : $("prof-game-select").value,
          gameName: $("prof-game-name").value.trim(),
          playerIdentifier: $("prof-player-id").value.trim(),
          levelRank: $("prof-level-rank").value.trim(),
          avatarUrl,
          isPublic: $("prof-is-public").value === "true",
          bio: $("prof-bio").value.trim()
        };
        if (id) {
          await api("/api/profiles/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify(payload) });
        } else {
          await api("/api/profiles", { method: "POST", body: JSON.stringify(payload) });
        }
        $("profile-form-panel").hidden = true;
        $("profile-form-msg").textContent = "";
        await Promise.all([loadProfiles(), loadCommunity()]);
        renderDashboard();
      } catch (err) {
        $("profile-form-msg").textContent = err.message;
      }
    };

    // Game Stats
    $("stat-game-select").onchange = () => {
      const g = state.catalog.find(x => x.id === $("stat-game-select").value);
      if (g) $("stat-game-title").value = g.name;
    };
    $("stats-filter-game").onchange = renderStats;
    $("manual-stats-form").onsubmit = async e => {
      e.preventDefault();
      if (!state.session) return openAuthModal("signin");
      const key = $("stat-metric-key").value.trim();
      const val = $("stat-metric-val").value.trim();
      const customMetrics = key && val ? { [key]: val } : {};
      const payload = {
        gameId: $("stat-game-select").value,
        gameTitle: $("stat-game-title").value.trim(),
        hoursPlayed: $("stat-hours").value ? Number($("stat-hours").value) : null,
        matchesPlayed: $("stat-matches").value ? Number($("stat-matches").value) : null,
        wins: $("stat-wins").value ? Number($("stat-wins").value) : null,
        rankLabel: $("stat-rank").value.trim(),
        customMetrics
      };
      $("manual-stats-msg").textContent = "Хадгалж байна…";
      try {
        await api("/api/stats/manual", { method: "POST", body: JSON.stringify(payload) });
        $("manual-stats-form").reset();
        $("manual-stats-msg").textContent = "Гараар оруулсан статистик хадгалагдлаа.";
        await loadStats();
        renderDashboard();
      } catch (err) {
        $("manual-stats-msg").textContent = err.message;
      }
    };

    const startSteamLink = async () => {
      if (!state.session) return openAuthModal("signin");
      const message = $("profile-steam-message") || $("steam-sync-msg");
      if (message) message.textContent = "Steam баталгаажуулалт руу шилжиж байна…";
      try {
        const data = await api("/api/links/steam/start", { method: "POST" });
        location.href = data.redirectUrl;
      } catch (err) {
        if (message) message.textContent = err.message;
        if ($("steam-sync-msg")) $("steam-sync-msg").textContent = err.message;
      }
    };
    $("steam-link-btn").onclick = startSteamLink;
    if ($("profile-steam-link-btn")) $("profile-steam-link-btn").onclick = startSteamLink;

    const disconnectSteam = async () => {
      if (!state.session) return openAuthModal("signin");
      try {
        await api("/api/links/steam", { method: "DELETE" });
        if ($("steam-sync-msg")) $("steam-sync-msg").textContent = "Steam холболт салгагдлаа.";
        if ($("profile-steam-message")) $("profile-steam-message").textContent = "Steam холболт салгагдлаа.";
        await loadLinks();
      } catch (err) {
        if ($("steam-sync-msg")) $("steam-sync-msg").textContent = err.message;
        if ($("profile-steam-message")) $("profile-steam-message").textContent = err.message;
      }
    };
    $("steam-unlink-btn").onclick = disconnectSteam;
    if ($("profile-steam-unlink-btn")) $("profile-steam-unlink-btn").onclick = disconnectSteam;

    const steamImportButton = $("steam-library-import-btn");
    if (steamImportButton) steamImportButton.onclick = async () => {
      if (!state.session) return openAuthModal("signin");
      steamImportButton.disabled = true;
      $("steam-library-import-msg").textContent = "Steam тоглоомын санг татаж байна…";
      try {
        const result = await api("/api/library/import/steam", { method: "POST", body: JSON.stringify({}) });
        $("steam-library-import-msg").textContent = `Импорт амжилттай: ${result.imported} тоглоом шинэчлэгдлээ. Нийт Steam тоглоом: ${result.total}.`;
        await loadLibrary();
      } catch (err) {
        $("steam-library-import-msg").textContent = err.message;
      } finally {
        steamImportButton.disabled = false;
      }
    };

    const steamProfileButton = $("steam-profile-fetch-btn");
    if (steamProfileButton) steamProfileButton.onclick = async () => {
      if (!state.session) return openAuthModal("signin");
      const output = $("steam-profile-result");
      steamProfileButton.disabled = true;
      output.textContent = "Steam профайлын мэдээлэл татаж байна…";
      try {
        const data = await api("/api/stats/steam/profile");
        const p = data.profile || {};
        const b = data.bans || {};
        const badges = data.badges || {};
        output.textContent = [
          p.personaName || data.steamId,
          "Steam Level: " + (data.steamLevel ?? "боломжгүй"),
          "Badge: " + (badges.count ?? 0) + " | XP: " + (badges.totalXp ?? 0),
          "VAC ban: " + (b.vacBanned ? "Тийм" : b.vacBanned === false ? "Үгүй" : "мэдээлэлгүй"),
          "Game ban: " + (b.gameBans ?? "мэдээлэлгүй"),
          "Community ban: " + (b.communityBanned ? "Тийм" : b.communityBanned === false ? "Үгүй" : "мэдээлэлгүй"),
          p.profileUrl || ""
        ].filter(Boolean).join("\\n");
      } catch (err) {
        output.textContent = err.message || "Steam профайл татахад алдаа гарлаа.";
      } finally { steamProfileButton.disabled = false; }
    };

    const steamGameStatsButton = $("steam-game-stats-btn");
    if (steamGameStatsButton) steamGameStatsButton.onclick = async () => {
      if (!state.session) return openAuthModal("signin");
      const output = $("steam-game-stats-result");
      const appId = $("steam-game-appid").value.trim();
      if (!appId || !/^\d+$/.test(appId) || Number(appId) <= 0) {
        output.textContent = "Зөв Steam AppID оруулна уу.";
        return;
      }
      steamGameStatsButton.disabled = true;
      output.textContent = "Тоглоомын achievement болон stats татаж байна…";
      try {
        const data = await api("/api/stats/steam/game?appid=" + encodeURIComponent(appId));
        const achievements = data.achievements || [];
        const unlocked = achievements.filter(a => a.achieved).length;
        const stats = data.stats || [];
        const lines = [
          data.gameName || ("Steam AppID " + data.appId),
          "Achievement: " + unlocked + " / " + achievements.length + " нээгдсэн",
          ...achievements.slice(0, 12).map(a => (a.achieved ? "✓ " : "○ ") + a.apiName + (a.globalPercent ? " — global " + Number(a.globalPercent).toFixed(1) + "%" : "")),
          "Player stats: " + stats.length,
          ...stats.slice(0, 12).map(s => s.name + ": " + s.value),
          "Тэмдэглэл: тоглоомын хөгжүүлэгч stats/achievement мэдээллийг нийтлээгүй бол зарим хэсэг хоосон байна."
        ];
        output.textContent = lines.join("\\n");
      } catch (err) {
        output.textContent = err.message || "Тоглоомын stats татахад алдаа гарлаа.";
      } finally { steamGameStatsButton.disabled = false; }
    };

    $("steam-sync-form").onsubmit = async e => {
      e.preventDefault();
      if (!state.session) return openAuthModal("signin");
      $("steam-sync-msg").textContent = "Баталгаажуулсан Steam бүртгэлээс шалгаж байна…";
      try {
        await api("/api/stats/sync/steam", {
          method: "POST",
          body: JSON.stringify({
            gameId: $("steam-sync-game").value
          })
        });
        $("steam-sync-msg").textContent = "Албан ёсны Steam статистик амжилттай хадгалагдлаа.";
        await loadStats();
        renderDashboard();
      } catch (err) {
        $("steam-sync-msg").textContent = err.message;
      }
    };

    // Marketplace
    $("toggle-mkt-form").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      $("mkt-form").reset();
      $("mkt-id").value = "";
      $("mkt-image-clear").hidden = true;
      $("mkt-form-msg").textContent = "";
      $("mkt-form-title").textContent = "Шинэ зар оруулах";
      $("mkt-form-panel").hidden = !$("mkt-form-panel").hidden;
    };
    $("cancel-mkt-form").onclick = () => {
      $("mkt-form-panel").hidden = true;
    };
    $("mkt-image-file").onchange = () => {
      $("mkt-image-clear").hidden = !$("mkt-image-file").files?.length;
    };
    $("mkt-image-clear").onclick = () => {
      $("mkt-image-file").value = "";
      $("mkt-image-clear").hidden = true;
      $("mkt-form-msg").textContent = "";
    };
    $("mkt-form").onsubmit = async e => {
      e.preventDefault();
      $("mkt-form-msg").textContent = "Илгээж байна…";
      try {
        const urls = $("mkt-images").value
          .split(/\n+/)
          .map(x => x.trim())
          .filter(Boolean);
        const file = $("mkt-image-file").files?.[0];
        if (file) {
          urls.unshift(await uploadToStorage(file, "listings"));
        }
        const id = $("mkt-id").value;
        const payload = {
          gameId: $("mkt-game").value,
          priceMnt: Number($("mkt-price").value),
          title: $("mkt-title").value.trim(),
          accountLevel: $("mkt-level").value.trim(),
          serverRegion: $("mkt-region").value.trim(),
          contactNote: $("mkt-contact").value.trim(),
          description: $("mkt-desc").value.trim(),
          images: urls.slice(0, 5)
        };
        if (id) {
          await api("/api/marketplace/listings/" + encodeURIComponent(id), {
            method: "PATCH",
            body: JSON.stringify(payload)
          });
          $("mkt-form-msg").textContent = "Зар шинэчлэгдэж, дахин шалгалтад орлоо.";
        } else {
          const data = await api("/api/marketplace/listings", {
            method: "POST",
            body: JSON.stringify(payload)
          });
          $("mkt-form-msg").textContent = data.message || "Зар илгээгдлээ.";
        }
        $("mkt-form-panel").hidden = true;
        state.mktPage = 1;
        await loadMarketplace();
        renderDashboard();
      } catch (err) {
        $("mkt-form-msg").textContent = err.message;
      }
    };
    $("mkt-search-btn").onclick = () => {
      state.mktPage = 1;
      loadMarketplace().catch(err => showGlobalNotice(err.message, "error"));
    };
    $("comm-search-btn").onclick = renderCommunity;
    $("community-global-tab").onclick = () => { state.communityFeedMode="global"; updateCommunityFeedTabs(); renderCommunity(); };
    $("community-room-tab").onclick = () => { if(!state.activeCommunityRoomId)return; state.communityFeedMode="room"; updateCommunityFeedTabs(); loadCommunityRoomPosts(state.activeCommunityRoomId); };
    updateCommunityFeedTabs();
    $("community-refresh-btn").onclick = () => loadCommunity().catch(err => showGlobalNotice(err.message,"error"));
    $("rooms-refresh-btn").onclick = () => loadCommunityRooms().catch(err => showGlobalNotice(err.message,"error"));
    $("room-create-open-btn").onclick = () => {
      const popup = $("room-create-popup");
      if (!popup) return;
      popup.hidden = false;
      document.body.classList.add("room-create-popup-open");
      $("room-title")?.focus();
    };
    const closeRoomCreatePopup = () => {
      const popup = $("room-create-popup");
      if (!popup) return;
      popup.hidden = true;
      document.body.classList.remove("room-create-popup-open");
    };
    $("room-create-close-btn").onclick = closeRoomCreatePopup;
    $("room-create-backdrop").onclick = closeRoomCreatePopup;
    $("room-create-popup").addEventListener("keydown", event => {
      if (event.key === "Escape") closeRoomCreatePopup();
    });
    $("room-create-form").onsubmit = createCommunityRoom;
    const mediaInput = $("community-media-input");
    const mediaPreview = $("community-media-preview");
    let communityMediaFiles = [];
    const renderCommunityMediaPreview = () => {
      if (!mediaPreview) return;
      mediaPreview.innerHTML = communityMediaFiles.map((file, i) => {
        const url = URL.createObjectURL(file);
        return file.type.startsWith("video/")
          ? `<div class="community-media-preview-item"><video src="${url}" muted playsinline></video><button type="button" data-remove-community-media="${i}" aria-label="Файл хасах">×</button></div>`
          : `<div class="community-media-preview-item"><img src="${url}" alt=""><button type="button" data-remove-community-media="${i}" aria-label="Файл хасах">×</button></div>`;
      }).join("");
      mediaPreview.querySelectorAll("[data-remove-community-media]").forEach(btn => btn.onclick = () => {
        communityMediaFiles.splice(Number(btn.dataset.removeCommunityMedia), 1);
        renderCommunityMediaPreview();
      });
    };
    if (mediaInput) mediaInput.onchange = () => {
      const incoming = [...(mediaInput.files || [])];
      for (const file of incoming) {
        const isVideo = file.type.startsWith("video/");
        const allowed = isVideo ? ["video/mp4","video/webm","video/quicktime"].includes(file.type) : ["image/jpeg","image/png","image/webp","image/gif"].includes(file.type);
        const limit = isVideo ? 40 * 1024 * 1024 : 8 * 1024 * 1024;
        if (!allowed || file.size > limit) { showGlobalNotice("Файлын төрөл эсвэл хэмжээ зөвшөөрөгдөхгүй байна.", "error"); continue; }
        if (communityMediaFiles.length >= 6) { showGlobalNotice("Нэг нийтлэлд 6 хүртэл файл оруулна.", "error"); break; }
        communityMediaFiles.push(file);
      }
      mediaInput.value = "";
      renderCommunityMediaPreview();
    };
    document.querySelectorAll("[data-community-emoji]").forEach(btn => btn.onclick = () => {
      const room=state.activeCommunityRoom;
      const canInsertEmoji=state.communityFeedMode==="room" && Boolean(state.activeCommunityRoomId && room && state.session?.user?.id && room.createdBy===state.session.user.id);
      if(!canInsertEmoji)return;
      const body = $("community-post-body");
      if(!body)return;
      const start = body.selectionStart, end = body.selectionEnd, emoji = btn.dataset.communityEmoji;
      body.setRangeText(emoji, start, end, "end"); body.focus();
    });
    const botMessages = $("community-bot-messages");
    const botForm = $("community-bot-form");
    const botInput = $("community-bot-input");
    const botStatus = $("community-bot-status");
    const botHistory = [];
    const renderBotMessages = () => {
      if (!botMessages) return;
      botMessages.innerHTML = botHistory.map(item => `<div class="community-bot-message ${item.role === "assistant" ? "bot" : "user"}"><strong>${item.role === "assistant" ? "LOREVERSE BOT" : "Та"}</strong><p>${esc(item.content)}</p></div>`).join("");
      botMessages.scrollTop = botMessages.scrollHeight;
    };
    if (botForm) botForm.onsubmit = async e => {
      e.preventDefault();
      if (!state.session) { openAuthModal("signin"); return; }
      const message = botInput.value.trim();
      if (!message) return;
      botHistory.push({role:"user",content:message});
      renderBotMessages();
      botInput.value = "";
      botInput.disabled = true;
      $("community-bot-send").disabled = true;
      botStatus.textContent = "LOREVERSE BOT хариулж байна…";
      try {
        const result = await api("/api/ai/chat", {method:"POST",body:JSON.stringify({message})});
        botHistory.push({role:"assistant",content:result.answer});
        botStatus.textContent = "Хариулт бэлэн.";
      } catch(err) {
        botHistory.push({role:"assistant",content:err.message || "AI туслахтай холбогдоход алдаа гарлаа."});
        botStatus.textContent = "Хүсэлт амжилтгүй.";
      } finally {
        renderBotMessages();
        botInput.disabled = false;
        $("community-bot-send").disabled = false;
        botInput.focus();
      }
    };

  }

  function bindCommunityPostForm() {
    const communityPostForm = $("community-post-form");
    if (communityPostForm) communityPostForm.onsubmit = async e => {
      e.preventDefault();
      const submit = $("community-post-submit");
      const message = $("community-post-message");
      const body = $("community-post-body").value.trim();
      if (!state.session?.user?.id) {
        message.textContent = "Нийтлэл бичихийн тулд эхлээд нэвтэрнэ үү.";
        openAuthModal("signin");
        return;
      }
      if (!body) {
        message.textContent = "Нийтлэлийн агуулгаа бичнэ үү.";
        $("community-post-body").focus();
        return;
      }
      submit.disabled = true;
      message.textContent = "Нийтлэл илгээж байна…";
      try {
        const media = await Promise.all(communityMediaFiles.map(async file => {
          if (!state.supabase?.storage) throw new Error("Зураг, видео хадгалах үйлчилгээ холбогдоогүй байна. Файлаа хасаад дахин оролдоно уу.");
          const ext = file.name.split(".").pop()?.toLowerCase() || (file.type.startsWith("video/") ? "mp4" : "jpg");
          const storagePath = `${state.session.user.id}/${crypto.randomUUID()}.${ext}`;
          const { error } = await state.supabase.storage.from("community-media").upload(storagePath, file, { contentType:file.type, upsert:false });
          if (error) throw error;
          const { data } = state.supabase.storage.from("community-media").getPublicUrl(storagePath);
          return { url:data.publicUrl, type:file.type.startsWith("video/") ? "video" : "image" };
        }));
        const result = await api("/api/community/posts", { method:"POST", body:JSON.stringify({
          body,
          gameSlug:$("community-post-game").value,
          category:$("community-post-category").value,
          roomId:state.communityFeedMode === "room" ? state.activeCommunityRoomId : null,
          spoilerLevel:"none",
          media
        })});
        if (result.status === "review_required") {
          message.textContent = result.message || "Нийтлэл админы хяналтад шилжлээ.";
        } else {
          $("community-post-body").value = "";
          communityMediaFiles = [];
          renderCommunityMediaPreview();
          message.textContent = "Нийтлэл амжилттай нийтлэгдлээ.";
          if(state.communityFeedMode === "room" && state.activeCommunityRoomId) await loadCommunityRoomPosts(state.activeCommunityRoomId);
          else await loadCommunity();
        }
      } catch(err) {
        message.textContent = err.message || "Нийтлэл илгээж чадсангүй. Дахин оролдоно уу.";
      } finally {
        submit.disabled = false;
      }
    };
  }

  async function init() {
    // Bind critical navigation and authentication controls before optional DOM restructuring.
    bindCommunityPostForm();
    bindEvents();
    try {
      mountUnifiedProfileDashboard();
    } catch (err) {
      console.error("Unified profile dashboard initialization failed:", err);
    }
    const callbackInfo = window.LoreverseAuth.readAuthCallbackUrlParams(location.href);
    const rawHash = location.hash.replace(/^#/, "");
    const routeParams = new URLSearchParams(location.search);
    const isAuthCallback = routeParams.has("code") || routeParams.has("error") || routeParams.has("state");
    const [initialSection, hashQuery] = (isAuthCallback ? (rawHash || "profiles") : "profiles").split("?");
    switchSection(initialSection);
    if (hashQuery) {
      const params = new URLSearchParams(hashQuery);
      if (params.get("steam_linked") === "1") {
        showGlobalNotice("Steam эзэмшил амжилттай баталгаажлаа.", "ok");
      } else if (params.get("steam_link_error")) {
        showGlobalNotice("Steam эзэмшил баталгаажуулалт амжилтгүй боллоо: " + params.get("steam_link_error"), "error");
      }
    }
    if (callbackInfo.errorMessage) {
      showGlobalNotice(window.LoreverseAuth.translateAuthError(callbackInfo.errorMessage), "error");
    }

    try {
      state.configReadyPromise = initConfigAndSupabase();
      const catalogPromise = api("/api/stats/catalog").catch(() => ({ games: [] }));
      const [sb, catalogRes] = await Promise.all([state.configReadyPromise, catalogPromise]);

      state.catalog = catalogRes.games || [];
      populateGameSelects();
      renderGamesCatalog();
      renderDashboardCatalogPreview();
      renderDashboardGameCategories();

      if (state.config && !state.config.steamStatsApiConfigured) {
        $("steam-api-status-text").textContent =
          "Серверт Steam API түлхүүр тохируулаагүй байна. Зөвхөн гараар статистик оруулах горим идэвхтэй.";
        $("steam-sync-btn").disabled = true;
      }

      if (sb) {
        sb.auth.onAuthStateChange((event, session) => {
          if (event === "INITIAL_SESSION") {
            // getSession() below is the authoritative startup read. Do not
            // briefly render a signed-out UI while Supabase is restoring storage.
            return;
          }
          if (event === "SIGNED_OUT") {
            state.session = null;
            state.lastHandledToken = null;
            renderAuthUI();
            loadAllData();
            return;
          }
          if (session?.access_token) {
            const changed = session.access_token !== state.lastHandledToken;
            state.session = session;
            state.lastHandledToken = session.access_token;
            $("auth-modal").hidden = true;
            renderAuthUI();
            if (changed) {
              loadAllData();
            }
          }
        });

        const { data, error: sessionErr } = await sb.auth.getSession();
        state.authDiagnostics.getSession = sessionErr ? "error" : "ok";
        state.authDiagnostics.sessionPresent = Boolean(data?.session?.access_token);
        state.authDiagnostics.storage = state.getStorageDiagnostics ? state.getStorageDiagnostics() : null;
        state.authDiagnostics.checkedAt = new Date().toISOString();
        if (sessionErr) {
          showGlobalNotice(window.LoreverseAuth.translateAuthError(sessionErr), "warn");
        }
        state.session = data?.session || null;
        if (state.session?.access_token) {
          state.authDiagnostics.apiMe = "checking";
        } else {
          state.authDiagnostics.apiMe = "skipped_no_session";
        }
        // Render storage/session results immediately; the API probe must not block the profile UI.
        renderAuthDiagnostics();
        if (state.session?.access_token) {
          const diagnosticSession = state.session;
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);
          fetch("/api/me", {
            headers: { Authorization: "Bearer " + diagnosticSession.access_token },
            signal: controller.signal
          }).then(response => {
            state.authDiagnostics.apiMeStatus = response.status;
            state.authDiagnostics.apiMe = response.ok ? "ok" : "error";
            state.authDiagnostics.apiMeError = response.status === 401 ? "401" : response.status === 403 ? "403" : response.ok ? null : "http_error";
          }).catch(diagErr => {
            state.authDiagnostics.apiMe = "error";
            state.authDiagnostics.apiMeError = diagErr?.name === "AbortError" ? "timeout_8s" : "network_or_server";
          }).finally(() => {
            clearTimeout(timeoutId);
            renderAuthDiagnostics();
          });
        }
        if (state.session?.access_token) {
          state.lastHandledToken = state.session.access_token;
          if (callbackInfo.hasAuthCallback && !callbackInfo.errorMessage) {
            showGlobalNotice(`Амжилттай нэвтэрлээ: ${state.session.user?.email || ""}`, "ok");
          }
        }
        if (callbackInfo.hasAuthCallback) {
          window.LoreverseAuth.cleanAuthCallbackUrl(window);
        }
      }

      renderAuthUI();
      await loadAllData();
      const sendCommunityPresence = async () => {
        if (!state.session?.access_token) return;
        try {
          await api("/api/community/presence", { method: "POST" });
          const online = await api("/api/community/players");
          state.communityPlayers = online.players || [];
          renderCommunityPlayers();
        } catch (err) { console.warn("Community presence update failed:", err); }
      };
      sendCommunityPresence();
      window.setInterval(sendCommunityPresence, 30000);
    } catch (err) {
      showGlobalNotice(window.LoreverseAuth.translateAuthError(err), "error");
    }
  }

  init();
})();
