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

  const state = {
    config: null,
    supabase: null,
    session: null,
    authMode: "signin",
    catalog: [],
    profiles: [],
    userProfile: null,
    library: [],
    stats: [],
    links: [],
    myListings: [],
    publicListings: [],
    community: [],
    communityPosts: []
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
      throw new Error(data.error || "Хүсэлтийг гүйцэтгэж чадсангүй.");
    }
    return data;
  }

  function switchSection(name) {
    document.querySelectorAll(".app-section").forEach(sec => {
      sec.hidden = sec.id !== "sec-" + name;
    });
    const hero = $("hero-banner");
    if (hero) hero.hidden = name !== "dashboard";
    document.querySelectorAll(".nav-btn[data-section]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.section === name);
    });
    if (location.hash !== "#" + name) {
      history.replaceState(null, "", "#" + name);
    }
    if (name === "genshin") loadGenshinCatalog();
  }

  function populateGameSelects() {
    const options = state.catalog.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("");
    const setOptions = (id, html) => {
      const el = $(id);
      if (el) el.innerHTML = html;
    };
    setOptions("lib-preset", `<option value="">Өөр тоглоом гараар бичих</option>` + options);
    setOptions("prof-game-select", `<option value="custom">Өөр тоглоом</option>` + options);
    setOptions("stat-game-select", options + `<option value="custom">Өөр тоглоом</option>`);
    setOptions("stats-filter-game", `<option value="">Бүх тоглоом</option>` + options);
    setOptions("mkt-game", `<option value="">Сонгох</option>` + options);
    setOptions("mkt-filter-game", `<option value="">Бүх тоглоом</option>` + options);
    // Community no longer has the legacy game filter; keep this optional for older layouts.
    setOptions("comm-filter-game", `<option value="">Бүх тоглоом</option>` + options);
    const title = $("stat-game-title");
    if (title && state.catalog[0]) title.value = state.catalog[0].name;
  }

  const gameDetails = {
    cs2: {
      overview:"Counter-Strike 2 (CS2) нь Counter-Terrorist болон Terrorist гэсэн хоёр баг раунд тутамд тактикийн зорилго биелүүлдэг 5v5 буудлагын тоглоом. Гол зорилго нь бөмбөг байрлуулах/саармагжуулах эсвэл эсрэг багийг устгах.",
      maps:"Dust II, Mirage, Inferno, Nuke, Ancient, Anubis, Overpass зэрэг газрын зураг. Active Duty map pool нь Premier болон тэмцээний улирлаас шалтгаалан өөрчлөгдөнө.",
      modes:"Premier, Competitive, Casual, Deathmatch, Wingman, Arms Race болон сургалтын горимууд.",
      data:"Баталгаажуулсан Steam бүртгэл холбосон үед Steam Web API-аас CS2 эзэмшил болон боломжтой тоглосон цагийг татна. Rank, match history, inventory зэрэг бүх үзүүлэлт Steam API-аас шууд баталгаатай ирэхгүй."
    },
    dota2: {
      overview:"Dota 2 нь 5 тоглогчтой хоёр баг Ancient-ийг устгахын төлөө өрсөлддөг MOBA тоглоом. Тоглогч Hero сонгож, lane, jungle, item build болон багийн тулаанаар давуу тал бий болгоно.",
      maps:"Үндсэн талбар нь гурван lane, jungle бүс, хоёр багийн base болон Roshan pit бүхий Dota 2 газрын зураг. Terrain болон улирлын event-ээс харагдах орчин өөрчлөгдөж болно.",
      modes:"Ranked All Pick, All Pick, Turbo, Ability Draft, Captains Mode, Random Draft болон event горимууд.",
      data:"Steam-ээр баталгаажуулсан тоглосон цагийг авах боломжтой. Match, MMR, win rate болон тоглогчийн дэлгэрэнгүй үзүүлэлтэд OpenDota/STRATZ зэрэг тусдаа эх сурвалж, public match тохиргоо эсвэл нэмэлт холболт шаардлагатай; одоогоор бүгдийг автоматаар баталгаажуулдаггүй."
    },
    pubg_mobile: {
      overview:"PUBG MOBILE нь тоглогчид аралд бууж зэвсэг, хэрэгсэл цуглуулан аюулгүй бүс хумигдах явцад амьд үлдэх Battle Royale тоглоом. Solo, Duo, Squad багийн сонголттой.",
      maps:"Erangel, Miramar, Sanhok, Vikendi, Livik болон event/тусгай горимын газрын зургууд. Газрын зургийн сонголт нь шинэчлэлт, matchmaking болон горимоос хамаарна.",
      modes:"Classic Ranked, Unranked, Arena, Team Deathmatch, Payload болон улирлын тусгай горимууд. Зарим горим бүс, хувилбараар ялгаатай.",
      data:"Тоглогчийн Character ID болон серверийн бүсийг бүртгэнэ. Нийтийн албан ёсны API холбогдоогүй тул rank, match, K/D, win rate зэрэг статистикийг хэрэглэгч өөрөө оруулж, LOREVERSE дээр баталгаажаагүй гэж тэмдэглэнэ."
    },
    mobile_legends: {
      overview:"Mobile Legends: Bang Bang (MLBB) нь таван тоглогчтой хоёр баг turret-үүдийг устган өрсөлдөгчийн base-ийг эзлэх зорилготой mobile MOBA тоглоом. Role, lane, hero сонголт болон багийн зохицол чухал.",
      maps:"The Land of Dawn — үндсэн 5v5 талбар. Classic болон Ranked горимын үндсэн lane бүтэц нь EXP Lane, Mid Lane, Gold Lane, Jungle болон Roaming бүстэй.",
      modes:"Ranked, Classic, Brawl, VS AI, Custom болон хугацаатай Arcade/event горимууд.",
      data:"Тоглогчийн ID, серверийн дугаар, rank болон улирлын үзүүлэлтийг бүртгэх талбарууд бий. Одоогоор албан ёсны нийтийн статистикийн API холбогдоогүй; гараар оруулсан мэдээлэл баталгаажаагүй байна."
    },
    genshin_impact: {
      overview:"Genshin Impact нь Teyvat ертөнцөд өрнөх нээлттэй ертөнцийн action RPG. Долоон элементийн урвал, дөрвөн дүрийн баг, зэвсэг, artifact build болон exploration нь тоглолтын үндсэн хэсэг.",
      maps:"Mondstadt, Liyue, Inazuma, Sumeru, Fontaine, Natlan болон нээгдсэн бусад бүс. Бүс бүр Statue of The Seven, teleport waypoint, domain, boss болон цуглуулах зүйлстэй.",
      modes:"Үндсэн Story/Archon Quest, World Quest, Exploration, Domains, Trounce Domains, Spiral Abyss, Imaginarium Theater болон хугацаатай Event-үүд.",
      data:"Enka.Network төрлийн олон нийтийн үйлчилгээ UID-аар нээлттэй Character Showcase-д байршуулсан дүрүүдийн build, зэвсэг, artifact, үндсэн үзүүлэлтийг харуулж чадна. Нууцлагдсан дүр, бүх inventory, нэвтрэх шаардлагатай өгөгдөл болон тоглосон нийт цагийг бүрэн татах боломжгүй. Энэ нь HoYoverse-ийн албан ёсны API биш."
    },
    valorant: {
      overview:"VALORANT нь Agent бүр өөрийн чадвартай 5v5 тактикийн FPS тоглоом. Нэг баг Spike байрлуулах, нөгөө баг хамгаалах эсвэл Spike-г саармагжуулах зорилготой.",
      maps:"Ascent, Bind, Haven, Split, Lotus, Sunset, Icebox, Breeze, Abyss зэрэг газрын зураг. Competitive map pool улирал, Act-аар солигддог тул жагсаалт байнга шинэчлэгдэх шаардлагатай.",
      modes:"Competitive, Unrated, Swiftplay, Spike Rush, Deathmatch, Team Deathmatch болон Premier.",
      data:"Riot Developer API-д Content, Match, Ranked болон VALORANT Status endpoint-үүд бий. Гэхдээ production ашиглалт API key, зөвшөөрөл, бүсийн тохиргоо шаарддаг. Одоогийн LOREVERSE хувилбарт тоглогчийн match/rank sync холбогдоогүй; гараар оруулсан өгөгдөл баталгаажаагүй."
    },
    league_of_legends: {
      overview:"League of Legends (LoL) нь хоёр баг Nexus-ийг устгах зорилгоор lane, jungle болон objective дээр өрсөлддөг 5v5 MOBA тоглоом. Champion-ийн сонголт, item build, vision болон багийн тулаан чухал.",
      maps:"Summoner's Rift нь үндсэн 5v5 газрын зураг; Howling Abyss нь ARAM-ийн нэг lane талбар. Event болон тусгай горимууд өөр газрын зураг ашиглаж болно.",
      modes:"Ranked Solo/Duo, Ranked Flex, Normal Draft/Blind, ARAM болон хугацаатай тусгай горимууд.",
      data:"Riot ID болон бүсийн мэдээллийг профайлд бүртгэж болно. Riot Developer API-аар Match, League, Summoner мэдээлэл авах боломжтой боловч API key болон бүсийн тохиргоо шаарддаг. Одоогоор LOREVERSE-д шууд sync холбогдоогүй."
    },
    honkai_star_rail: {
      overview:"Honkai: Star Rail нь ээлжит тулаант (turn-based) RPG. Trailblazer Astral Express-тэй хамт олон ертөнцөөр аялж, Path, элемент, багийн зохиомж болон relic build ашиглан тулалдана.",
      maps:"Herta Space Station, Jarilo-VI, Xianzhou Luofu, Penacony болон дараагийн аяллын бүсүүд. Бүс тус бүр exploration area, domain болон story instance-тай.",
      modes:"Trailblaze Mission, Simulated Universe, Divergent Universe, Memory of Chaos, Pure Fiction, Apocalyptic Shadow болон event сорилтууд.",
      data:"Нээлттэй тоглогчийн профайл/character showcase-ийн боломж болон хэрэглэгчийн оруулсан мэдээллээс хамаарна. Одоогоор HoYoverse-ийн албан ёсны нийтийн профайл статистикийн API шууд холбогдоогүй тул бүх дүр, relic, тоглолтын түүхийг автоматаар баталгаажуулж чадахгүй."
    },
    free_fire: {
      overview:"Garena Free Fire нь богино хугацааны Battle Royale тоглолтод олон тоглогч газрын зурагт бууж зэвсэг, хэрэгсэл цуглуулан хамгийн сүүлд амьд үлдэхийг зорьдог mobile shooter.",
      maps:"Bermuda, Purgatory, Kalahari, Alpine, NeXTerra болон улирал/event-ээр нэмэгддэг тусгай талбарууд. Map сонголт горимоос хамаарч өөрчлөгдөнө.",
      modes:"Battle Royale, Clash Squad, Ranked болон хугацаатай event горимууд. Ranked түвшин, дүр, pet, loadout зэрэг нь улирлаар шинэчлэгддэг.",
      data:"Тоглогчийн UID болон бүсийг бүртгэнэ. Нийтийн албан ёсны статистикийн API холбогдоогүй тул rank, K/D, win rate, match count зэрэг мэдээллийг хэрэглэгч өөрөө оруулна; автоматаар баталгаажсан гэж үзэхгүй."
    },
    roblox: {
      overview:"Roblox нь хэрэглэгчид өөрсдөө experience бүтээж, нийтэлж, бусадтай тоглодог олон төрлийн тоглоомын платформ. Нэг тоглоом биш тул жанр, дүрэм, газрын зураг, статистик нь experience бүрээр ялгаатай.",
      maps:"Roblox-д бүх experience-д нийтлэг нэг газрын зураг байхгүй. Brookhaven, Blox Fruits, Adopt Me! зэрэг experience тус бүр өөр ертөнц, map, дүрэмтэй.",
      modes:"Experience-ээс хамаарч Roleplay, Adventure, Simulator, Obby, Tycoon, Survival, FPS зэрэг олон төрөлтэй.",
      data:"Roblox хэрэглэгчийн нэр/ID болон тодорхой experience-ийн ID-г ялгаж бүртгэх шаардлагатай. Нэг хэрэглэгчийн бүх Roblox experience-ийн статистикийг нэг API-аар бүрэн нэгтгэх боломжгүй; одоогоор LOREVERSE-д тоглоом тус бүрийн автомат статистик sync холбогдоогүй."
    }
  };

  function showGameDetails(gameId) {
    const g = state.catalog.find(x => x.id === gameId);
    const d = gameDetails[gameId];
    if (!g || !d) return;
    const modal = $("game-details-modal");
    if (!modal) return;
    $("game-details-title").textContent = g.name;
    $("game-details-body").innerHTML = `
      <div class="game-details-meta"><span>${esc(g.genre)}</span><span>·</span><span>${esc(g.platforms.join(", "))}</span></div>
      <section><h4>Тоглоомын тухай</h4><p>${esc(d.overview)}</p></section>
      <section><h4>Газрын зураг / бүс</h4><p>${esc(d.maps)}</p></section>
      <section><h4>Тоглоомын горимууд</h4><p>${esc(d.modes)}</p></section>
      <section><h4>LOREVERSE дахь мэдээлэл</h4><p>${esc(d.data)}</p></section>
      ${gameId === "genshin_impact" ? '<button class="btn sm" type="button" id="open-genshin-hub">Genshin каталог нээх</button>' : ""}
      <p class="small muted">Тайлбар: газрын зураг, горимын жагсаалт нь хувилбар болон улирлаас шалтгаалан өөрчлөгдөж болно.</p>
    `;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    const hub = $("open-genshin-hub");
    if (hub) hub.onclick = () => { modal.hidden = true; document.body.classList.remove("modal-open"); switchSection("genshin"); };
  }

  const gameDetailsClose = document.getElementById("game-details-close");
  const gameDetailsModal = document.getElementById("game-details-modal");
  if (gameDetailsClose && gameDetailsModal) {
    gameDetailsClose.addEventListener("click", () => { gameDetailsModal.hidden = true; document.body.classList.remove("modal-open"); });
    gameDetailsModal.addEventListener("click", event => {
      if (event.target === gameDetailsModal) { gameDetailsModal.hidden = true; document.body.classList.remove("modal-open"); }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !gameDetailsModal.hidden) { gameDetailsModal.hidden = true; document.body.classList.remove("modal-open"); }
    });
  }

  function renderSupportedGames() {
    const el = $("supported-games");
    if (!el) return;
    $("catalog-count").textContent = state.catalog.length + " тоглоом";
    const coverImages = {
      cs2: "https://cdn.cloudflare.steamstatic.com/steam/apps/730/library_hero.jpg",
      dota2: "https://cdn.cloudflare.steamstatic.com/steam/apps/570/library_hero.jpg",
      pubg_mobile: "https://esports.pubgmobile.com/share.jpg?v=20260604",
      mobile_legends: "https://play-lh.googleusercontent.com/D8r13ijO9c-0_1N-CP4d63mR1w6YhDuR2mBQUl27ELJAx0sKdaKtM5vCUnSLODKBVzUx7rZ9cW4Ir9jYiufsSQ=s512",
      genshin_impact: "https://play-lh.googleusercontent.com/YQqyKaXX-63krqsfIzUEJWUWLINxcb5tbS6QVySdxbS7eZV7YB2dUjUvX27xA0TIGtfxQ5v-tQjwlT5tTB-O=s512",
      honkai_star_rail: "https://play-lh.googleusercontent.com/aWrGocSA7hEuk1qAPe7L4T57LvLKrwwH26cK2_LOqxRQMQX7j3uHYojC-EKWgYEV2PdrmE0ahqvvhLhXrAGk6Q=s512",
      valorant: "https://jamdoughnut-production.s3.eu-central-1.amazonaws.com/component/1627/icon/webp-a3070b7ede4c3614b0aa1cb9707f0a91.webp",
      league_of_legends: "https://store-images.s-microsoft.com/image/apps.18996.14127010465288187.f9de4a96-0ee4-4da3-bf66-d4132b38c599.caf661a7-e0b3-492d-b91b-63627e47283e",
      free_fire: "https://www.infobae.com/resizer/v2/NYE5JAT7CZFWBHYLT65AHHOBUU.jpg?auth=b89ef169637b7dc1eb4ae79e3e3fa85ad195126e769e2a82fe374000f6c5e5bc&height=1200&quality=85&smart=true&width=1200",
      roblox: "https://play-lh.googleusercontent.com/QqZj22aXblAyYDxLQw-Gg0ycW0QkKhrDnwqgERZU9BMRXZnMlgXfq-94sikG5mEpt_I0lzZxcUzfLblmQgwYzUE=s512"
    };
    el.innerHTML = state.catalog.map(g => {
      const owned = state.library.some(x => x.gameId === g.id);
      const apiLabel = g.officialApiActive ? "Steam API холболт идэвхтэй" : (g.hasOfficialApi ? "Steam API боломжтой · түлхүүрийн тохиргоо шаардлагатай" : "Гараар оруулсан мэдээлэл · баталгаажаагүй");
      return `<article class="game-catalog-card">
        <div class="game-cover game-cover-${esc(g.id)}">${coverImages[g.id] ? `<img class="game-cover-backdrop" src="${coverImages[g.id]}" alt="" aria-hidden="true" loading="lazy" onerror="this.remove()"><img class="game-cover-poster" src="${coverImages[g.id]}" alt="${esc(g.name)} тоглоомын зураг" loading="lazy" onerror="this.remove()">` : ""}<span class="game-cover-fallback">${esc(g.name)}</span></div>
        <div class="game-catalog-info">
          <h4>${esc(g.name)}</h4>
          <div class="meta-line"><span>${esc(g.genre)}</span><span>·</span><span>${esc(g.platforms.join(", "))}</span></div>
          <p class="small muted">${apiLabel}</p>
          <div class="game-card-actions">
            <button class="btn sm ${owned ? "secondary" : ""}" type="button" data-add-catalog="${esc(g.id)}" ${owned ? "disabled" : ""}>${owned ? "Санд нэмсэн" : "+ Сандаа нэмэх"}</button>
            <button class="btn secondary sm" type="button" data-game-details="${esc(g.id)}">Мэдээлэл харах</button>
          </div>
        </div>
      </article>`;
    }).join("");
    el.querySelectorAll("[data-game-details]").forEach(btn => {
      btn.onclick = () => showGameDetails(btn.dataset.gameDetails);
    });
    el.querySelectorAll("[data-add-catalog]").forEach(btn => {
      btn.onclick = () => {
        if (!state.session) {
          showGlobalNotice("Тоглоомын санд нэмэхийн тулд эхлээд нэвтэрнэ үү.", "error");
          $("auth-open-btn").click();
          return;
        }
        const g = state.catalog.find(x => x.id === btn.dataset.addCatalog);
        if (!g) return;
        $("lib-id").value = "";
        $("lib-preset").value = g.id;
        $("lib-game-id").value = g.id;
        $("lib-game-title").value = g.name;
        $("lib-genre").value = g.genre;
        $("lib-platform").value = g.platforms[0] || "PC";
        $("lib-player-id").value = "";
        $("lib-status").value = "playing";
        $("lib-notes").value = "";
        $("library-form-title").textContent = "Шинэ тоглоом нэмэх";
        $("library-form-panel").hidden = false;
        $("library-form-panel").scrollIntoView({ behavior: "smooth", block: "start" });
      };
    });
  }

  function renderAuthUI() {
    const user = state.session?.user || null;
    $("auth-open-btn").hidden = Boolean(user);
    $("auth-logout-btn").hidden = !user;
    $("hero-login-btn").hidden = Boolean(user);
    $("nav-user-email").hidden = !user;
    $("nav-user-email").textContent = user?.email || user?.id || "";
    $("my-listings-panel").hidden = !user;
  }

  function renderDashboardStatuses() {
    const grid = $("dash-status-grid");
    if (!grid) return;
    const rows = [];
    const add = (label, value, kind = "neutral", detail = "") => rows.push({label,value,kind,detail});
    if (!state.session) {
      add("LOREVERSE-ийн бүртгэл", "Нэвтрээгүй", "pending", "Өөрийн мэдээллийг харахын тулд нэвтэрнэ үү");
    } else {
      add("LOREVERSE-ийн бүртгэл", "Нэвтэрсэн", "ok", state.session.user?.email || "Бүртгэл идэвхтэй");
      add("Тоглоомын профайл", state.profiles.length ? "Бүртгэлтэй" : "Мэдээлэл дутуу", state.profiles.length ? "ok" : "pending", state.profiles.length + " профайл");
      const playerIds = state.profiles.filter(p => String(p.playerIdentifier || p.player_identifier || "").trim()).length;
      add("Тоглогчийн ID", playerIds ? "Бүртгэлтэй" : "Оруулаагүй", playerIds ? "ok" : "pending", playerIds + " ID-тай профайл");
      add("Тоглоомын сан", state.library.length ? "Бүртгэлтэй" : "Хоосон", state.library.length ? "ok" : "pending", state.library.length + " тоглоом");
      const verified = state.stats.filter(x => x.verified).length;
      const manual = state.stats.length - verified;
      add("Статистик", state.stats.length ? "Мэдээлэлтэй" : "Синк хийгдээгүй", state.stats.length ? "ok" : "pending", verified + " баталгаажсан · " + manual + " гараар");
      const steam = state.links.some(x => x.provider === "steam" && x.verified);
      add("Steam аккаунтын холболт", steam ? "Холбогдсон" : "Холбогдоогүй", steam ? "ok" : "neutral", steam ? "Steam ID баталгаажсан" : "Сонголтот холболт");
      const pending = state.myListings.filter(x => x.status === "pending").length;
      const active = state.myListings.filter(x => x.status === "active").length;
      const rejected = state.myListings.filter(x => x.status === "rejected").length;
      add("Зах зээлийн зар", state.myListings.length ? "Бүртгэлтэй" : "Зар байхгүй", state.myListings.length ? "ok" : "neutral", pending + " хүлээгдэж буй · " + active + " идэвхтэй · " + rejected + " татгалзсан");
    }
    grid.innerHTML = rows.map(r => `<div class="status-item"><span class="status-dot ${r.kind}"></span><div class="status-copy"><strong>${esc(r.label)}</strong><span>${esc(r.value)}</span><small>${esc(r.detail)}</small></div></div>`).join("");
    const updated = $("dash-status-updated");
    if (updated) updated.textContent = "Хэрэглэгчийн мэдээллээр шинэчлэгдэв";
    fetch("/api/health", { cache: "no-store" }).then(r => {
      if (!r.ok) throw new Error("API-тай холбоотой алдаа");
      return r.json();
    }).then(h => {
      const apiKind = h.ok ? "ok" : "error";
      const supaKind = h.supabaseConfigured ? "ok" : "error";
      const adminKind = h.adminClientConfigured ? "ok" : "error";
      const apiRows = [
        {label:"Backend API",value:h.ok ? "Ажиллаж байна" : "Алдаатай",kind:apiKind,detail:"LOREVERSE сервер"},
        {label:"Supabase Auth / DB",value:h.supabaseConfigured ? "Тохиргоо хэвийн" : "Холболтын алдаа",kind:supaKind,detail:"Өгөгдлийн сангийн тохиргоо"},
        {label:"Server Admin",value:h.adminClientConfigured ? "Идэвхтэй" : "Тохиргоо дутуу",kind:adminKind,detail:"Серверийн хамгаалалттай эрх"},
        {label:"Steam API",value:h.steamStatsApiConfigured ? "Тохируулсан" : "Идэвхгүй",kind:h.steamStatsApiConfigured ? "ok" : "neutral",detail:"Steam статистикийн үйлчилгээ"}
      ];
      grid.innerHTML += apiRows.map(r => `<div class="status-item"><span class="status-dot ${r.kind}"></span><div class="status-copy"><strong>${esc(r.label)}</strong><span>${esc(r.value)}</span><small>${esc(r.detail)}</small></div></div>`).join("");
      if (updated) updated.textContent = "Сервер шалгасан: " + new Date().toLocaleTimeString("mn-MN",{hour:"2-digit",minute:"2-digit"});
    }).catch(() => {
      grid.innerHTML += `<div class="status-item"><span class="status-dot error"></span><div class="status-copy"><strong>Backend API</strong><span>Холбогдож чадсангүй</span><small>Серверийн төлөвийг шалгана уу</small></div></div>`;
      if (updated) updated.textContent = "Серверийн төлөв тодорхойгүй";
    });
  }

  function renderDashboard() {
    renderDashboardStatuses();
    $("kpi-library").textContent = String(state.library.length);
    $("kpi-profiles").textContent = String(state.profiles.length);
    $("kpi-listings").textContent = String(state.myListings.length);

    const recentLib = state.library.slice(0, 5);
    $("dash-recent-library").innerHTML = recentLib.length
      ? recentLib
          .map(
            g =>
              `<div style="padding:8px 0;border-bottom:1px solid var(--line-soft)"><strong>${esc(
                g.gameTitle
              )}</strong><div class="meta-line"><span>${esc(g.platform)}</span><span>·</span><span>${esc(
                g.genre
              )}</span>${g.playerIdentifier ? `<span>·</span><span class="mono">${esc(g.playerIdentifier)}</span>` : ""}</div></div>`
          )
          .join("")
      : `<div class="muted">Одоогоор тоглоомын санд бүртгэл алга.</div>`;


  }

  function renderLibrary() {
    const el = $("library-list");
    if (!state.session) {
      el.innerHTML = `<div class="empty-box" style="grid-column:1/-1">Тоглоомын сангаа удирдахын тулд LOREVERSE-ийн бүртгэлээрээ нэвтэрнэ үү.</div>`;
      return;
    }
    if (!state.library.length) {
      el.innerHTML = `<div class="empty-box" style="grid-column:1/-1">Одоогоор тоглоом нэмээгүй байна. “+ Тоглоом нэмэх” товчийг дарна уу.</div>`;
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
            ${
              g.playerIdentifier
                ? `<div class="small muted">Тоглогчийн ID: <span class="mono">${esc(g.playerIdentifier)}</span></div>`
                : ""
            }
            ${g.notes ? `<p class="small muted" style="margin-bottom:0">${esc(g.notes)}</p>` : ""}
          </div>

        </article>`
      )
      .join("");

  }

  function renderProfiles() {
    const el = $("profiles-list");
    if (!state.session) {
      el.innerHTML = `<div class="empty-box" style="grid-column:1/-1">Тоглоомын профайл үүсгэхийн тулд нэвтэрнэ үү.</div>`;
      return;
    }

    const groups = new Map();
    state.profiles.forEach(p => {
      const key = [p.displayName.trim().toLocaleLowerCase(), p.avatarUrl || "", p.bio || "", String(p.isPublic)].join("|");
      if (!groups.has(key)) groups.set(key, { anchor: p, games: [] });
      groups.get(key).games.push(p);
    });

    const savedIds = state.library.filter(g => String(g.playerIdentifier || "").trim());
    const savedIdsHtml = savedIds.length ? `
      <article class="panel" style="grid-column:1/-1">
        <h3>Тоглоомын санд хадгалсан ID</h3>
        <p class="small muted">Тоглоомын санд UID/ID хадгалахад энд автоматаар харагдана.</p>
        <div style="display:grid;gap:10px">
          ${savedIds.map(g => `
            <div style="padding:12px;border:1px solid var(--line-soft);border-radius:10px">
              <div class="avatar-row" style="justify-content:space-between;align-items:center">
                <div><strong>${esc(g.gameTitle)}</strong><div class="small muted">${g.gameId === "genshin_impact" ? "Genshin UID" : "Тоглогчийн ID"}: <span class="mono">${esc(g.playerIdentifier)}</span></div></div>
                <span class="small muted">${esc(g.platform || "")}</span>
              </div>
              ${g.gameId === "genshin_impact" && /^\d{9,10}$/.test(String(g.playerIdentifier || "")) ? `<div class="profile-genshin-showcase" id="profile-genshin-${esc(g.playerIdentifier)}"><p class="small muted">Genshin UID мэдээлэл автоматаар ачаална…</p></div>` : ""}
            </div>`).join("")}
        </div>
      </article>` : "";
    const profileCards = Array.from(groups.values()).map(group => {
      const p = group.anchor;
      const avatar = safeHttps(p.avatarUrl);
      return `
        <article class="item-card">
          <div>
            <div class="avatar-row">
              ${avatar ? `<img class="avatar-img" src="${esc(avatar)}" alt="${esc(p.displayName)}" referrerpolicy="no-referrer">` : `<div class="avatar-fallback">${esc((p.displayName || "L").slice(0, 1).toUpperCase())}</div>`}
              <div><h3 style="margin:0">${esc(p.displayName)}</h3><div class="meta-line">${group.games.length} тоглоомын профайл</div></div>
            </div>
            ${p.bio ? `<p class="small muted" style="margin:10px 0 0">${esc(p.bio)}</p>` : ""}
            <div style="display:grid;gap:10px;margin-top:14px">
              ${group.games.map(g => `<div style="padding:10px;border:1px solid var(--line-soft);border-radius:10px">
                <div class="avatar-row" style="justify-content:space-between;align-items:flex-start">
                  <div><strong>${esc(g.gameName)}</strong><div class="small muted">${g.gameId === "genshin_impact" ? "Genshin UID" : "Тоглогчийн ID"}: <span class="mono">${esc(g.playerIdentifier)}</span>${g.levelRank ? ` · ${esc(g.levelRank)}` : ""}</div></div>
                  <span class="small ${g.isPublic ? "verified-text" : "muted"}">${g.isPublic ? "● Нээлттэй" : "● Нууц"}</span>
                </div>
                ${g.gameId === "genshin_impact" && /^\d{9,10}$/.test(String(g.playerIdentifier || "")) ? `<div class="profile-genshin-showcase" data-own-genshin="${esc(g.id)}"><p class="small muted">Genshin Showcase ачаалж байна…</p></div>` : ""}
                <div class="actions-row" style="margin-top:8px">
                  ${g.gameId === "genshin_impact" && /^\d{9,10}$/.test(String(g.playerIdentifier || "")) ? `` : ""}
                  <button class="btn secondary sm" type="button" data-toggle-prof="${esc(g.id)}" data-next-public="${g.isPublic ? "false" : "true"}">${g.isPublic ? "Нууц болгох" : "Нээлттэй болгох"}</button>

                </div>
              </div>`).join("")}
            </div>
          </div>
          <div class="actions-row"><button class="btn sm" type="button" data-add-game="${esc(p.id)}">+ Тоглоом нэмэх</button></div>
        </article>`;
    }).join("");
    el.innerHTML = savedIdsHtml + (profileCards || `<div class="empty-box" style="grid-column:1/-1">Профайл хараахан үүсгээгүй байна. Тоглоомын санд хадгалсан ID дээрх хэсэгт харагдана.</div>`);
    // Load each Genshin showcase directly inside its matching game-profile card.
    state.profiles.filter(p => p.gameId === "genshin_impact" && /^\d{9,10}$/.test(String(p.playerIdentifier || ""))).forEach(async p => {
      const target = el.querySelector('[data-own-genshin="' + CSS.escape(String(p.id)) + '"]');
      if (!target || target.dataset.loaded === "true" || target.dataset.loading === "true") return;
      target.dataset.loading = "true";
      try {
        const uid = String(p.playerIdentifier).trim();
        const data = await api("/api/games/genshin/showcase/" + encodeURIComponent(uid));
        const avatars = Array.isArray(data.avatarInfoList) ? data.avatarInfoList : [];
        if (!avatars.length) { target.innerHTML = '<p class="small muted">Дүрийн үзүүлэн хоосон байна. Genshin тохиргооноос Character Showcase болон Show Character Details-ийг идэвхжүүлнэ үү.</p>'; target.dataset.loaded = "true"; return; }
        const ids = [...new Set(avatars.map(item => String(item.avatarId || "")).filter(id => /^\d{5,12}$/.test(id)))];
        let assets = {};
        if (ids.length) { try { const assetData = await api("/api/games/genshin/character-assets?ids=" + encodeURIComponent(ids.join(","))); assets = assetData.assets || {}; } catch { /* Showcase stats remain available without art metadata. */ } }
        const showcaseState = { uid, data: { ...data, characterAssets: assets }, selected: 0 };
        renderGenshinShowcase(target, showcaseState);
        target.dataset.loaded = "true";
      } catch (error) { target.innerHTML = '<p class="small danger-text">UID мэдээлэл татаж чадсангүй: ' + esc(error.message) + '</p>'; }
      finally { delete target.dataset.loading; }
    });
    // Automatically load saved Genshin UID data inside the profile.
    savedIds.filter(g => g.gameId === "genshin_impact" && /^\d{9,10}$/.test(String(g.playerIdentifier || ""))).forEach(async g => {
      const uid = String(g.playerIdentifier).trim();
      const target = $("profile-genshin-" + uid);
      if (!target || target.dataset.loaded === "true" || target.dataset.loading === "true") return;
      target.dataset.loading = "true";
      try {
        const data = await api("/api/games/genshin/showcase/" + encodeURIComponent(uid));
        const avatars = Array.isArray(data.avatarInfoList) ? data.avatarInfoList : [];
        if (!avatars.length) { target.innerHTML = "<p class=\"small muted\">Дүрийн үзүүлэн хоосон байна. Genshin тохиргооноос Character Showcase болон Show Character Details-ийг идэвхжүүлнэ үү.</p>"; return; }
        try {
          const ids = [...new Set(avatars.map(item => String(item.avatarId || "")).filter(id => /^\d{5,12}$/.test(id)))];
          const assets = await api("/api/games/genshin/character-assets?ids=" + encodeURIComponent(ids.join(",")));
          data.characterAssets = assets.assets || {};
        } catch { data.characterAssets = {}; }
        genshinShowcaseState = { uid, data, selected: 0 };
        renderGenshinShowcase(target);
        target.dataset.loaded = "true";
      } catch (error) { target.innerHTML = "<p class=\"small danger-text\">UID мэдээлэл татаж чадсангүй: " + esc(error.message) + "</p>"; }
      finally { delete target.dataset.loading; }
    });
    el.querySelectorAll("[data-toggle-prof]").forEach(btn => {
      btn.onclick = async () => {
        const profile = state.profiles.find(item => item.id === btn.dataset.toggleProf);
        if (!profile) return;
        const nextPublic = btn.dataset.nextPublic === "true";
        btn.disabled = true;
        btn.textContent = "Хадгалж байна…";
        try {
          await api("/api/profiles/" + encodeURIComponent(profile.id), {
            method: "PATCH",
            body: JSON.stringify({ isPublic: nextPublic })
          });
          await Promise.all([loadProfiles(), loadCommunity()]);
          showGlobalNotice(
            nextPublic
              ? profile.gameName + " профайлыг нээлттэй болголоо."
              : profile.gameName + " профайлыг нууц болголоо. Нийгэмлэгээс харагдахгүй.",
            "success"
          );
        } catch (err) {
          showGlobalNotice(err.message, "error");
          btn.disabled = false;
          btn.textContent = nextPublic ? "Нээлттэй болгох" : "Нууц болгох";
        }
      };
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
        if (btn.dataset.confirm !== "1") {
          btn.dataset.confirm = "1";
          btn.textContent = "Устгах уу?";
          return;
        }
        try {
          await api("/api/stats/" + encodeURIComponent(btn.dataset.delStat), { method: "DELETE" });
          await loadStats();
          renderDashboard();
        } catch (err) {
          showGlobalNotice(err.message, "error");
        }
      };
    });
  }

  function renderMarketplace() {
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
                <div class="tabular" style="font-size:18px;font-weight:800;color:var(--gold-soft)">${esc(
                  money(x.priceMnt)
                )}</div>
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
      pubEl.innerHTML = `<div class="empty-box" style="grid-column:1/-1">Одоогоор идэвхтэй зар алга.</div>`;
      return;
    }

    pubEl.innerHTML = state.publicListings
      .map(x => {
        const img = safeHttps(x.images && x.images[0]);
        return `
        <article class="item-card">
          <div>
            <div class="thumb-box">
              ${
                img
                  ? `<img src="${esc(img)}" loading="lazy" alt="${esc(x.title)}" referrerpolicy="no-referrer">`
                  : "Зураг оруулаагүй"
              }
            </div>
            <div class="meta-line" style="margin-top:12px">
              <span>${esc(gameNames[x.gameId] || x.gameId)}</span>
              ${x.serverRegion ? `<span>·</span><span>${esc(x.serverRegion)}</span>` : ""}
              ${x.accountLevel ? `<span>·</span><span>${esc(x.accountLevel)}</span>` : ""}
            </div>
            <h3 style="margin-top:6px">${esc(x.title)}</h3>
            <div class="tabular" style="font-size:20px;font-weight:800;color:var(--gold-soft);margin:6px 0">${esc(
              money(x.priceMnt)
            )}</div>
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
          </div>        </article>`;
      })
      .join("");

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

  async function renderCommunity() {
    const el = $("community-feed");
    if (!el) return;
    $("community-compose").hidden = !state.session;
    const gameSelect = $("community-post-game");
    if (gameSelect && gameSelect.options.length <= 1) {
      state.catalog.forEach(g => {
        const option = document.createElement("option");
        option.value = g.id;
        option.textContent = g.name;
        gameSelect.append(option);
      });
    }
    if (!state.communityPosts.length) {
      el.innerHTML = '<div class="empty-box">Одоогоор нийтэд нээлттэй нийтлэл алга. Тоглоомын хэлэлцүүлгийг эндээс эхлүүлээрэй.</div>';
      return;
    }
    const categoryNames = {discussion:"Хэлэлцүүлэг",news:"Мэдээ",question:"Асуулт",guide:"Зөвлөгөө",fanart:"Fan art",event:"Арга хэмжээ"};
    el.innerHTML = state.communityPosts.map(post => {
      const author = post.author || {};
      const name = author.display_name || author.username || "LOREVERSE тоглогч";
      const avatar = safeHttps(author.avatar_url);
      const media = (post.media || []).map(m => m.media_type === "image" ? '<img class="community-post-image" src="'+esc(safeHttps(m.media_url))+'" alt="Нийтлэлийн зураг" loading="lazy">' : "").join("");
      const comments = (post.comments || []).map(c => '<div class="community-comment"><b>'+esc(c.author?.display_name || c.author?.username || "Тоглогч")+'</b><p>'+esc(c.body)+'</p></div>').join("");
      const commentForm = state.session ? '<form class="community-comment-form" data-comment-post="'+esc(post.id)+'"><input name="body" maxlength="1500" placeholder="Сэтгэгдэл бичих…" required><button class="btn secondary sm" type="submit">Илгээх</button></form>' : '<p class="small muted">Сэтгэгдэл бичихийн тулд нэвтэрнэ үү.</p>';
      return '<article class="community-post panel"><header class="community-post-head">'+(avatar?'<img class="avatar-img" src="'+esc(avatar)+'" alt="">':'<div class="avatar-fallback">'+esc(name.slice(0,1).toUpperCase())+'</div>')+'<div><b>'+esc(name)+'</b><div class="small muted">'+esc(categoryNames[post.category]||"Нийтлэл")+' · '+esc(post.game_slug==="general"?"Ерөнхий":post.game_slug)+' · '+esc(new Date(post.createdAt).toLocaleString("mn-MN"))+'</div></div></header><p class="community-post-body">'+esc(post.body)+'</p>'+media+'<section class="community-comments"><b>Сэтгэгдэл ('+(post.comments||[]).length+')</b>'+comments+commentForm+'</section></article>';
    }).join("");
    el.querySelectorAll(".community-comment-form").forEach(form => form.addEventListener("submit", async event => {
      event.preventDefault();
      const input=form.elements.body;
      try { await api("/api/community/posts/"+encodeURIComponent(form.dataset.commentPost)+"/comments",{method:"POST",body:JSON.stringify({body:input.value})}); await loadCommunity(); }
      catch(err){showGlobalNotice(err.message,"error");}
    }));
  }

  async function loadCommunity() {
    const feed = $("community-feed");
    if (!feed) return;
    feed.innerHTML = '<div class="empty-box">Нийтлэлүүдийг ачаалж байна…</div>';
    try {
      const data = await api("/api/community/posts");
      state.communityPosts = Array.isArray(data.posts) ? data.posts : [];
      renderCommunity();
    } catch (error) {
      state.communityPosts = [];
      feed.innerHTML = '<div class="empty-box">Нийгэмлэгийн нийтлэл ачаалсангүй: ' + esc(error.message) + '</div>';
      throw error;
    }
  }

  async function loadLibrary() {
    if (!state.session) {
      state.library = [];
      renderLibrary();
      return;
    }
    const p = new URLSearchParams();
    if ($("lib-search").value.trim()) p.set("q", $("lib-search").value.trim());
    if ($("lib-filter-platform").value) p.set("platform", $("lib-filter-platform").value);
    if ($("lib-filter-status").value) p.set("status", $("lib-filter-status").value);
    const data = await api("/api/library?" + p.toString());
    state.library = data.games || [];
    renderLibrary();
    renderProfiles();
  }

  function renderAccountProfile() {
    const p = state.userProfile;
    const preview = $("account-profile-preview");
    if (!preview) return;
    if (!state.session) {
      preview.innerHTML = '<div class="avatar-fallback">L</div><div><strong>Нэвтэрч үндсэн профайлаа тохируулна уу</strong><p class="small muted">Таны үндсэн профайл зөвхөн өөрийн бүртгэлд хадгалагдана.</p></div>';
      $("account-profile-visibility").textContent = "Нэвтрээгүй";
      return;
    }
    const form = $("account-profile-form");
    const editButton = $("account-profile-edit");
    const hasProfile = Boolean(p && (p.displayName || p.username));
    form.hidden = hasProfile;
    editButton.hidden = !hasProfile;
    const name = p?.displayName || "";
    const avatar = safeHttps(p?.avatarUrl);
    preview.innerHTML = `
      ${avatar ? `<img class="avatar-img" src="${esc(avatar)}" alt="${esc(name || "Профайл зураг")}" referrerpolicy="no-referrer">` : `<div class="avatar-fallback">${esc((name || "L").slice(0,1).toUpperCase())}</div>`}
      <div><strong>${esc(name || "Үндсэн профайл тохируулаагүй")}</strong>
      <p class="small muted">${p?.username ? "@" + esc(p.username) : "Username тохируулаагүй"} · ${esc(p?.country || "Байршил оруулаагүй")}</p>
      ${p?.bio ? `<p class="small">${esc(p.bio)}</p>` : ""}</div>`;
    $("account-profile-visibility").textContent = p?.isPublic === false ? "Нууц профайл" : "Нээлттэй профайл";
  }

  function fillAccountProfileForm() {
    const p = state.userProfile || {};
    $("account-username").value = p.username || "";
    $("account-display-name").value = p.displayName || "";
    $("account-country").value = p.country || "";
    $("account-player-type").value = p.playerType || "casual";
    $("account-avatar-url").value = p.avatarUrl || "";
    $("account-avatar-file").value = "";
    $("account-bio").value = p.bio || "";
    $("account-favorite-games").querySelectorAll('input[name="account-favorite-game"]').forEach(input => {
      input.checked = (p.favoriteGameIds || []).includes(input.value);
    });
    document.querySelectorAll('input[name="account-platform"]').forEach(input => {
      input.checked = (p.platforms || []).includes(input.value);
    });
    $("account-discord").value = p.socialLinks?.discord || "";
    $("account-youtube").value = p.socialLinks?.youtube || "";
    $("account-twitch").value = p.socialLinks?.twitch || "";
    $("account-steam").value = p.socialLinks?.steam || "";
    $("account-is-public").value = p.isPublic === false ? "false" : "true";
  }

  function populateAccountFavoriteGames() {
    const select = $("account-favorite-games");
    if (!select) return;
    const previous = state.userProfile?.favoriteGameIds || Array.from(select.querySelectorAll('input[name="account-favorite-game"]:checked')).map(input => input.value);
    select.innerHTML = state.catalog.map(g => `<label class="account-favorite-option"><input type="checkbox" name="account-favorite-game" value="${esc(g.id)}" ${previous.includes(g.id) ? "checked" : ""}><span>${esc(g.name)}</span></label>`).join("");
  }

  async function loadAccountProfile() {
    if (!state.session) {
      state.userProfile = null;
      renderAccountProfile();
      fillAccountProfileForm();
      return;
    }
    try {
      const data = await api("/api/account-profile/me");
      state.userProfile = data.profile || null;
      populateAccountFavoriteGames();
      fillAccountProfileForm();
      renderAccountProfile();
    } catch (error) {
      $("account-profile-msg").textContent = "Үндсэн профайл ачаалсангүй: " + error.message;
      renderAccountProfile();
    }
  }

  async function loadProfiles() {
    if (!state.session) {
      state.profiles = [];
      renderProfiles();
      return;
    }
    const data = await api("/api/profiles");
    state.profiles = data.profiles || [];
    renderProfiles();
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
    const p = new URLSearchParams();
    if ($("mkt-q").value.trim()) p.set("q", $("mkt-q").value.trim());
    if ($("mkt-filter-game").value) p.set("game", $("mkt-filter-game").value);
    if ($("mkt-max-price").value) p.set("maxPrice", $("mkt-max-price").value);
    const pub = await api("/api/marketplace/listings?" + p.toString());
    state.publicListings = pub.listings || [];
    if (state.session) {
      const mine = await api("/api/marketplace/mine");
      state.myListings = mine.listings || [];
    } else {
      state.myListings = [];
    }
    renderMarketplace();
  }


  function renderSteamLinkUI() {
    const steamLink = (state.links || []).find(l => l.provider === "steam" && l.verified);
    const statusEl = $("steam-link-status");
    const linkBtn = $("steam-link-btn");
    const unlinkBtn = $("steam-unlink-btn");
    const syncBtn = $("steam-sync-btn");
    const apiActive = Boolean(state.config?.steamStatsApiConfigured);
    const linkActive = Boolean(state.config?.steamLinkConfigured);

    if (!state.session) {
      statusEl.textContent = "Steam эзэмшил баталгаажуулахын тулд эхлээд LOREVERSE-ийн бүртгэлээрээ нэвтэрнэ үү.";
      linkBtn.hidden = false;
      linkBtn.disabled = false;
      unlinkBtn.hidden = true;
      syncBtn.disabled = true;
      return;
    }

    if (steamLink) {
      statusEl.innerHTML = `<span class="verified-text">Баталгаажсан Steam ID:</span> <span class="mono">${esc(
        steamLink.externalId
      )}</span>${steamLink.displayName ? ` · ${esc(steamLink.displayName)}` : ""}`;
      linkBtn.hidden = true;
      unlinkBtn.hidden = false;
      syncBtn.disabled = !apiActive;
    } else {
      statusEl.textContent = linkActive
        ? "Steam эзэмшил баталгаажаагүй байна (Сонголтоор)."
        : "Серверт Steam аккаунтын холболтын нууц тохиргоо идэвхгүй тул одоогоор зөвхөн гараар статистик оруулна.";
      linkBtn.hidden = false;
      linkBtn.disabled = !linkActive;
      unlinkBtn.hidden = true;
      syncBtn.disabled = true;
    }
  }

  async function loadLinks() {
    if (!state.session) {
      state.links = [];
      renderSteamLinkUI();
      return;
    }
    const data = await api("/api/links");
    state.links = data.links || [];
    renderSteamLinkUI();
  }

  async function loadAllData() {
    // Render the dashboard immediately; optional account/community requests must not
    // keep the initial system-status panel stuck on its static loading placeholder.
    renderDashboard();
    await Promise.allSettled([loadLibrary(), loadProfiles(), loadAccountProfile(), loadStats(), loadLinks(), loadMarketplace(), loadCommunity()]);
    renderDashboard();
  }

  async function uploadToStorage(file, folder) {
    if (!state.supabase || !state.session?.user) {
      throw new Error("Зураг байршуулахын тулд Supabase-д нэвтэрсэн байх шаардлагатай");
    }
    return window.LoreverseStorage.uploadAssetToStorage(state.supabase, state.session.user.id, folder, file);
  }

  function openAuthModal(mode = "signin") {
    state.authMode = mode;
    document.querySelectorAll("[data-auth-mode]").forEach(b => {
      const active = b.dataset.authMode === mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    const signup = mode === "signup";
    $("auth-password-wrap").hidden = mode === "magic";
    $("auth-password").required = mode !== "magic";
    $("auth-password").autocomplete = signup ? "new-password" : "current-password";
    $("auth-password").minLength = signup ? 8 : 6;
    $("auth-password-toggle").textContent = "Харах";
    $("auth-password").type = "password";
    $("auth-subtitle").textContent = mode === "magic"
      ? "Имэйл хаягт тань нэг удаагийн нэвтрэх холбоос илгээнэ."
      : signup ? "Шинэ бүртгэл үүсгээд LOREVERSE-ийн боломжуудыг ашиглаарай."
      : "Бүртгэлдээ нэвтэрч тоглоомын мэдээллээ нэг дор удирдаарай.";
    $("auth-submit-btn").textContent = mode === "magic" ? "Нэвтрэх холбоос илгээх" : signup ? "Бүртгэл үүсгэх" : "Нэвтрэх";
    $("auth-status-msg").textContent = "";
    $("auth-status-msg").className = "auth-status small";
    $("auth-modal").hidden = false;
  }

  const genshinState = { type: "characters", items: [] };
  const genshinBannerState = {
    region: "Asia",
    history: [
      {version:"7.2",phase:"II",start:"2026-11-24T18:00:00+08:00",end:"2026-12-15T15:00:00+08:00",characters:["Zibai","Linnea"],weapons:["Lightbearing Moonshard","Golden Frostbound Oath"],kind:"event",status:"current",source:"BannerHistory"},
      {version:"7.2",phase:"II",start:"2026-11-24T18:00:00+08:00",end:"2026-12-15T15:00:00+08:00",characters:["Varesa","Chasca","Xilonen","Mualani","Kinich"],weapons:["Vivid Notions","Astral Vulture's Crimson Plumage","Peak Patrol Song","Surf's Up","Fang of the Mountain King"],kind:"chronicled",status:"current",source:"BannerHistory"},
      {version:"7.2",phase:"I",start:"2026-11-04T11:00:00+08:00",end:"2026-11-24T18:00:00+08:00",characters:["Mitya","Furina"],weapons:["Starsealed Edict","Splendor of Tranquil Waters"],kind:"event",status:"ended",source:"Genshin Build banner history"},
      {version:"7.1",phase:"II",start:"2026-10-13T11:00:00+08:00",end:"2026-11-03T18:00:00+08:00",characters:["Skirk","Escoffier"],weapons:["Azurelight","Symphonist of Scents"],kind:"event",status:"ended",source:"Genshin Build banner history"},
      {version:"7.1",phase:"I",start:"2026-09-23T11:00:00+08:00",end:"2026-10-13T11:00:00+08:00",characters:["Vesna","Vodyanitsa"],weapons:["Beyond the Chrysalis","Hymn of the Maelstrom"],kind:"event",status:"ended",source:"Genshin Build banner history"},
      {version:"7.0",phase:"II",start:"2026-09-01T11:00:00+08:00",end:"2026-09-22T18:00:00+08:00",characters:["Flins","Ineffa"],weapons:["Bloodsoaked Ruins","Fractured Halo"],kind:"event",status:"ended",source:"Genshin Build banner history"},
      {version:"7.0",phase:"I",start:"2026-08-12T11:00:00+08:00",end:"2026-09-01T11:00:00+08:00",characters:["Odette","Arlecchino"],weapons:["Whitelake Frostfeather","Crimson Moon's Semblance"],kind:"event",status:"ended",source:"Genshin Build banner history"}
    ],
    upcoming:[{version:"7.3",phase:"I",start:"2026-12-16T11:00:00+08:00",end:"2027-01-05T18:00:00+08:00",characters:["Anastasya","Danica"],weapons:[],kind:"event",status:"announced",source:"BannerHistory"}]
  };
  function renderGenshinBanners(){
    const status=$("genshin-banner-status"),current=$("genshin-banner-current"),upcoming=$("genshin-banner-upcoming"),history=$("genshin-banner-history");
    if(!status||!current||!upcoming||!history)return;
    const zone={Asia:"Asia/Shanghai",Europe:"Europe/Berlin",America:"America/New_York"}[genshinBannerState.region];
    const fmt=v=>v?new Intl.DateTimeFormat("mn-MN",{dateStyle:"medium",timeStyle:"short",timeZone:zone}).format(new Date(v)):"Тодорхойгүй";
    const now=Date.now();
    const label=item=>item.kind==="chronicled"?"Хроник хүслийн баннер":"Дүрийн Event Wish";
    const draw=(item,badge)=>'<article class="genshin-banner-card"><div class="genshin-banner-card-top"><strong>Хувилбар '+esc(item.version)+' · '+esc(item.phase)+' үе · '+label(item)+'</strong><span class="genshin-banner-status">'+badge+'</span></div><p class="genshin-banner-dates">'+esc(fmt(item.start))+' — '+esc(fmt(item.end))+'</p><div class="genshin-banner-featured"><strong>5★ дүрүүд:</strong> '+item.characters.map(name=>'<span class="genshin-banner-chip">'+esc(name)+'</span>').join("")+'</div>'+(item.weapons.length?'<div class="genshin-banner-featured"><strong>Зэвсэг:</strong> '+item.weapons.map(name=>'<span class="genshin-banner-chip">'+esc(name)+'</span>').join("")+'</div>':'<p class="small muted">Зэвсгийн баннерын мэдээлэл эх сурвалжид баталгаажаагүй.</p>')+'<p class="small muted">Эх сурвалж: '+esc(item.source)+'</p></article>';
    const active=genshinBannerState.history.filter(x=>new Date(x.start).getTime()<=now&&new Date(x.end).getTime()>now);
    current.innerHTML='<h4>Одоогийн баннер</h4>'+(active.length?active.map(x=>draw(x,"Идэвхтэй")).join(""):'<p class="small muted">Сонгосон серверийн цагт идэвхтэй баннер олдсонгүй.</p>');
    upcoming.innerHTML='<h4>Дараагийн зарлагдсан баннер</h4>'+genshinBannerState.upcoming.map(x=>draw(x,"Албан ёсоор зарлагдсан")).join("");
    const q=($("genshin-banner-search")?.value||"").trim().toLocaleLowerCase();
    const rows=genshinBannerState.history.filter(x=>(x.version+" "+x.characters.join(" ")+" "+x.weapons.join(" ")).toLocaleLowerCase().includes(q));
    history.innerHTML=rows.map(x=>draw(x,x.status==="current"?"Одоогийн":"Дууссан")).join("")||'<p class="small muted">Тохирох баннер олдсонгүй.</p>';
    status.textContent="Шинэчилсэн: 2026-12-03 · Азийн серверийн эх огноо UTC+8 · харуулах цагийн бүс: "+genshinBannerState.region+" · архивын бичлэг: "+genshinBannerState.history.length;
  }


  const genshinTierData = [
    {name:"Mavuika",tier:"T0",role:"dps",rarity:5,cons:"C0",note:"Expert"},
    {name:"Mitya",tier:"T0",role:"dps",rarity:5,cons:"C0"},
    {name:"Sandrone",tier:"T0",role:"dps",rarity:5,cons:"C0"},
    {name:"Vesna",tier:"T0",role:"dps",rarity:5,cons:"C0"},
    {name:"Wriothesley",tier:"T0",role:"dps",rarity:5,cons:"C1"},
    {name:"Yumemizuki Mizuki",tier:"T0",role:"dps",rarity:5,cons:"C2"},
    {name:"Zibai",tier:"T0",role:"dps",rarity:5,cons:"C0"},
    {name:"Columbina",tier:"T0",role:"sub",rarity:5,cons:"C0"},
    {name:"Linnea",tier:"T0",role:"sub",rarity:5,cons:"C0"},
    {name:"Odette",tier:"T0",role:"sub",rarity:5,cons:"C0"},
    {name:"Yae Miko",tier:"T0",role:"sub",rarity:5,cons:"C1"},
    {name:"Sucrose",tier:"T0",role:"support",rarity:4,cons:"C6"},
    {name:"Vodyanitsa",tier:"T0",role:"support",rarity:5,cons:"C0"},
    {name:"Cyno",tier:"T0.5",role:"dps",rarity:5,cons:"C1"},
    {name:"Flins",tier:"T0.5",role:"dps",rarity:5,cons:"C0"},
    {name:"Nefer",tier:"T0.5",role:"dps",rarity:5,cons:"C0"},
    {name:"Skirk",tier:"T0.5",role:"dps",rarity:5,cons:"C0"},
    {name:"Traveler Cryo",tier:"T0.5",role:"dps",rarity:5,cons:"C6"},
    {name:"Varka",tier:"T0.5",role:"dps",rarity:5,cons:"C0"},
    {name:"Durin",tier:"T0.5",role:"sub",rarity:5,cons:"C0"},
    {name:"Escoffier",tier:"T0.5",role:"sub",rarity:5,cons:"C0"},
    {name:"Fischl",tier:"T0.5",role:"sub",rarity:4,cons:"C6"},
    {name:"Ineffa",tier:"T0.5",role:"sub",rarity:5,cons:"C0"},
    {name:"Alyosha",tier:"T0.5",role:"support",rarity:4,cons:"C6"},
    {name:"Chevreuse",tier:"T0.5",role:"support",rarity:4,cons:"C6"},
    {name:"Faruzan",tier:"T0.5",role:"support",rarity:4,cons:"C6"},
    {name:"Iansan",tier:"T0.5",role:"support",rarity:4,cons:"C6"},
    {name:"Lauma",tier:"T0.5",role:"support",rarity:5,cons:"C0"},
    {name:"Mona",tier:"T0.5",role:"support",rarity:5,cons:"C2"},
    {name:"Nicole",tier:"T0.5",role:"support",rarity:5,cons:"C0"},
    {name:"Prune",tier:"T0.5",role:"support",rarity:4,cons:"C6"},
    {name:"Valeriy",tier:"T0.5",role:"support",rarity:4,cons:"C6"}
  ];
  const tierRoleMn = {dps:"Талбарын гол DPS",sub:"Дэмжих довтлогч",support:"Дэмжлэг / хамгаалалт"};
  function renderGenshinTierList() {
    const grid=$("genshin-tier-results"), meta=$("genshin-tier-source");
    if(!grid||!meta)return;
    const q=($("genshin-tier-search")?.value||"").trim().toLocaleLowerCase();
    const rarity=$("genshin-tier-rarity")?.value||"";
    const role=$("genshin-tier-role")?.value||"";
    const rank=$("genshin-tier-rank")?.value||"";
    const rows=genshinTierData.filter(x=>
      (!q||x.name.toLocaleLowerCase().includes(q))&&(!rarity||String(x.rarity)===rarity)&&
      (!role||x.role===role)&&(!rank||x.tier===rank)
    );
    const tiers=["T0","T0.5","T1","T1.5"];
    meta.textContent="Prydwen · Genshin Impact 7.2 · 2026-11-24 · одоогоор "+genshinTierData.length+" дүрийн бичлэг (T0 ба T0.5); T1–T5 жагсаалтыг энэ snapshot-д оруулаагүй.";
    grid.innerHTML=tiers.map(t=>{
      const list=rows.filter(x=>x.tier===t);
      if(!list.length)return "";
      return '<section class="genshin-tier-group"><h4><span class="genshin-tier-badge">'+t+'</span> '+({T0:"Дээд түвшин", "T0.5":"Маш өндөр түвшин",T1:"Өндөр түвшин", "T1.5":"Дунджаас дээш"}[t])+'</h4><div class="genshin-tier-cards">'+list.map(x=>{
        const slug=x.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
        const imageSlug=({ "yae-miko":"yae","yumemizuki-mizuki":"mizuki","traveler-cryo":"traveler-cryo" })[slug]||slug;
        const image="/api/games/genshin/image/characters/"+encodeURIComponent(imageSlug)+"/icon";
        return '<article class="genshin-tier-card"><img src="'+esc(image)+'" alt="" loading="lazy" onerror="this.hidden=true"><div><strong>'+esc(x.name)+'</strong><span>'+x.rarity+'★ · '+esc(x.cons)+' · '+esc(tierRoleMn[x.role])+'</span></div></article>';
      }).join("")+'</div></section>';
    }).join("")||'<p class="small muted">Шүүлтүүрт тохирох дүр олдсонгүй.</p>';
  }

  async function loadGenshinCatalog() {
    const status = $("genshin-status");
    const grid = $("genshin-catalog");
    if (!status || !grid) return;
    status.textContent = "Каталог ачаалж байна…";
    grid.innerHTML = "";
    try {
      const result = await api("/api/games/genshin/catalog/" + encodeURIComponent(genshinState.type));
      genshinState.items = result.items || [];
      renderGenshinCatalog();
      status.textContent = genshinState.items.length + " бичлэг · Олон нийтийн эх сурвалж · Албан ёсны эх сурвалж биш";
    } catch (error) {
      status.textContent = "Каталог ачаалсангүй: " + error.message;
    }
  }

  function renderGenshinCatalog() {
    const grid = $("genshin-catalog");
    if (!grid) return;
    const query = $("genshin-search").value.trim().toLocaleLowerCase();
    // Exclude alternate Traveler labels and collapse duplicate upstream slugs.
    const excludedCharacterAliases = new Set(["manekin", "manekina"]);
    const uniqueItems = [...new Set(genshinState.items.map(item => String(item).trim()).filter(Boolean))]
      .filter(item => genshinState.type !== "characters" || !excludedCharacterAliases.has(item.toLocaleLowerCase()));
    const filtered = uniqueItems.filter(item => item.toLocaleLowerCase().includes(query));
    const typeLabels = {characters:"Дүрүүд",weapons:"Зэвсэг",artifacts:"Артефактын багц",materials:"Материал",enemies:"Дайснууд",banners:"Баннер"};
    const typeMarks = {characters:"✦",weapons:"⚔",artifacts:"◇",materials:"✧",enemies:"⚑"};
    // Mongolian display names for frequently shown character entries.
    // Keep the canonical English name in the secondary line for searchability.
    const characterNamesMn = {
      "aether":"Эфир", "lumine":"Люмин", "aino":"Айно", "albedo":"Альбедо",
      "alhaitham":"Аль-Хайтам", "aloy":"Элой", "alyosha":"Алёша",
      "amber":"Эмбер", "arataki-itto":"Аратаки Итто", "arlecchino":"Арлекино"
    };
    const imageTypes = {
      characters: ["icon-big", "icon", "portrait", "card"],
      weapons: ["icon"],
      artifacts: ["flower", "plume", "sands", "goblet", "circlet", "icon"],
      materials: ["icon"],
      enemies: ["icon"]
    };
    // Display names and catalogue slugs do not always match the upstream image folder IDs.
    const characterImageAliases = {
      "raiden-shogun": "raiden",
      "sangonomiya-kokomi": "kokomi",
      "kaedehara-kazuha": "kazuha",
      "kamisato-ayaka": "ayaka",
      "kamisato-ayato": "ayato",
      "kujou-sara": "sara",
      "aether": "traveler-anemo",
      "lumine": "traveler-anemo"
    };
    const characterImageTypes = slug => {
      if (slug === "aether") return ["icon-big-aether", "icon-big", "portraitm", "portrait", "card"];
      if (slug === "lumine") return ["icon-big-lumine", "icon-big", "portraitf", "portrait", "card"];
      return imageTypes.characters;
    };
    grid.innerHTML = filtered.map(slug => {
      const canonicalTitle = slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      const title = genshinState.type === "characters"
        ? (characterNamesMn[slug] || translateGenshinText(canonicalTitle))
        : translateGenshinText(canonicalTitle);
      const imageSlug = genshinState.type === "characters" ? (characterImageAliases[slug] || slug) : slug;
      const candidates = (genshinState.type === "characters" ? characterImageTypes(slug) : (imageTypes[genshinState.type] || ["icon"])).map(imageType =>
        "/api/games/genshin/image/" + encodeURIComponent(genshinState.type) + "/" +
        encodeURIComponent(imageSlug) + "/" + imageType
      );
      return `<article class="genshin-card">
        <div class="genshin-card-art genshin-art-${esc(genshinState.type)}">
          <span class="genshin-card-fallback">${typeMarks[genshinState.type] || "✦"}</span>
          <img class="genshin-card-image" src="${esc(candidates[0])}"
            data-image-candidates="${esc(JSON.stringify(candidates))}"
            alt="${esc(title)}" loading="lazy" referrerpolicy="no-referrer">
        </div>
        <div class="genshin-card-body">
          <span class="genshin-card-type">${esc(typeLabels[genshinState.type] || "Genshin Impact")}</span>
          <h3>${esc(title)}</h3>
          <p>${esc(genshinState.type === "characters" ? canonicalTitle : slug)}</p>
          <button class="btn secondary sm" type="button" data-genshin-slug="${esc(slug)}">Мэдээлэл харах <span aria-hidden="true">→</span></button>
        </div>
      </article>`;
    }).join("") || '<div class="empty-box">Хайлтад тохирох мэдээлэл олдсонгүй.</div>';
    grid.querySelectorAll(".genshin-card-image").forEach(img => {
      let candidates = [];
      try { candidates = JSON.parse(img.dataset.imageCandidates || "[]"); } catch { candidates = []; }
      let next = 1;
      img.addEventListener("error", () => {
        if (next < candidates.length) {
          img.src = candidates[next++];
          return;
        }
        // Keep the card art frame consistent when every upstream image is unavailable.
        img.hidden = true;
        img.setAttribute("aria-hidden", "true");
      });
    });
  }

  const genshinFieldLabels = {
    name:"Нэр",title:"Цол",description:"Тайлбар",element:"Элемент",vision:"Элемент",weapon:"Зэвсэг",
    weaponType:"Зэвсгийн төрөл",weapon_type:"Зэвсгийн төрөл",rarity:"Одны зэрэг",region:"Бүс нутаг",
    nation:"Улс",affiliation:"Харьяалал",birthday:"Төрсөн өдөр",constellation:"Орд",
    constellationName:"Ордны нэр",substat:"Өсөлтийн үзүүлэлт",substatText:"Өсөлтийн үзүүлэлт",
    association:"Харьяалал",associationType:"Харьяаллын төрөл",bodyType:"Биеийн төрөл",gender:"Хүйс",
    qualityType:"Ховор чанар",elementType:"Элемент",elementText:"Элементийн нэр",weaponText:"Зэвсэг",
    cv:"Дуу оруулагчид",costs:"Өсөлтийн материал",ascension:"Өсөлт",passive:"Идэвхгүй чадвар",
    effect:"Үр нөлөө",setBonus:"Багцын бонус",location:"Байршил",source:"Эх сурвалж",
    monsterType:"Мангасын төрөл",enemyType:"Дайсны төрөл",categoryType:"Ангиллын код",family:"Дайсны бүлэг",faction:"Бүлэглэл",resistance:"Элементийн эсэргүүцэл",weakness:"Сул тал",drops:"Унах зүйлс",
    categoryText:"Ангилал",specialNames:"Тусгай нэршил",investigation:"Судалгааны мэдээлэл",
    codexSubtype:"Ангиллын дэд төрөл",monsterType:"Мангасын төрөл",enemyType:"Дайсны төрөл",rewardPreview:"Унах боломжтой шагнал",
    rewardPreview:"Унах боломжтой шагнал",reward:"Шагнал",drops:"Унах зүйлс",
    nameCard:"Нэрийн карт",type:"Төрөл",subType:"Дэд төрөл",descriptionText:"Тайлбар",
    hp:"Эрүүл мэнд",attack:"Довтолгоо",defense:"Хамгаалалт",resistance:"Эсэргүүцэл",
    count:"Тоо хэмжээ",id:"Дугаар"
  };
  const genshinValueLabels = {
    MALE:"Эрэгтэй",FEMALE:"Эмэгтэй",BOY:"Хүү",GIRL:"Охин",LADY:"Эмэгтэй",MALE_ADULT:"Насанд хүрсэн эрэгтэй",
    FEMALE_ADULT:"Насанд хүрсэн эмэгтэй",WEAPON_SWORD_ONE_HAND:"Нэг гарт сэлэм",
    WEAPON_CLAYMORE:"Хүнд сэлэм",WEAPON_BOW:"Нум",WEAPON_POLE:"Жад",WEAPON_CATALYST:"Катализатор",
    ELEMENT_NONE:"Элементгүй",ELEMENT_FIRE:"Пиро",ELEMENT_WATER:"Гидро",ELEMENT_ICE:"Крио",
    ELEMENT_ELEC:"Электро",ELEMENT_WIND:"Анемо",ELEMENT_ROCK:"Гео",ELEMENT_GRASS:"Дендро",
    QUALITY_ORANGE:"5 од",QUALITY_PURPLE:"4 од",FIGHT_PROP_ATTACK_PERCENT:"Довтолгоо (%)",
    ASSOC_MAINACTOR:"Гол дүр",ASSOC_MONDSTADT:"Мондштадт",ASSOC_LIYUE:"Ли Юэ",ASSOC_INAZUMA:"Иназүма",
    MONSTER_ORDINARY:"Энгийн мангас",MONSTER_BOSS:"Босс мангас",COMMON:"Энгийн",
    ELITE:"Элит",BOSS:"Босс",EASY:"Хялбар",NORMAL:"Дунд",HARD:"Хэцүү",
    CODEX_SUBTYPE_HUMAN:"Хүн төрөлхтөн",OTHER_HUMAN_FACTIONS:"Бусад хүний бүлэглэл",
    MONSTER_TYPE:"Мангасын төрөл",ENEMY:"Дайсан",HUMAN:"Хүн",NONE:"Байхгүй",
    CODEX_SUBTYPE_ABYSS:"Ангалын мангас",CODEX_SUBTYPE_HUMAN:"Хүн төрөлхтөн",CODEX_SUBTYPE_AUTOMATON:"Автомат төхөөрөмж",CODEX_SUBTYPE_MYSTICAL_BEAST:"Домгийн араатан",CODEX_SUBTYPE_ELEMENTAL_LIFEFORM:"Элементийн амьд биет",CODEX_SUBTYPE_OTHER:"Бусад төрөл",
    MONSTER_BOSS:"Босс мангас",MONSTER_ORDINARY:"Энгийн мангас",MONSTER_ELITE:"Элит мангас",
    ANEMO:"Анемо",GEO:"Гео",ELECTRO:"Электро",DENDRO:"Дендро",HYDRO:"Гидро",PYRO:"Пиро",CRYO:"Крио"
  };
  const genshinLabel = key => genshinFieldLabels[key] || key.replace(/([A-Z])/g," $1").replace(/_/g," ").replace(/^./,c=>c.toUpperCase());
  const genshinPretty = value => {
    if (value === null || value === undefined || value === "") return "Мэдээлэл алга";
    if (typeof value === "string") {
      if (genshinValueLabels[value]) return genshinValueLabels[value];
      if (/^[A-Z][A-Z0-9_]+$/.test(value)) return value.split("_").map(part => ({CODEX:"Ангилал",SUBTYPE:"дэд төрөл",ABYSS:"Ангал",HUMAN:"Хүн",AUTOMATON:"Автомат",MYSTICAL:"Домгийн",BEAST:"араатан",ELEMENTAL:"Элементийн",LIFEFORM:"амьд биет",OTHER:"бусад",MONSTER:"мангас",ORDINARY:"энгийн",ELITE:"элит",BOSS:"босс"}[part] || part.toLowerCase())).join(" ");
      return value;
    }
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    return "";
  };
  function genshinObjectRows(value) {
    if (Array.isArray(value)) return value.map(item => {
      if (!item || typeof item !== "object") return '<li>'+esc(genshinPretty(item))+'</li>';
      const parts = Object.entries(item).filter(([k])=>!/(id|icon|image|url|filename)/i.test(k))
        .map(([k,v])=>'<span><b>'+esc(genshinLabel(k))+':</b> '+esc(genshinPretty(v))+'</span>');
      return '<li class="genshin-material-row">'+parts.join(" · ")+'</li>';
    }).join("");
    if (value && typeof value === "object") return Object.entries(value)
      .filter(([k])=>!/(id|icon|image|url|filename)/i.test(k))
      .map(([k,v])=>'<div class="genshin-detail-field"><span>'+esc(genshinLabel(k))+'</span><strong>'+esc(genshinPretty(v) || (Array.isArray(v)?"":JSON.stringify(v)))+'</strong></div>').join("");
    return '<li>'+esc(genshinPretty(value))+'</li>';
  }
  // Curated team presets; these are recommendations, not API-verified rankings.
  const genshinTeamSuggestions = {
    "alhaitham":["Quickbloom",["nahida","xingqiu","kuki-shinobu"],"Дендро + Гидро + Электро урвал нь талбайн гэмтлийг тогтвортой дэмжинэ."],
    "hu-tao":["Vaporize",["xingqiu","yelan","zhongli"],"Давхар Гидро Ууршилтыг тогтвортой өгч, Zhongli хамгаална."],
    "neuvillette":["Hypercarry",["furina","kazuha","baizhu"],"Furina өсгөлт, Kazuha элементийн дэмжлэг, Baizhu эдгэрэлт өгнө."],
    "arlecchino":["Vaporize",["xingqiu","bennett","kazuha"],"Гидро Ууршилт, Bennett-ийн өсгөлт, Kazuha-ийн бүлэглэлт."],
    "raiden-shogun":["Raiden National",["xiangling","xingqiu","bennett"],"Энерги, Ууршилт болон Bennett-ийн өсгөлтийг хослуулна."],
    "raiden":["Raiden National",["xiangling","xingqiu","bennett"],"Энерги, Ууршилт болон Bennett-ийн өсгөлтийг хослуулна."],
    "navia":["Geo / Crystallize",["furina","bennett","zhongli"],"Кристалл урвал болон Geo хамгаалалтыг ашиглана."],
    "nilou":["Bloom",["nahida","sangonomiya-kokomi","dendro-traveler"],"Nilou-ийн Цэцэглэлтийн урвалыг Дендро, Гидро дүрүүдээр идэвхжүүлнэ."],
    "ganyu":["Melt",["xiangling","bennett","zhongli"],"Пиро Melt урвал үүсгэж, Zhongli хамгаалалт өгнө."],
    "xiao":["Anemo Hypercarry",["faruzan","bennett","zhongli"],"Faruzan Анемо гэмтлийг, Bennett довтолгоог өсгөнө."],
    "clorinde":["Aggravate",["nahida","fischl","zhongli"],"Дендро + Электро нь Хурцатгах урвалыг тогтвортой үүсгэнэ."],
    "wriothesley":["Freeze",["furina","shenhe","charlotte"],"Гидро-Крио хөлдөөх урвал болон Крио өсгөлт."],
    "tartaglia":["International",["xiangling","bennett","kazuha"],"Гидро-Пиро Ууршилт, Bennett-ийн өсгөлт, Kazuha-ийн бүлэглэлт."],
    "childe":["International",["xiangling","bennett","kazuha"],"Гидро-Пиро Ууршилт, Bennett-ийн өсгөлт, Kazuha-ийн бүлэглэлт."],
    "wanderer":["Anemo Hypercarry",["faruzan","bennett","zhongli"],"Faruzan Анемо гэмтлийг өсгөж, Zhongli хамгаална."],
    "kamisato-ayaka":["Freeze",["furina","shenhe","sangonomiya-kokomi"],"Гидро-Крио хөлдөөх урвал болон Shenhe-ийн дэмжлэг."],
    "ayaka":["Freeze",["furina","shenhe","sangonomiya-kokomi"],"Гидро-Крио хөлдөөх урвал болон Shenhe-ийн дэмжлэг."],
    "kamisato-ayato":["Hyperbloom",["nahida","kuki-shinobu","kazuha"],"Гидро + Дендро + Электро урвалыг ашиглана."],
    "yoimiya":["Vaporize",["xingqiu","yelan","zhongli"],"Гидро дүрүүд Ууршилтыг дэмжиж, Zhongli хамгаална."],
    "arataki-itto":["Mono Geo",["gorou","albedo","zhongli"],"Gorou Geo багийг өсгөж, Albedo нэмэлт гэмтэл өгнө."],
    "itto":["Mono Geo",["gorou","albedo","zhongli"],"Gorou Geo багийг өсгөж, Albedo нэмэлт гэмтэл өгнө."],
    "nahida":["Quickbloom",["xingqiu","kuki-shinobu","alhaitham"],"Дендро + Гидро + Электро урвалуудыг хослуулна."],
    "furina":["Neuvillette Core",["neuvillette","kazuha","baizhu"],"Neuvillette үндсэн гэмтэл, Kazuha өсгөлт, Baizhu эдгэрэлт өгнө."],
    "bennett":["Raiden National",["raiden-shogun","xiangling","xingqiu"],"Bennett-ийн өсгөлт, эдгэрэлт National багийг дэмжинэ."],
    "xiangling":["International",["tartaglia","bennett","kazuha"],"Гидро-Пиро Ууршилтын үндсэн баг."],
    "xingqiu":["National",["xiangling","bennett","raiden-shogun"],"Гидро хэрэглээ нь Пиро Ууршилтыг тогтвортой болгоно."],
    "fischl":["Aggravate",["nahida","clorinde","zhongli"],"Электро-Дендро Quicken урвал Fischl-ийн гаднах гэмтлийг ашиглана."],
    "kuki-shinobu":["Hyperbloom",["nahida","xingqiu","alhaitham"],"Kuki-ийн Электро Дендро цөмийг Hyperbloom болгохын зэрэгцээ эдгээнэ."],
    "chasca":["Elemental Mix",["furina","bennett","ororon"],"Олон элементийн дэмжлэг Chasca-ийн механиктай нийцнэ."]
  };
  function renderGenshinTeam(slug) {
    const preset = genshinTeamSuggestions[slug];
    if (!preset) return '<section class="genshin-detail-section"><h4>Таарах баг</h4><p class="small muted">Энэ дүрд тохирох багийн санал одоогоор бэлтгэгдээгүй байна. Баталгаагүй багийг автоматаар зохиож харуулахгүй.</p></section>';
    const title = value => String(value).split("-").map(x => x.charAt(0).toUpperCase()+x.slice(1)).join(" ");
    const cards = [slug,...preset[1]].map((member,i) => {
      const name = title(member);
      const src = "/api/games/genshin/image/characters/"+encodeURIComponent(member)+"/icon";
      return '<div class="genshin-team-member"><img src="'+esc(src)+'" alt="'+esc(name)+'" loading="lazy"><strong>'+esc(name)+'</strong><span>'+(i===0?"Сонгосон дүр":"Багийн гишүүн")+'</span></div>';
    }).join("");
    return '<section class="genshin-detail-section genshin-team-section"><h4>Таарах баг · '+esc(preset[0])+'</h4><p class="small muted">'+esc(preset[2])+'</p><div class="genshin-team-grid">'+cards+'</div><p class="small muted">Санал болгосон хувилбар. Зэвсэг, artifact, constellation болон тоглох хэв маягаас хамаарч өөрчилж болно.</p></section>';
  }

  const genshinTextTranslations = [
    ["A Teaspoon of Transcendence", "Дээдэд хүрэх цайны халбага"],
    ["ATK is increased by 28%. Additionally, each time the equipping character hits an opponent with their Charged Attack, they attain \"Transcendence\" for a short time: their Stellar-Conduct and Stellar Swirl reaction DMG is increased by 16% for 5s. This effect can stack once every 0.2s, max 3 stacks.", "Довтолгоо 28%-иар нэмэгдэнэ. Мөн зэвсэг эзэмшсэн дүр Цэнэглэсэн довтолгоогоор өрсөлдөгчийг онох бүрд богино хугацаанд “Трансценденц” төлөвт орно. Энэ үед Оддын дамжуулалт болон Оддын хуйлрал урвалын гэмтэл 5 секундын турш 16%-иар нэмэгдэнэ. Энэ нөлөө 0.2 секунд тутамд нэг удаа давхарлаж, дээд тал нь 3 давхаргатай байна."],
    ["ATK is increased by 35%. Additionally, each time the equipping character hits an opponent with their Charged Attack, they attain \"Transcendence\" for a short time: their Stellar-Conduct and Stellar Swirl reaction DMG is increased by 20% for 5s. This effect can stack once every 0.2s, max 3 stacks.", "Довтолгоо 35%-иар нэмэгдэнэ. Мөн зэвсэг эзэмшсэн дүр Цэнэглэсэн довтолгоогоор өрсөлдөгчийг онох бүрд богино хугацаанд “Трансценденц” төлөвт орно. Энэ үед Оддын дамжуулалт болон Оддын хуйлрал урвалын гэмтэл 5 секундын турш 20%-иар нэмэгдэнэ. Энэ нөлөө 0.2 секунд тутамд нэг удаа давхарлаж, дээд тал нь 3 давхаргатай байна."],
    ["ATK is increased by 42%. Additionally, each time the equipping character hits an opponent with their Charged Attack, they attain \"Transcendence\" for a short time: their Stellar-Conduct and Stellar Swirl reaction DMG is increased by 24% for 5s. This effect can stack once every 0.2s, max 3 stacks.", "Довтолгоо 42%-иар нэмэгдэнэ. Мөн зэвсэг эзэмшсэн дүр Цэнэглэсэн довтолгоогоор өрсөлдөгчийг онох бүрд богино хугацаанд “Трансценденц” төлөвт орно. Энэ үед Оддын дамжуулалт болон Оддын хуйлрал урвалын гэмтэл 5 секундын турш 24%-иар нэмэгдэнэ. Энэ нөлөө 0.2 секунд тутамд нэг удаа давхарлаж, дээд тал нь 3 давхаргатай байна."],
    ["ATK is increased by 49%. Additionally, each time the equipping character hits an opponent with their Charged Attack, they attain \"Transcendence\" for a short time: their Stellar-Conduct and Stellar Swirl reaction DMG is increased by 28% for 5s. This effect can stack once every 0.2s, max 3 stacks.", "Довтолгоо 49%-иар нэмэгдэнэ. Мөн зэвсэг эзэмшсэн дүр Цэнэглэсэн довтолгоогоор өрсөлдөгчийг онох бүрд богино хугацаанд “Трансценденц” төлөвт орно. Энэ үед Оддын дамжуулалт болон Оддын хуйлрал урвалын гэмтэл 5 секундын турш 28%-иар нэмэгдэнэ. Энэ нөлөө 0.2 секунд тутамд нэг удаа давхарлаж, дээд тал нь 3 давхаргатай байна."],
    ["ATK is increased by 56%. Additionally, each time the equipping character hits an opponent with their Charged Attack, they attain \"Transcendence\" for a short time: their Stellar-Conduct and Stellar Swirl reaction DMG is increased by 32% for 5s. This effect can stack once every 0.2s, max 3 stacks.", "Довтолгоо 56%-иар нэмэгдэнэ. Мөн зэвсэг эзэмшсэн дүр Цэнэглэсэн довтолгоогоор өрсөлдөгчийг онох бүрд богино хугацаанд “Трансценденц” төлөвт орно. Энэ үед Оддын дамжуулалт болон Оддын хуйлрал урвалын гэмтэл 5 секундын турш 32%-иар нэмэгдэнэ. Энэ нөлөө 0.2 секунд тутамд нэг удаа давхарлаж, дээд тал нь 3 давхаргатай байна."],
    ["An object of fantasy with countless definitions amidst an endless sea of stories. On the grand scale of the universe or the realm of dreams, there is no real difference between the holy sword of the brave warrior and the princess's teaspoon, or between the ice-cold clockspring and the key that will unlock the gates of transcendence...", "Төгсгөлгүй түүхийн далай дундах тоо томшгүй олон утга агуулсан уран сэтгэмжийн бүтээл. Орчлон ертөнцийн уудамд ч, зүүд мөрөөдлийн ертөнцөд ч зоригт дайчны ариун сэлэм, гүнжийн цайны халбага хоёрын хооронд, мөн мөсөн хүйтэн цагийн пүрш ба дээдэд хүрэх хаалгыг нээх түлхүүр хоёрын хооронд үнэндээ ялгаа үгүй..."],
    ["A Teaspoon of Transcendence", "Трансценденцийн цайны халбага"],
    ["ATK is increased by 28%.\nAdditionally, each time the equipping character hits an opponent with their Charged Attack, they attain \\"Transcendence\\" for a short time: their Stellar-Conduct and Stellar Swirl reaction DMG is increased by 16% for 5s. This effect can stack once every 0.2s, max 3 stacks.", "Довтолгооны хүч 28%-иар нэмэгдэнэ. Нэмж хэлэхэд, зэвсэг эзэмшсэн дүр цэнэглэсэн довтолгоогоор дайсанд онох бүрд богино хугацаанд \\"Трансценденц\\" төлөвт орно. Энэ үед Оддын дамжуулалт болон Оддын хуйлрал урвалын гэмтэл 5 секундийн турш 16%-иар нэмэгдэнэ. Уг нөлөө 0.2 секунд тутамд нэг давхарга үүсгэж, дээд тал нь 3 давхаргатай байна."],
    ["ATK is increased by 28%.", "Довтолгооны хүч 28%-иар нэмэгдэнэ."],
    ["Additionally, each time the equipping character hits an opponent with their Charged Attack, they attain \\"Transcendence\\" for a short time:", "Нэмж хэлэхэд, зэвсэг эзэмшсэн дүр цэнэглэсэн довтолгоогоор дайсанд онох бүрд богино хугацаанд \\"Трансценденц\\" төлөвт орно:"],
    ["their Stellar-Conduct and Stellar Swirl reaction DMG is increased by 16% for 5s.", "Энэ үед Оддын дамжуулалт болон Оддын хуйлрал урвалын гэмтэл 5 секундийн турш 16%-иар нэмэгдэнэ."],
    ["This effect can stack once every 0.2s, max 3 stacks.", "Уг нөлөө 0.2 секунд тутамд нэг давхарга үүсгэж, дээд тал нь 3 давхаргатай байна."],
    ["An object of fantasy with countless definitions amidst an endless sea of stories. On the grand scale of the universe or the realm of dreams, there is no real difference between the holy sword of the brave warrior and the princess's teaspoon, or between the ice-cold lockpicking and the key that will unlock the gates of transcendence...", "Эцэс төгсгөлгүй түүхийн далайд тоо томшгүй утга агуулсан уран сэтгэмжийн бүтээл. Орчлон ертөнцийн уудамд ч, зүүд мөрөөдлийн ертөнцөд ч зоригт дайчны ариун сэлэм, гүнжийн цайны халбага хоёрын хооронд; мөн мөсөн мэт хүйтэн цоож тайлах хэрэгсэл, дээдийн дээдэд хүрэх хаалгыг нээх түлхүүр хоёрын хооронд үнэндээ ялгаа үгүй..."],
    ["An object of fantasy with countless definitions amidst an endless sea of stories.", "Төгсгөлгүй олон түүхийн дунд тоо томшгүй утга агуулсан уран сэтгэмжийн нэгэн бүтээл."],
    ["On the grand scale of the universe or the realm of dreams,", "Орчлон ертөнцийн уудамд ч, зүүд мөрөөдлийн ертөнцөд ч,"],
    ["there is no real difference between the holy sword of the brave warrior and the princess's teaspoon,", "зоригт дайчны ариун сэлэм ба гүнжийн цайны халбаганы хооронд үнэндээ ялгаа үгүй,"],
    ["or between the ice-cold clockspring and the key that will unlock the gates of transcendence...", "мөн мөсөн хүйтэн цагийн механизм ба дээдийн дээдэд хүрэх хаалгыг нээх түлхүүрийн хооронд ч ялгаа үгүй..."],
    ["ice-cold clockspring", "мөсөн хүйтэн цагийн механизм"],
    ["the key that will unlock the gates of transcendence", "дээдийн дээдэд хүрэх хаалгыг нээх түлхүүр"],
    ["A Teaspoon of Transcendence", "Дээдийн дээдийн цайны халбага"],
    ["White Fairy's Queening", "Цагаан дагинын хатан"],
    ["The following effect will trigger every 10s:", "Дараах идэвх 10 секунд тутамд нэг удаа идэвхжинэ:"],
    ["The equipping character will gain", "Зэвсэг эзэмшсэн дүр дараах нэмэгдлийг авна:"],
    ["for each point of Elemental Mastery they possess", "эзэмшиж буй Элементийн мэдлэгийн оноо тус бүрээр"],
    ["with nearby party members gaining", "ойролцоох багийн гишүүд"],
    ["for the same duration.", "мөн адил хугацаанд хүртэнэ."],
    ["Multiple instances of this weapon", "Энэ зэвсгийг хэд хэдээр нь ашиглавал"],
    ["can allow this buff to stack.", "уг нэмэгдэл давхарлаж болно."],
    ["This effect will still trigger even if the character is not on the field.", "Дүр талбай дээр байхгүй байсан ч энэ идэвх ажиллана."],
    ["An object of fantasy with countless definitions amidst an endless sea of stories. On the grand scale of the universe or the realm of dreams, there is no real difference between the holy sword of the brave warrior and the princess's teaspoon, or between the ice-cold lockpicking and the key that will unlock the gates of transcendence...", "Төгсгөлгүй олон түүхийн дунд тоо томшгүй утга агуулсан уран сэтгэмжийн нэгэн бүтээл. Орчлон ертөнцийн уудамд ч, зүүд мөрөөдлийн ертөнцөд ч зоригт дайчны ариун сэлэм ба гүнжийн цайны халбаганы хооронд, мөн мөсөн хүйтэн цоож тайлах хэрэгсэл ба мөнхийн хаалгыг нээх түлхүүрийн хооронд үнэндээ ялгаа үгүй..."],
    ["The following effect will trigger every 10s:", "Дараах идэвх 10 секунд тутамд нэг удаа идэвхжинэ:"],
    ["The equipping character will gain 0.036% Energy Recharge for each point of Elemental Mastery they possess for 12s, with nearby party members gaining 30% of this buff for the same duration.", "Зэвсэг эзэмшсэн дүр Элементийн мэдлэгийн оноо бүрд 0.036% Эрчим хүч нөхөн сэргээх үзүүлэлт авч, энэ нөлөө 12 секунд үргэлжилнэ. Ойролцоох багийн бусад дүр уг нэмэгдлийн 30%-тай тэнцэх ашиг хүртэнэ."],
    ["Multiple instances of this weapon can allow this buff to stack.", "Энэ зэвсгийг хэд хэдээр нь ашигласан тохиолдолд уг нэмэгдэл давхарлаж болно."],
    ["This effect will still trigger even if the character is not on the field.", "Зэвсэг эзэмшсэн дүр талбай дээр байхгүй байсан ч энэ идэвх ажиллана."],
    ["Increases", "Нэмэгдүүлнэ"], ["increases", "нэмэгдүүлнэ"], ["Increase", "Нэмэгдүүлэх"], ["increased", "нэмэгдсэн"],
    ["Decreases", "Бууруулна"], ["decreases", "бууруулна"], ["for each", "тус бүрд"], ["for every", "бүр тутамд"],
    ["When the character", "Дүр"], ["When the wielder", "Зэвсэг эзэмшигч"], ["When an Elemental Skill hits", "Элементийн ур чадвар дайсанд онох үед"],
    ["When an Elemental Burst is used", "Элементийн тэсрэлт ашиглах үед"], ["After using an Elemental Skill", "Элементийн ур чадвар ашигласны дараа"],
    ["After triggering an Elemental Reaction", "Элементийн урвал үүсгэсний дараа"], ["On hit", "Оносон үед"], ["Upon hit", "Оносон үед"],
    ["for 6s", "6 секундийн турш"], ["for 8s", "8 секундийн турш"], ["for 10s", "10 секундийн турш"],
    ["for 12s", "12 секундийн турш"], ["for 15s", "15 секундийн турш"], ["for 20s", "20 секундийн турш"],
    ["This effect can be triggered once every", "Энэ нөлөө дараах хугацаанд нэг удаа идэвхжинэ:"],
    ["This effect can only occur once every", "Энэ нөлөө дараах хугацаанд зөвхөн нэг удаа үүснэ:"],
    ["This effect can stack", "Энэ нөлөө давхарлаж болно"], ["This effect cannot stack", "Энэ нөлөө давхарлахгүй"],
    ["The effect will be triggered", "Уг нөлөө идэвхжинэ"], ["nearby party members", "ойролцоох багийн гишүүд"],
    ["all party members", "багийн бүх гишүүн"], ["the active character", "талбай дээрх дүр"],
    ["the equipping character", "зэвсэг эзэмшсэн дүр"], ["Elemental Skill DMG", "Элементийн ур чадварын гэмтэл"],
    ["Elemental Burst DMG", "Элементийн тэсрэлтийн гэмтэл"], ["Normal Attack DMG", "Энгийн довтолгооны гэмтэл"],
    ["Charged Attack DMG", "Цэнэглэсэн довтолгооны гэмтэл"], ["Physical DMG", "Биеийн гэмтэл"],
    ["all Elemental DMG", "бүх элементийн гэмтэл"], ["Shield Strength", "Бамбайн бат бөх чанар"],
    ["Movement SPD", "Хөдөлгөөний хурд"], ["Attack SPD", "Довтолгооны хурд"],
    ["Critical Rate", "Шүүмжит цохилтын магадлал"], ["Critical DMG", "Шүүмжит цохилтын гэмтэл"],
    ["Energy Recharge", "Эрчим хүч нөхөн сэргээх"], ["Elemental Mastery", "Элементийн мэдлэг"],
    ["Sword", "Сэлэм"], ["Claymore", "Хүнд сэлэм"], ["Bow", "Нум"], ["Polearm", "Жад"], ["Catalyst", "Катализатор"],
    ["White Fairy's Queening", "Цагаан дагинын хатан (White Fairy's Queening)"],
    ["Base ATK", "Суурь довтолгоо"], ["ATK", "Довтолгоо"], ["HP", "Эрүүл мэнд"], ["DEF", "Хамгаалалт"],
    ["Elemental DMG Bonus", "Элементийн гэмтлийн нэмэгдэл"], ["CRIT Rate", "Шүүмжит цохилтын магадлал"], ["CRIT DMG", "Шүүмжит цохилтын гэмтэл"],
    ["Normal Attack", "Энгийн довтолгоо"], ["Charged Attack", "Цэнэглэсэн довтолгоо"], ["Plunging Attack", "Уналтын довтолгоо"],
    ["Mondstadt", "Мондштадт"], ["Liyue", "Ли Юэ"], ["Inazuma", "Иназүма"], ["Sumeru", "Сумеру"], ["Fontaine", "Фонтейн"], ["Natlan", "Натлан"],
    ["Hilichurl", "Хиличурл"],
    ["Samachurl", "Самачурл"],
    ["Mitachurl", "Митачурл"],
    ["Lawachurl", "Лавачурл"],
    ["Abyss Mage", "Ангалын шидтэн"],
    ["Abyss Herald", "Ангалын элч"],
    ["Abyss Lector", "Ангалын номлогч"],
    ["Ruin Guard", "Эртний балгасын хамгаалагч"],
    ["Ruin Hunter", "Эртний балгасын ангууч"],
    ["Ruin Grader", "Эртний балгасын аварга"],
    ["Ruin Drake", "Эртний балгасын луу"],
    ["Ruin Serpent", "Эртний балгасын могой"],
    ["Fatui Skirmisher", "Фатуйн дайчин"],
    ["Fatui Agent", "Фатуйн туршуул"],
    ["Fatui Cicin Mage", "Фатуйн Цицин шидтэн"],
    ["Mirror Maiden", "Толин охин"],
    ["Treasure Hoarder", "Эрдэнэсийн дээрэмчин"],
    ["Eremite", "Цөлийн хөлсний дайчин"],
    ["Nobushi", "Нобүши"],
    ["Kairagi", "Кайраги"],
    ["Thunderhelm Lawachurl", "Аянгын дуулгат Лавачурл"],
    ["Geovishap", "Геовишап"],
    ["Primal Geovishap", "Эртний Геовишап"],
    ["Bathysmal Vishap", "Далайн гүний Вишап"],
    ["Whopperflower", "Whopperflower"],
    ["Cryo Whopperflower", "Крио Whopperflower"],
    ["Pyro Whopperflower", "Пиро Whopperflower"],
    ["Electro Cicin", "Электро Цицин"],
    ["Cryo Cicin", "Крио Цицин"],
    ["Hydro Mimic", "Гидро дуураймал амьтан"],
    ["Oceanid", "Далайн сүнс (Oceanid)"],
    ["Regisvine", "Регисвайн"],
    ["Hypostasis", "Гипостаз"],
    ["Anemo Hypostasis", "Анемо гипостаз"],
    ["Geo Hypostasis", "Гео гипостаз"],
    ["Electro Hypostasis", "Электро гипостаз"],
    ["Cryo Regisvine", "Крио Регисвайн"],
    ["Pyro Regisvine", "Пиро Регисвайн"],
    ["Primo Geovishap", "Анхдагч Геовишап"],
    ["Maguu Kenki", "Магүү Кэнки"],
    ["Perpetual Mechanical Array", "Мөнхийн механик байгууламж"],
    ["Golden Wolflord", "Алтан чонын эзэн"],
    ["Rifthound", "Орон зайн ангууч"],
    ["Rifthound Whelp", "Орон зайн ангуучийн гөлөг"],
    ["Thunder Manifestation", "Аянгын биелэл"],
    ["Bathysmal Vishap Herd", "Далайн гүний Вишапын сүрэг"],
    ["Jadeplume Terrorshroom", "Хаш өдөт аймшигт мөөг"],
    ["Aeonblight Drake", "Эриний сүйрлийн луу"],
    ["Setekh Wenut", "Сетех Венут"],
    ["Consecrated Beast", "Ариуссан араатан"],
    ["Eremite Floral Ring-Dancer", "Цэцгэн цагирагт бүжигчин"],
    ["Fontemer Aberrant", "Фонтейний ер бусын амьтан"],
    ["Clockwork Meka", "Цагт механизмт Мека"],
    ["Fatui Operative", "Фатуйн тусгай ажилтан"],
    ["Legatus Golem", "Легатус Голем"],
    ["Local Legend", "Нутгийн домог"],
    ["Weekly Boss", "Долоо хоногийн босс"],
    ["Normal Boss", "Энгийн босс"],
    ["Common Enemy", "Энгийн дайсан"],
    ["Elite Enemy", "Элит дайсан"],
    ["Boss Enemy", "Босс дайсан"],
    ["Monster", "Мангас"],
    ["Automaton", "Автомат төхөөрөмж"],
    ["Mystical Beast", "Домгийн араатан"],
    ["Elemental Lifeform", "Элементийн амьд биет"],
    ["Human Faction", "Хүний бүлэглэл"],
    ["Drops", "Унах зүйлс"],
    ["Drop", "Унах зүйл"],
    ["Reward", "Шагнал"],
    ["Rewards", "Шагналууд"],
    ["Resistance", "Эсэргүүцэл"],
    ["Resistances", "Эсэргүүцлүүд"],
    ["Weakness", "Сул тал"],
    ["Weaknesses", "Сул талууд"],
    ["Location", "Байршил"],
    ["Locations", "Байршлууд"],
    ["Found in", "Олдох газар"],
    ["Found at", "Олдох байршил"],
    ["Defeated for", "Ялсны шагнал"],
    ["Mora ×", "Мора ×"],
    ["HP", "Эрүүл мэнд"],
    ["ATK", "Довтолгоо"],
    ["DEF", "Хамгаалалт"],
    ["Character Ascension Materials", "Дүрийн өсөлтийн материал"],
    ["Weapon Ascension Materials", "Зэвсгийн өсөлтийн материал"],
    ["Talent Level-Up Materials", "Авьяасын түвшин ахиулах материал"],
    ["Common Ascension Materials", "Энгийн өсөлтийн материал"],
    ["Local Specialty", "Тухайн бүсийн онцгой ургамал"],
    ["Boss Material", "Боссоос авах материал"],
    ["Weekly Boss Material", "Долоо хоногийн боссын материал"],
    ["Slime Condensate", "Слаймын өтгөрүүлсэн шүүс"],
    ["Slime Secretions", "Слаймын шүүрэл"],
    ["Slime Concentrate", "Слаймын өтгөрүүлсэн бодис"],
    ["Damaged Mask", "Гэмтсэн баг"],
    ["Stained Mask", "Толботой баг"],
    ["Ominous Mask", "Аймшигт баг"],
    ["Divining Scroll", "Зөнгийн бичээс"],
    ["Sealed Scroll", "Битүүмжилсэн бичээс"],
    ["Forbidden Curse Scroll", "Хориотой хараалын бичээс"],
    ["Firm Arrowhead", "Энгийн сумны зэв"],
    ["Sharp Arrowhead", "Хурц сумны зэв"],
    ["Weathered Arrowhead", "Элэгдсэн сумны зэв"],
    ["Recruit's Insignia", "Цэргийн шинэ элсэгчийн тэмдэг"],
    ["Sergeant's Insignia", "Ахлагчийн тэмдэг"],
    ["Lieutenant's Insignia", "Дэслэгчийн тэмдэг"],
    ["Whopperflower Nectar", "Whopperflower-ийн бал"],
    ["Shimmering Nectar", "Гялтганасан бал"],
    ["Energy Nectar", "Энергийн бал"],
    ["Treasure Hoarder Insignia", "Эрдэнэсийн дээрмийн бүлгийн тэмдэг"],
    ["Silver Raven Insignia", "Мөнгөн хэрээний тэмдэг"],
    ["Golden Raven Insignia", "Алтан хэрээний тэмдэг"],
    ["Mora", "Мора"],
    ["Hero's Wit", "Баатрын ухаан"],
    ["Wanderer's Advice", "Аялагчийн зөвлөгөө"],
    ["Adventurer's Experience", "Адал явдалтны туршлага"],
    ["Enhancement Ore", "Сайжруулалтын хүдэр"],
    ["Mystic Enhancement Ore", "Нууцлаг сайжруулалтын хүдэр"],
    ["Teachings of Freedom", "Эрх чөлөөний сургаал"],
    ["Guide to Freedom", "Эрх чөлөөний гарын авлага"],
    ["Philosophies of Freedom", "Эрх чөлөөний гүн ухаан"],
    ["Teachings of Resistance", "Эсэргүүцлийн сургаал"],
    ["Guide to Resistance", "Эсэргүүцлийн гарын авлага"],
    ["Philosophies of Resistance", "Эсэргүүцлийн гүн ухаан"],
    ["Teachings of Ballad", "Балладын сургаал"],
    ["Guide to Ballad", "Балладын гарын авлага"],
    ["Philosophies of Ballad", "Балладын гүн ухаан"],
    ["Teachings of Prosperity", "Хөгжил цэцэглэлтийн сургаал"],
    ["Guide to Prosperity", "Хөгжил цэцэглэлтийн гарын авлага"],
    ["Philosophies of Prosperity", "Хөгжил цэцэглэлтийн гүн ухаан"],
    ["Teachings of Diligence", "Хичээл зүтгэлийн сургаал"],
    ["Guide to Diligence", "Хичээл зүтгэлийн гарын авлага"],
    ["Philosophies of Diligence", "Хичээл зүтгэлийн гүн ухаан"],
    ["Teachings of Gold", "Алтны сургаал"],
    ["Guide to Gold", "Алтны гарын авлага"],
    ["Philosophies of Gold", "Алтны гүн ухаан"],
    ["Teachings of Transience", "Мөнх бусын сургаал"],
    ["Guide to Transience", "Мөнх бусын гарын авлага"],
    ["Philosophies of Transience", "Мөнх бусын гүн ухаан"],
    ["Teachings of Elegance", "Гоёмсог байдлын сургаал"],
    ["Guide to Elegance", "Гоёмсог байдлын гарын авлага"],
    ["Philosophies of Elegance", "Гоёмсог байдлын гүн ухаан"],
    ["Teachings of Light", "Гэрлийн сургаал"],
    ["Guide to Light", "Гэрлийн гарын авлага"],
    ["Philosophies of Light", "Гэрлийн гүн ухаан"],
    ["Teachings of Admonition", "Сануулгын сургаал"],
    ["Guide to Admonition", "Сануулгын гарын авлага"],
    ["Philosophies of Admonition", "Сануулгын гүн ухаан"],
    ["Teachings of Ingenuity", "Ур ухааны сургаал"],
    ["Guide to Ingenuity", "Ур ухааны гарын авлага"],
    ["Philosophies of Ingenuity", "Ур ухааны гүн ухаан"],
    ["Teachings of Praxis", "Практикийн сургаал"],
    ["Guide to Praxis", "Практикийн гарын авлага"],
    ["Philosophies of Praxis", "Практикийн гүн ухаан"],
    ["Teachings of Equity", "Шударга ёсны сургаал"],
    ["Guide to Equity", "Шударга ёсны гарын авлага"],
    ["Philosophies of Equity", "Шударга ёсны гүн ухаан"],
    ["Teachings of Justice", "Шударга ёсны сургаал"],
    ["Guide to Justice", "Шударга ёсны гарын авлага"],
    ["Philosophies of Justice", "Шударга ёсны гүн ухаан"],
    ["Teachings of Order", "Дэг журмын сургаал"],
    ["Guide to Order", "Дэг журмын гарын авлага"],
    ["Philosophies of Order", "Дэг журмын гүн ухаан"],
    ["When the wielder's HP is above", "Зэвсэг эзэмшигчийн Эрүүл мэндийн оноо дараахаас их байх үед"],
    ["When the wielder's HP is below", "Зэвсэг эзэмшигчийн Эрүүл мэндийн оноо дараахаас бага байх үед"],
    ["When HP is above", "Эрүүл мэндийн оноо дараахаас их байх үед"],
    ["When HP is below", "Эрүүл мэндийн оноо дараахаас бага байх үед"],
    ["When HP increases or decreases", "Эрүүл мэндийн оноо нэмэгдэх эсвэл буурах үед"],
    ["When the wielder deals Elemental DMG", "Зэвсэг эзэмшигч элементийн гэмтэл учруулах үед"],
    ["When the wielder triggers an Elemental Reaction", "Зэвсэг эзэмшигч элементийн урвал үүсгэх үед"],
    ["When the wielder hits an opponent", "Зэвсэг эзэмшигч өрсөлдөгчийг онох үед"],
    ["When an opponent is defeated", "Өрсөлдөгчийг ялсан үед"],
    ["When a Normal Attack hits", "Энгийн довтолгоо онох үед"],
    ["When a Charged Attack hits", "Цэнэглэсэн довтолгоо онох үед"],
    ["When a Plunging Attack hits", "Уналтын довтолгоо онох үед"],
    ["After dealing damage to an opponent", "Өрсөлдөгчид гэмтэл учруулсны дараа"],
    ["After using an Elemental Burst", "Элементийн тэсрэлт ашигласны дараа"],
    ["After using an Elemental Skill", "Элементийн ур чадвар ашигласны дараа"],
    ["When an Elemental Skill hits an opponent", "Элементийн ур чадвар өрсөлдөгчийг онох үед"],
    ["When an Elemental Burst hits an opponent", "Элементийн тэсрэлт өрсөлдөгчийг онох үед"],
    ["For every", "Тус бүрд"],
    ["for every", "тус бүрд"],
    ["For each", "Тус бүрд"],
    ["for each", "тус бүрд"],
    ["increases the wielder's", "зэвсэг эзэмшигчийн үзүүлэлтийг нэмэгдүүлнэ"],
    ["increases the character's", "дүрийн үзүүлэлтийг нэмэгдүүлнэ"],
    ["increases all party members'", "багийн бүх гишүүний үзүүлэлтийг нэмэгдүүлнэ"],
    ["increases nearby party members'", "ойролцоох багийн гишүүдийн үзүүлэлтийг нэмэгдүүлнэ"],
    ["ATK is increased by", "Довтолгоо дараах хэмжээгээр нэмэгдэнэ:"],
    ["DEF is increased by", "Хамгаалалт дараах хэмжээгээр нэмэгдэнэ:"],
    ["Max HP is increased by", "Хамгийн их Эрүүл мэнд дараах хэмжээгээр нэмэгдэнэ:"],
    ["Elemental Mastery is increased by", "Элементийн мэдлэг дараах хэмжээгээр нэмэгдэнэ:"],
    ["Energy Recharge is increased by", "Эрчим хүч нөхөн сэргээх үзүүлэлт дараах хэмжээгээр нэмэгдэнэ:"],
    ["CRIT Rate is increased by", "Шүүмжит цохилтын магадлал дараах хэмжээгээр нэмэгдэнэ:"],
    ["CRIT DMG is increased by", "Шүүмжит цохилтын гэмтэл дараах хэмжээгээр нэмэгдэнэ:"],
    ["Normal Attack DMG is increased by", "Энгийн довтолгооны гэмтэл дараах хэмжээгээр нэмэгдэнэ:"],
    ["Charged Attack DMG is increased by", "Цэнэглэсэн довтолгооны гэмтэл дараах хэмжээгээр нэмэгдэнэ:"],
    ["Elemental Skill DMG is increased by", "Элементийн ур чадварын гэмтэл дараах хэмжээгээр нэмэгдэнэ:"],
    ["Elemental Burst DMG is increased by", "Элементийн тэсрэлтийн гэмтэл дараах хэмжээгээр нэмэгдэнэ:"],
    ["All Elemental DMG Bonus", "Бүх элементийн гэмтлийн нэмэгдэл"],
    ["Physical DMG Bonus", "Биеийн гэмтлийн нэмэгдэл"],
    ["for 3s", "3 секундын турш"],
    ["for 4s", "4 секундын турш"],
    ["for 5s", "5 секундын турш"],
    ["for 7s", "7 секундын турш"],
    ["for 9s", "9 секундын турш"],
    ["for 11s", "11 секундын турш"],
    ["for 14s", "14 секундын турш"],
    ["for 16s", "16 секундын турш"],
    ["once every 0.3s", "0.3 секунд тутамд нэг удаа"],
    ["once every 1s", "1 секунд тутамд нэг удаа"],
    ["once every 5s", "5 секунд тутамд нэг удаа"],
    ["once every 10s", "10 секунд тутамд нэг удаа"],
    ["once every 12s", "12 секунд тутамд нэг удаа"],
    ["once every 15s", "15 секунд тутамд нэг удаа"],
    ["once every 20s", "20 секунд тутамд нэг удаа"],
    ["This effect can be triggered once every", "Энэ нөлөө дараах хугацаанд нэг удаа идэвхжинэ:"],
    ["This effect can only be triggered once every", "Энэ нөлөө дараах хугацаанд зөвхөн нэг удаа идэвхжинэ:"],
    ["The effect lasts for", "Нөлөө дараах хугацаанд үргэлжилнэ:"],
    ["This effect lasts for", "Энэ нөлөө дараах хугацаанд үргэлжилнэ:"],
    ["The maximum number of stacks is", "Давхаргын дээд тоо:"],
    ["This effect can stack up to", "Энэ нөлөө дараах хүртэл давхарлана:"],
    ["Each stack lasts for", "Давхарга бүрийн үргэлжлэх хугацаа:"],
    ["When the character is not on the field", "Дүр талбай дээр байхгүй үед"],
    ["When the character is on the field", "Дүр талбай дээр байх үед"],
    ["The wielder", "Зэвсэг эзэмшигч"],
    ["nearby characters", "ойролцоох дүрүүд"],
    ["all nearby party members", "ойролцоох багийн бүх гишүүн"],
    ["party members", "багийн гишүүд"],
    ["opponents", "өрсөлдөгчид"],
    ["opponent", "өрсөлдөгч"],
    ["Normal Attack", "Энгийн довтолгоо"],
    ["Charged Attack", "Цэнэглэсэн довтолгоо"],
    ["Plunging Attack", "Уналтын довтолгоо"],
    ["Elemental Skill", "Элементийн ур чадвар"],
    ["Elemental Burst", "Элементийн тэсрэлт"],
    ["Elemental Reaction", "Элементийн урвал"],
    ["Elemental DMG", "Элементийн гэмтэл"],
    ["Physical DMG", "Биеийн гэмтэл"],
    ["Healing Bonus", "Эдгэрэлтийн нэмэгдэл"],
    ["Incoming Healing", "Хүлээн авах эдгэрэлт"],
    ["Stamina Consumption", "Тэсвэр хатуужлын зарцуулалт"],
    ["Movement Speed", "Хөдөлгөөний хурд"],
    ["Attack Speed", "Довтолгооны хурд"],
    ["Shield Strength", "Бамбайн бат бөх чанар"],
    ["All Elemental RES", "Бүх элементийн эсэргүүцэл"],
    ["Elemental RES", "Элементийн эсэргүүцэл"],
    ["When protected by a shield", "Бамбайгаар хамгаалагдсан үед"],
    ["When the character takes DMG", "Дүр гэмтэл авах үед"],
    ["When the character heals", "Дүр эдгэрэх үед"],
    ["When the character receives healing", "Дүр эдгэрэлт авах үед"],
    ["When the character creates a shield", "Дүр бамбай үүсгэх үед"],
    ["When the character obtains an Elemental Orb or Particle", "Дүр элементийн бөмбөлөг эсвэл бөөм авах үед"],
    ["Elemental Orbs and Particles", "Элементийн бөмбөлөг болон бөөм"],
    ["This effect will be triggered even if the character is off-field.", "Дүр талбай дээр байхгүй байсан ч энэ нөлөө идэвхжинэ."]
  ];
  // Resolve duplicate glossary entries once, then apply the longest source phrases first.
  // This prevents short tokens such as "ATK" from breaking longer rules such as
  // "ATK is increased by" and leaving mixed Mongolian/English sentences.
  const genshinTranslationMap = new Map(genshinTextTranslations);
  genshinTranslationMap.set("A Teaspoon of Transcendence", "Трансценденцийн цайны халбага");
  const genshinTranslationRules = [...genshinTranslationMap.entries()]
    .filter(([source, target]) => source && target)
    .sort((a, b) => b[0].length - a[0].length);

  function translateGenshinText(value) {
    if (typeof value !== "string") return value;
    let translated = value;
    for (const [source, target] of genshinTranslationRules) {
      translated = translated.split(source).join(target);
    }
    return translated;
  }

  function renderGenshinDetail(data, slug) {
    const root = $("genshin-detail-json");
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      root.innerHTML = '<p class="muted">Дэлгэрэнгүй мэдээлэл олдсонгүй.</p>';
      return;
    }

    const read = (...keys) => {
      for (const key of keys) {
        const value = data[key];
        if (value !== undefined && value !== null && value !== "") return value;
      }
      return null;
    };
    const display = value => {
      if (value === null || value === undefined || value === "") return "";
      if (typeof value === "object") return "";
      const raw = String(value);
      if (genshinValueLabels[raw]) return genshinValueLabels[raw];
      if (/^\\d+$/.test(raw) && Number(raw) >= 4 && Number(raw) <= 5) return raw + " од";
      return genshinPretty(raw);
    };
    const titleText = data.name || data.title || slug.replace(/-/g, " ");
    const title = esc(translateGenshinText(titleText));
    const descriptionText = genshinState.type === "weapons" ? read("description", "desc") : read("description", "desc", "passiveDesc", "effect");
    const description = descriptionText && typeof descriptionText === "string"
      ? '<p class="genshin-detail-description">' + esc(translateGenshinText(descriptionText)) + '</p>' : "";
    const detailFieldsByType = {
      characters: [
        ["Элемент", read("elementText", "element", "vision", "elementType")],
        ["Зэвсгийн төрөл", read("weaponText", "weapon", "weaponType", "weapon_type")],
        ["Ховор чанар", read("rarity", "quality", "qualityType")],
        ["Бүс нутаг", read("region", "nation")],
        ["Харьяалал", read("affiliation", "association")],
        ["Төрсөн өдөр", read("birthday")],
        ["Орд", read("constellationName", "constellation")],
        ["Өсөлтийн нэмэлт үзүүлэлт", read("substatText", "substat")]
      ],
      weapons: [
        ["Зэвсгийн төрөл", read("weaponText", "type", "weaponType", "weapon_type")],
        ["Ховор чанар", read("rarity", "rank", "quality")],
        ["Суурь ATK (өгөгдлийн үндсэн утга)", read("baseAtkValue", "baseAttack", "baseAtk", "atk")],
        ["Нэмэлт үзүүлэлтийн төрөл", read("mainStatText", "subStat", "substat", "secondaryStat")],
        ["Нэмэлт үзүүлэлтийн суурь утга", read("baseStatText")],
        ["Идэвхийн нэр", read("effectName", "passiveName", "passive")]
      ],
      artifacts: [
        ["Дээд ховор чанар", read("max_rarity", "maxRarity", "rarity", "quality")],
        ["1 хэсгийн бонус", read("1-piece_bonus", "1pc", "onePieceBonus")],
        ["2 хэсгийн бонус", read("2-piece_bonus", "2pc", "twoPieceBonus")],
        ["4 хэсгийн бонус", read("4-piece_bonus", "4pc", "fourPieceBonus")]
      ],
      materials: [
        ["Ховор чанар", read("rarity", "rank", "quality")],
        ["Материалын төрөл", read("type", "category")],
        ["Эх сурвалж", read("source", "sources")],
        ["Байршил", read("location", "locations")],
        ["Тайлбар", read("description", "desc")]
      ],
      enemies: [
        ["Дайсны төрөл", read("type", "enemyType", "monsterType")],
        ["Бүлэг", read("family", "category", "faction")],
        ["Байршил", read("location", "region")],
        ["Тайлбар", read("description", "desc")]
      ]
    };
    const detailFields = detailFieldsByType[genshinState.type] || detailFieldsByType.characters;
    const fields = detailFields.map(([label, value]) => {
      const text = translateGenshinText(display(value));
      return text ? '<div class="genshin-detail-field"><span>' + label +
        '</span><strong>' + esc(text) + '</strong></div>' : "";
    }).filter(Boolean);

    let artifactInfoSection = "";
    if (genshinState.type === "artifacts") {
      const artifactSlots = [
        ["flower", "Цэцэг", "Flower of Life"],
        ["plume", "Өд", "Plume of Death"],
        ["sands", "Цаг", "Sands of Eon"],
        ["goblet", "Аяга", "Goblet of Eonothem"],
        ["circlet", "Титэм", "Circlet of Logos"]
      ];
      const pieceCards = artifactSlots.map(([key, label, english]) => {
        const src = "/api/games/genshin/image/artifacts/" + encodeURIComponent(slug) + "/" + key;
        return '<article class="genshin-artifact-piece"><div class="genshin-artifact-piece-image"><img data-artifact-piece src="' + esc(src) + '" data-fallback="/api/games/genshin/image/artifacts/' + encodeURIComponent(slug) + '/icon" alt="' + esc(english) + '" loading="lazy"></div><strong>' + label + '</strong><span>' + esc(english) + '</span></article>';
      }).join("");
      const bonusRows = [
        ["1-piece_bonus", "1 хэсгийн бонус"],
        ["2-piece_bonus", "2 хэсгийн бонус"],
        ["4-piece_bonus", "4 хэсгийн бонус"]
      ].map(([key, label]) => {
        const value = data[key] || data[key.replace(/-/g, "")];
        if (typeof value !== "string" || !value.trim()) return "";
        return '<section class="genshin-artifact-bonus"><h5>' + label + '</h5><p>' + esc(translateGenshinText(value)) + '</p></section>';
      }).join("");
      const statGroups = [
        ["Цэцэг · Үндсэн үзүүлэлт", "Тогтмол HP"],
        ["Өд · Үндсэн үзүүлэлт", "Тогтмол ATK"],
        ["Цаг · Үндсэн үзүүлэлт", "HP% · ATK% · DEF% · Элементийн мастер · Energy Recharge"],
        ["Аяга · Үндсэн үзүүлэлт", "HP% · ATK% · DEF% · Элементийн мастер · Элементийн гэмтлийн бонус · Биеийн гэмтлийн бонус"],
        ["Титэм · Үндсэн үзүүлэлт", "HP% · ATK% · DEF% · Элементийн мастер · CRIT Rate · CRIT DMG · Эдгэрүүлэлтийн бонус"]
      ];
      const statTable = statGroups.map(([slot, values]) => '<div class="genshin-detail-field"><span>' + slot + '</span><strong>' + values + '</strong></div>').join("");
      const substats = "HP · HP% · ATK · ATK% · DEF · DEF% · Элементийн мастер · Energy Recharge · CRIT Rate · CRIT DMG";
      artifactInfoSection = '<section class="genshin-detail-section"><h4>Артефактын таван хэсэг</h4><div class="genshin-artifact-pieces">' + pieceCards + '</div></section>' +
        (bonusRows ? '<section class="genshin-detail-section"><h4>Багцын бонус</h4>' + bonusRows + '</section>' : '<section class="genshin-detail-section"><h4>Багцын бонус</h4><p class="small muted">Эх сурвалжид бонусын мэдээлэл ирээгүй байна.</p></section>') +
        '<section class="genshin-detail-section"><h4>Үндсэн үзүүлэлтийн боломжит сонголт</h4><div class="genshin-detail-overview">' + statTable + '</div><p class="small muted">Эдгээр нь тухайн хэсэгт гарах боломжтой үндсэн үзүүлэлтүүд; нэг артефакт дээр бүгд зэрэг гарахгүй.</p></section>' +
        '<section class="genshin-detail-section"><h4>Дэд үзүүлэлтүүд</h4><p class="genshin-detail-description">' + substats + '</p><p class="small muted">Нэг артефакт дээр ижил төрлийн дэд үзүүлэлт давхардахгүй.</p></section>' +
        '<section class="genshin-detail-section"><h4>Домэйн ба тохирох дүрүүд</h4><p class="small muted">Одоогийн genshin-db артефактын өгөгдөлд домэйн болон дүрийн build-ийн баталгаатай холбоос байхгүй. Баталгаагүй зөвлөмж зохиож харуулахгүй.</p></section>';
    }
    let characterInfoSection = "";
    if (genshinState.type === "characters") {
      const renderCharacterCards = (items, kind) => {
        if (!Array.isArray(items) || !items.length) return "";
        const cards = items.filter(item => item && typeof item === "object").map((item, index) => {
          const name = typeof item.name === "string" ? translateGenshinText(item.name) : "";
          const unlockLabels = {"Normal Attack":"Энгийн довтолгоо","Elemental Skill":"Элементийн чадвар","Elemental Burst":"Элементийн тэсрэлт","Unlocked at Ascension 1":"Өсөлтийн 1-р шатанд нээгдэнэ","Unlocked at Ascension 4":"Өсөлтийн 4-р шатанд нээгдэнэ","Unlocked Automatically":"Анхнаасаа нээлттэй"};
          const unlock = typeof item.unlock === "string" ? (unlockLabels[item.unlock] || translateGenshinText(item.unlock)) : "";
          const copy = typeof item.description === "string" ? translateGenshinText(item.description) : "";
          const level = Number(item.level);
          const badge = kind === "constellations" ? "C" + (level || index + 1) : unlock;
          const upgrades = Array.isArray(item.upgrades) ? item.upgrades : [];
          const upgradeRows = upgrades.filter(row => row && typeof row === "object" && row.name && row.value).map(row => '<div class="genshin-detail-field"><span>' + esc(translateGenshinText(String(row.name))) + '</span><strong>' + esc(translateGenshinText(String(row.value))) + '</strong></div>').join("");
          return '<article class="genshin-detail-section"><div class="genshin-character-card-head">' + (badge ? '<span class="genshin-card-type">' + esc(badge) + '</span>' : "") + (name ? '<h4>' + esc(name) + '</h4>' : "") + '</div>' + (copy ? '<p class="genshin-detail-description">' + esc(copy).replace(/\\n/g, "<br>") + '</p>' : "") + (upgradeRows ? '<div class="genshin-detail-overview">' + upgradeRows + '</div>' : "") + '</article>';
        }).join("");
        if (!cards) return "";
        const heading = kind === "skills" ? "Чадвар ба довтолгоо" : kind === "passives" ? "Идэвхгүй чадварууд" : "Ордны нөлөө";
        return '<section class="genshin-character-data-section"><h4>' + heading + '</h4>' + cards + '</section>';
      };
      const ascensionRows = Array.isArray(data.ascension_materials?.ascension_data) ? data.ascension_materials.ascension_data : [];
      const statRows = ascensionRows.map(row => {
        if (!row || typeof row !== "object") return "";
        const vals = [row.BaseHP ? "HP " + row.BaseHP : "", row.BaseAtk ? "ATK " + row.BaseAtk : "", row.BaseDef ? "DEF " + row.BaseDef : ""];
        const bonus = Object.entries(row).find(([key]) => !["AscensionPhase","Level","BaseHP","BaseAtk","BaseDef"].includes(key));
        if (bonus) vals.push(bonus[0] + " " + bonus[1]);
        return '<div class="genshin-detail-field"><span>' + esc(String(row.Level || "")) + '</span><strong>' + esc(vals.filter(Boolean).join(" · ")) + '</strong></div>';
      }).filter(Boolean).join("");
      const levelStats = statRows ? '<section class="genshin-detail-section"><h4>Түвшний үндсэн үзүүлэлт</h4><div class="genshin-detail-overview">' + statRows + '</div></section>' : "";
      const renderMaterialGroups = (groups, title) => {
        if (!groups || typeof groups !== "object" || Array.isArray(groups)) return "";
        const rows = Object.entries(groups).filter(([, items]) => Array.isArray(items)).map(([key, items]) => {
          const materialRows = items.filter(item => item && typeof item === "object" && item.name).map(item => '<div class="genshin-detail-field"><span>' + esc(translateGenshinText(String(item.name))) + '</span><strong>' + esc(String(item.value ?? item.count ?? "")) + '</strong></div>').join("");
          return materialRows ? '<details class="genshin-extra-details"><summary>' + esc(key.replace(/_/g, " ")) + '</summary><div class="genshin-detail-overview">' + materialRows + '</div></details>' : "";
        }).join("");
        return rows ? '<section class="genshin-detail-section"><h4>' + title + '</h4>' + rows + '</section>' : "";
      };
      characterInfoSection = levelStats + renderCharacterCards(data.skillTalents, "skills") + renderCharacterCards(data.passiveTalents, "passives") + renderCharacterCards(data.constellations, "constellations") + renderMaterialGroups(data.ascension_materials, "Дүрийн өсөлтийн материал") + renderMaterialGroups(data.talent_materials || data.talentMaterials, "Чадвар хөгжүүлэх материал");
    }
    let weaponInfoSection = "";
    if (genshinState.type === "weapons") {
      const refinementKeys = ["r1", "r2", "r3", "r4", "r5"];
      const firstAvailable = refinementKeys.find(key => data[key] && typeof data[key] === "object") || "r1";
      const renderRefinement = key => {
        const entry = data[key];
        if (!entry || typeof entry !== "object") return '<p class="small muted">Энэ сайжруулалтын мэдээлэл эх сурвалжид байхгүй байна.</p>';
        const passiveText = typeof entry.description === "string" ? translateGenshinText(entry.description) : "";
        // Refinement values are already embedded in the full passive description;
        // avoid repeating the same percentages as a detached bullet list.
        return passiveText
          ? '<p class="genshin-detail-description">' + esc(passiveText) + '</p>'
          : '<p class="small muted">Идэвхийн тайлбар эх сурвалжид байхгүй байна.</p>';
      };
      weaponInfoSection = '<section class="genshin-detail-section"><h4>Идэвхийн сайжруулалт</h4>' +
        '<label class="small" for="genshin-weapon-refinement">Сайжруулалтын түвшин</label>' +
        '<select id="genshin-weapon-refinement" class="input" data-weapon-refinement>' +
        refinementKeys.map(key => {
          const available = data[key] && typeof data[key] === "object" && typeof data[key].description === "string";
          return '<option value="' + key + '"' + (key === firstAvailable ? ' selected' : '') + (!available ? ' disabled' : '') + '>' + key.toUpperCase() + '</option>';
        }).join("") +
        '</select><div class="genshin-weapon-refinement-copy" aria-live="polite">' + renderRefinement(firstAvailable) + '</div>' +
        '<p class="small muted">Эх сурвалжийн R1–R5 өгөгдөл. Байхгүй утгыг таамгаар нөхөхгүй.</p></section>';
    }

    const basicStats = read("baseStats", "stats", "base_stats");
    let statsSection = "";
    if (basicStats && typeof basicStats === "object" && !Array.isArray(basicStats)) {
      const statLabels = {hp:"Суурь HP",baseHp:"Суурь HP",attack:"Суурь ATK",atk:"Суурь ATK",baseAttack:"Суурь ATK",defense:"Суурь DEF",def:"Суурь DEF",baseDefense:"Суурь DEF"};
      const rows = Object.entries(basicStats).filter(([key,value]) =>
        statLabels[key] && (typeof value === "number" || typeof value === "string")
      );
      if (rows.length) statsSection = '<section class="genshin-detail-section"><h4>Үндсэн үзүүлэлт</h4><div class="genshin-detail-overview">' +
        rows.map(([key,value]) => '<div class="genshin-detail-field"><span>' + statLabels[key] +
          '</span><strong>' + esc(String(value)) + '</strong></div>').join("") + '</div></section>';
    }

    const sections = [];
    const costs = data.costs;
    if (costs && typeof costs === "object") {
      const materialSlug = value => String(value || "").normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "").toLowerCase()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const ascensionEntries = Object.entries(costs)
        .filter(([key, items]) => /^ascend\d+$/i.test(key) && Array.isArray(items))
        .sort(([a], [b]) => Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, "")));
      ascensionEntries.forEach(([key, items]) => {
        const materialCards = items.filter(item => item && typeof item === "object")
          .map(item => {
            const name = item.name || item.item || item.id;
            if (!name) return "";
            // Image folders use canonical material-name slugs, not numeric item IDs.
            const slugName = materialSlug(name);
            const translatedName = translateGenshinText(String(name));
            const imageUrl = "/api/games/genshin/image/materials/" + encodeURIComponent(slugName) + "/icon";
            return '<li class="genshin-material-card"><img class="genshin-material-icon" src="' + esc(imageUrl) +
              '" alt="' + esc(translatedName) + '" loading="lazy" data-material-icon data-fallback="' +
              esc("/api/games/genshin/image/materials/" + encodeURIComponent(materialSlug(name)) + "/icon-big") +
              '"><span class="genshin-material-copy"><strong>' + esc(translatedName) +
              '</strong><small>Тоо хэмжээ: ' + esc(String(item.count || item.amount || 0)) +
              '</small></span></li>';
          }).filter(Boolean);
        if (!materialCards.length) return;
        const level = Number(key.replace(/\D/g, "")) || 0;
        sections.push('<section class="genshin-detail-section genshin-ascension"><h4>Өсөлт ' + level +
          '</h4><ul class="genshin-detail-list genshin-material-grid">' + materialCards.join("") +
          '</ul></section>');
      });
    }

    const cv = data.cv;
    if (cv && typeof cv === "object") {
      const names = Object.entries(cv).filter(([, name]) => typeof name === "string" && name.trim());
      if (names.length) {
        const languageNames = { english:"Англи", chinese:"Хятад", japanese:"Япон", korean:"Солонгос" };
        sections.push('<section class="genshin-detail-section"><h4>Дуу оруулагчид</h4><div class="genshin-detail-overview">' +
          names.map(([language, name]) => '<div class="genshin-detail-field"><span>' +
          esc(languageNames[language] || language) + '</span><strong>' + esc(name) +
          '</strong></div>').join("") + '</div></section>');
      }
    }

    const detailImageUrl = "/api/games/genshin/image/" + encodeURIComponent(genshinState.type) +
      "/" + encodeURIComponent(slug) + "/icon-big";
    const extraDetails = sections.length
      ? '<details class="genshin-extra-details"><summary>Нэмэлт мэдээлэл · Өсөлтийн материал, дуу оруулагч</summary>' + sections.join("") + '</details>'
      : "";
    root.innerHTML =
      '<div class="genshin-detail-hero"><div class="genshin-detail-art"><span class="genshin-detail-emblem">✦</span>' +
      '<img class="genshin-detail-image" src="' + esc(detailImageUrl) + '" alt="' + title +
      '" loading="lazy" referrerpolicy="no-referrer"></div><div class="genshin-detail-heading">' +
      '<span class="genshin-card-type">GENSHIN IMPACT · ' + esc(({characters:"ДҮР",weapons:"ЗЭВСЭГ",artifacts:"АРТЕФАКТЫН БАГЦ",materials:"МАТЕРИАЛ",enemies:"ДАЙСАН"})[genshinState.type] || "МЭДЭЭЛЭЛ") + '</span><h3>' + title +
      '</h3>' + description + '</div></div>' +
      '<section class="genshin-basic-section"><h4>Үндсэн мэдээлэл</h4>' +
      (fields.length ? '<div class="genshin-detail-overview">' + fields.join("") + '</div>' : '<p class="small muted">Үндсэн мэдээлэл эх сурвалжид байхгүй байна.</p>') +
      '</section>' + characterInfoSection + artifactInfoSection + weaponInfoSection + statsSection + extraDetails +
      (genshinState.type === "characters" ? renderGenshinTeam(slug) : "") +
      '<p class="small muted genshin-source-note">Эх сурвалж: Community өгөгдөл. Зөвхөн эх сурвалжид байгаа мэдээллийг харуулна.</p>';
    const refinementSelect = root.querySelector("[data-weapon-refinement]");
    if (refinementSelect) refinementSelect.addEventListener("change", () => {
      const entry = data[refinementSelect.value];
      const copy = root.querySelector(".genshin-weapon-refinement-copy");
      if (!copy) return;
      if (!entry || typeof entry !== "object") {
        copy.innerHTML = '<p class="small muted">Энэ сайжруулалтын мэдээлэл эх сурвалжид байхгүй байна.</p>';
        return;
      }
      const text = typeof entry.description === "string" ? translateGenshinText(entry.description) : "";
      copy.innerHTML = text
        ? '<p class="genshin-detail-description">' + esc(text) + '</p>'
        : '<p class="small muted">Идэвхийн тайлбар эх сурвалжид байхгүй байна.</p>';
    });
    root.querySelectorAll("[data-artifact-piece]").forEach(img => {
      img.addEventListener("error", () => {
        const fallback = img.dataset.fallback;
        if (fallback && !img.dataset.fallbackTried) {
          img.dataset.fallbackTried = "true";
          img.src = fallback;
          return;
        }
        img.hidden = true;
        img.closest(".genshin-artifact-piece-image")?.classList.add("no-artifact-image");
      });
    });
    const detailImg = root.querySelector(".genshin-detail-image");
    if (detailImg) detailImg.addEventListener("error", () => {
      detailImg.src = "/api/games/genshin/image/" + encodeURIComponent(genshinState.type) +
        "/" + encodeURIComponent(slug) + "/icon";
    }, { once: true });
    root.querySelectorAll("[data-material-icon]").forEach(img => {
      img.addEventListener("error", () => {
        const fallback = img.dataset.fallback;
        if (fallback && img.src !== new URL(fallback, location.origin).href) {
          img.dataset.fallback = "";
          img.src = fallback;
          return;
        }
        img.hidden = true;
        img.closest(".genshin-material-card")?.classList.add("no-material-image");
      });
    });
  }

  async function loadGenshinDetail(slug) {
    const panel = $("genshin-detail-panel");
    $("genshin-detail-title").textContent = slug;
    $("genshin-detail-json").textContent = "Дэлгэрэнгүй мэдээлэл ачаалж байна…";
    panel.hidden = false;
    try {
      const result = await api("/api/games/genshin/catalog/" + encodeURIComponent(genshinState.type) + "/" + encodeURIComponent(slug));
      const actualTitle = result.data?.name || result.data?.title;
      if (actualTitle) $("genshin-detail-title").textContent = translateGenshinText(actualTitle);
      renderGenshinDetail(result.data, slug);
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      $("genshin-detail-json").textContent = "Мэдээлэл ачаалсангүй: " + error.message;
    }
  }

  let genshinShowcaseState = { uid: "", data: null, selected: 0 };

  async function loadGenshinShowcase(uid) {
    const status = $("genshin-showcase-status");
    const result = $("genshin-showcase-result");
    const button = $("genshin-uid-submit");
    status.textContent = "Enka.Network-ээс тоглогчийн мэдээлэл татаж байна…";
    result.innerHTML = "";
    button.disabled = true;
    try {
      const data = await api("/api/games/genshin/showcase/" + encodeURIComponent(uid));
      const avatars = Array.isArray(data.avatarInfoList) ? data.avatarInfoList : [];
      if (avatars.length) {
        try {
          const ids = [...new Set(avatars.map(item => String(item.avatarId || "")).filter(id => /^\d{5,12}$/.test(id)))];
          const assetData = await api("/api/games/genshin/character-assets?ids=" + encodeURIComponent(ids.join(",")));
          data.characterAssets = assetData.assets || {};
        } catch { data.characterAssets = {}; }
      }
      if (!avatars.length) {
        status.textContent = "Дүрийн үзүүлэн хоосон байна. Тоглоомын тохиргооны Edit Profile хэсэгт Character Showcase болон Show Character Details сонголтыг идэвхжүүлнэ үү.";
        return;
      }
      genshinShowcaseState = { uid, data, selected: 0 };
      renderGenshinShowcase();
      status.textContent = "UID " + uid + " — " + avatars.length + " дүрийн мэдээлэл амжилттай татагдлаа.";
    } catch (error) {
      status.textContent = "Мэдээлэл татсангүй: " + error.message;
    } finally {
      button.disabled = false;
    }
  }

  function renderGenshinShowcase(targetResult = $("genshin-showcase-result"), showcaseState = genshinShowcaseState) {
    const { uid, data, selected } = showcaseState;
    const result = targetResult;
    if (!data || !Array.isArray(data.avatarInfoList)) return;
    const avatars = data.avatarInfoList;
    const avatar = avatars[selected] || avatars[0];
    const player = data.playerInfo || {};
    const iconUrl = path => path ? "https://enka.network/ui/" + encodeURIComponent(path) + ".png" : "";
    const image = (path, cls, alt) => path
      ? '<img class="' + cls + '" src="' + esc(iconUrl(path)) + '" alt="' + esc(alt || "") + '" loading="lazy" onerror="this.hidden=true">'
      : "";
    // Enka payloads may expose propMap as an array or an object keyed by property ID.
    const rawPropMap = avatar.propMap;
    const propEntries = Array.isArray(rawPropMap)
      ? rawPropMap
      : rawPropMap && typeof rawPropMap === "object"
        ? Object.entries(rawPropMap).map(([key, value]) => ({
            ...(value && typeof value === "object" ? value : { val: value }),
            type: value?.type ?? key
          }))
        : [];
    const level = propEntries.find(item => String(item?.type) === "4001")?.val ?? "—";
    const stats = avatar.fightPropMap || {};
    const statRows = [
      ["1","Max HP","hp"],["4","ATK","atk"],["7","DEF","def"],["28","Elemental Mastery","em"],
      ["20","CRIT Rate","percent"],["22","CRIT DMG","percent"],["26","Healing Bonus","percent"],
      ["27","Incoming Healing Bonus","percent"],["23","Energy Recharge","percent"],
      ["30","Physical DMG Bonus","percent"],["40","Pyro DMG Bonus","percent"],["41","Electro DMG Bonus","percent"],
      ["42","Hydro DMG Bonus","percent"],["43","Dendro DMG Bonus","percent"],["44","Anemo DMG Bonus","percent"],
      ["45","Geo DMG Bonus","percent"],["46","Cryo DMG Bonus","percent"]
    ];
    const fmt = (v, mode) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return "—";
      if (mode === "percent") return (n * 100).toFixed(1) + "%";
      return Math.round(n).toLocaleString("en-US");
    };
    const mainStats = statRows.filter(([id]) => stats[id] !== undefined);
    const baseMap = {"1":"2","4":"5","7":"8"};
    const statsHtml = mainStats.map(([id,label,mode]) => {
      const base = baseMap[id] ? stats[baseMap[id]] : null;
      const total = Number(stats[id]);
      const baseValue = base !== null && base !== undefined ? Number(base) : null;
      const bonus = baseValue !== null && Number.isFinite(baseValue) && Number.isFinite(total) ? total-baseValue : null;
      return '<div class="enka-stat-row"><span>' + label + '</span><strong>' + fmt(stats[id],mode) +
        (bonus !== null ? '<small>Суурь ' + fmt(baseValue,mode) + ' · +' + fmt(bonus,mode) + '</small>' : '') +
        '</strong></div>';
    }).join("");
    const equips = Array.isArray(avatar.equipList) ? avatar.equipList : [];
    const weapon = equips.find(item => item.weapon);
    const artifacts = equips.filter(item => item.reliquary);
    const equipIcon = item => item.flat?.icon || "";
    const itemName = item => item.flat?.nameTextMapHash ? (item.flat.name || item.flat.setNameTextMapHash || "Тоноглол") : "Тоноглол";
    const propNames = {FIGHT_PROP_HP:"HP",FIGHT_PROP_ATTACK:"Довтолгоо",FIGHT_PROP_DEFENSE:"Хамгаалалт",FIGHT_PROP_HP_PERCENT:"HP%",FIGHT_PROP_ATTACK_PERCENT:"Довтолгооны хувь",FIGHT_PROP_DEFENSE_PERCENT:"Хамгаалалтын хувь",FIGHT_PROP_CRITICAL:"Шүүмжит цохилтын магадлал",FIGHT_PROP_CRITICAL_HURT:"Шүүмжит цохилтын гэмтэл",FIGHT_PROP_CHARGE_EFFICIENCY:"Эрчим хүч нөхөн сэргээх",FIGHT_PROP_ELEMENT_MASTERY:"Элементийн мэдлэг",FIGHT_PROP_HEAL_ADD:"Эдгэрүүлэлтийн нэмэгдэл",FIGHT_PROP_PHYSICAL_ADD_HURT:"Биеийн гэмтэл",FIGHT_PROP_FIRE_ADD_HURT:"Галын гэмтэл",FIGHT_PROP_WATER_ADD_HURT:"Усны гэмтэл",FIGHT_PROP_ELEC_ADD_HURT:"Цахилгааны гэмтэл",FIGHT_PROP_ICE_ADD_HURT:"Мөсний гэмтэл",FIGHT_PROP_WIND_ADD_HURT:"Салхины гэмтэл",FIGHT_PROP_ROCK_ADD_HURT:"Чулууны гэмтэл",FIGHT_PROP_GRASS_ADD_HURT:"Байгалийн гэмтэл"};
    const substatRows = item => (item.flat?.reliquarySubstats || []).map(s =>
      '<div><span>' + esc(propNames[s.appendPropId] || s.appendPropId || "Stat") + '</span><b>' +
      (Number(s.statValue) >= 1 ? Number(s.statValue).toFixed(0) : (Number(s.statValue)*100).toFixed(1)+"%") + '</b></div>'
    ).join("");
    const weaponStats = weapon?.flat?.weaponStats || [];
    const weaponSecondary = weaponStats[1];
    const weaponSecondaryName = weaponSecondary?.appendPropId || weaponSecondary?.statType || "";
    const weaponHtml = weapon ? '<article class="enka-weapon">' + image(equipIcon(weapon),"enka-equip-icon", "Зэвсэг") +
      '<div><b>' + esc(itemName(weapon)) + '</b><span>Lv. ' + esc(weapon.weapon?.level ?? "—") +
      ' · Сайжруулалтын зэрэг ' + (Number(Object.values(weapon.weapon?.affixMap || {})[0] || 0)+1) +
      '</span><small>Base ATK: ' + esc(weaponStats[0]?.statValue ?? "—") +
      (weaponSecondary ? ' · ' + esc(propNames[weaponSecondaryName] || weaponSecondaryName) + ': ' + esc(weaponSecondary.statValue) : '') +
      '</small></div></article>'
      : '<p class="muted small">Зэвсгийн мэдээлэл ирээгүй.</p>';
    const artifactSlots = {
      EQUIP_BRACER: "Амьдралын цэцэг",
      EQUIP_NECKLACE: "Үхлийн өд",
      EQUIP_SHOES: "Цаг хугацааны элс",
      EQUIP_RING: "Орон зайн аяга",
      EQUIP_DRESS: "Ухаарлын титэм"
    };
    const artifactHtml = artifacts.map(item => {
      const slotName = artifactSlots[item.flat?.equipType] || "Артефакт";
      return '<article class="enka-artifact">' +
      '<header>' + image(equipIcon(item),"enka-artifact-icon",slotName) +
      '<div><b>' + esc(slotName) + '</b><span>Lv. ' + esc(item.reliquary?.level ?? "—") +
      ' · Артефакт</span></div></header>' +
      '<div class="enka-mainstat"><span>' + esc(propNames[item.flat?.reliquaryMainstat?.mainPropId] || item.flat?.reliquaryMainstat?.mainPropId || "Үндсэн үзүүлэлт") +
      '</span><b>' + esc(item.flat?.reliquaryMainstat?.statValue ?? "—") + '</b></div>' +
      '<div class="enka-substats">' + substatRows(item) + '</div></article>';
    }).join("");
    const tabs = avatars.map((item,index) => {
      const asset = data.characterAssets?.[String(item.avatarId)] || {};
      const iconPath = asset.sideIconName || asset.iconName || "";
      return '<button type="button" class="enka-avatar-tab ' + (index===selected?"active":"") +
        '" data-enka-avatar-index="' + index + '" aria-label="Дүр ' + (index+1) + '">' +
        image(iconPath,"enka-avatar-icon","") + '</button>';
    }).join("");
    const avatarAsset = data.characterAssets?.[String(avatar.avatarId)] || {};
    const avatarIcon = avatarAsset.iconName || "";
    const avatarId = String(avatar.avatarId || "");
    const avatarSuffix = avatarIcon.replace(/^UI_AvatarIcon_/, "");
    const avatarName = avatarId === "10000005" ? "Aether"
      : avatarId === "10000007" ? "Lumine"
      : avatarId === "10000117" ? "Manekin"
      : avatarSuffix ? avatarSuffix.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ") : "Genshin дүр";
    const gachaSuffix = avatarSuffix;
    const heroImage = gachaSuffix
      ? '<img class="enka-character-image" src="' + esc(iconUrl("UI_Gacha_AvatarImg_" + gachaSuffix)) + '" alt="' + esc(avatarName) + '" loading="lazy" onerror="this.onerror=null;this.src=' + "'" + esc(iconUrl(avatarIcon)) + "'" + '">'
      : image(avatarIcon,"enka-character-image",avatarName);
    // skillDepotId is an internal game-data identifier, not an element name.
    const element = "Genshin Impact · Дүр";
    const skills = Object.values(avatar.skillLevelMap || {}).map(Number).filter(Number.isFinite);
    const talents = (avatar.talentIdList || []).length;
    const roster = Array.isArray(player.showAvatarInfoList) ? player.showAvatarInfoList : [];
    const rosterHtml = roster.length ? '<section class="enka-section"><h3>Showcase-д байршуулсан дүрүүд <small>' + roster.length + '</small></h3><div class="enka-roster-grid">' +
      roster.map((item, index) => {
        const asset = data.characterAssets?.[String(item.avatarId)] || {};
        const name = asset.iconName ? asset.iconName.replace(/^UI_AvatarIcon_/, "").replace(/([a-z])([A-Z])/g, "$1 $2") : "Дүр " + (index + 1);
        return '<button type="button" class="enka-roster-item ' + (index===selected?"active":"") + '" data-enka-avatar-index="' + index + '">' +
          image(asset.sideIconName || asset.iconName, "enka-roster-icon", name) +
          '<span><b>' + esc(name) + '</b><small>Lv. ' + esc(item.level ?? "—") +
          (item.costumeId ? ' · Costume ' + esc(item.costumeId) : '') + '</small></span></button>';
      }).join("") + '</div></section>' : "";
    const playerRows = [
      ["Тоглогчийн нэр", player.nickname], ["UID", uid], ["Signature", player.signature],
      ["Adventure Rank", player.level], ["World Level", player.worldLevel],
      ["Achievement", player.finishAchievementNum], ["Spiral Abyss давхарга", player.towerFloorIndex],
      ["Spiral Abyss өрөө", player.towerLevelIndex], ["Namecard ID", player.namecardId],
      ["Profile Picture Avatar ID", player.profilePicture?.avatarId]
    ].filter(([, value]) => value !== undefined && value !== null && value !== "");
    const playerHtml = '<section class="enka-section"><h3>Аккаунтын мэдээлэл</h3><div class="enka-stats-grid">' +
      playerRows.map(([label, value]) => '<div class="enka-stat-row"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong></div>').join("") +
      '</div></section>';
    const namecards = Array.isArray(player.showNameCardIdList) ? player.showNameCardIdList : [];
    const namecardHtml = namecards.length ? '<section class="enka-section"><h3>Профайл Namecard ID</h3><div class="actions-row">' +
      namecards.map(id => '<span class="pill">' + esc(id) + '</span>').join("") + '</div></section>' : "";
    const rawPayload = esc(JSON.stringify(data, null, 2));
    result.innerHTML = '<div class="enka-shell enka-premium">' +
      '<header class="enka-profile-header"><div class="enka-profile-identity"><span class="enka-kicker">GENSHIN IMPACT · ASIA</span><b>' +
      esc(player.nickname || "Genshin тоглогч") + '</b><span>UID ' + esc(uid) + '</span></div>' +
      '<div class="enka-profile-metrics"><div><b>' + esc(player.level ?? "—") + '</b><span>Adventure Rank</span></div>' +
      '<div><b>' + esc(player.worldLevel ?? "—") + '</b><span>World Level</span></div>' +
      '<div><b>' + esc(player.finishAchievementNum ?? "—") + '</b><span>Achievements</span></div></div></header>' +
      rosterHtml + namecardHtml +
      '<section class="enka-selected-panel"><div class="enka-selected-heading"><div><span class="enka-kicker">SELECTED CHARACTER</span>' +
      '<h2>' + esc(avatarName) + '</h2><span>' + esc(element) + ' · Lv. ' + esc(level) + '</span></div>' +
      '<div class="enka-character-meta"><b>C' + talents + '</b><span>Friendship ' + esc(avatar.fetterInfo?.expLevel ?? "—") + '</span></div></div>' +
      '<div class="enka-character-art">' + heroImage + '</div>' +
      '<div class="enka-character-footer"><span>Авьяас: ' + esc(skills.join(" / ") || "—") + '</span><span>ID ' + esc(avatar.avatarId) + '</span></div></section>' +
      '<section class="enka-section enka-premium-stats"><h3>Combat Attributes</h3><div class="enka-stats-grid">' + statsHtml +
      '</div></section><section class="enka-section"><h3>Weapon</h3>' + weaponHtml +
      '</section><section class="enka-section"><h3>Artifacts <small>' + artifacts.length + '/5</small></h3>' +
      '<div class="enka-artifacts-grid">' + artifactHtml + '</div></section>' +
      '<details class="enka-section"><summary>Түүхий өгөгдөл · Enka.Network</summary><pre class="genshin-json">' + rawPayload + '</pre></details>' +
      '<p class="small muted enka-source-note">Эх сурвалж: Enka.Network · Зөвхөн тоглоомын Showcase-д нийтэд нээлттэй мэдээлэл. Энэ нь бүх эзэмшдэг дүр, inventory, газрын зураг, Resin, Wish History-г агуулдаггүй.</p></div>';
    result.querySelectorAll("[data-enka-avatar-index]").forEach(button => {
      button.addEventListener("click", () => {
        showcaseState.selected = Number(button.dataset.enkaAvatarIndex);
        renderGenshinShowcase(result, showcaseState);
      });
    });
  }
  function bindEvents() {
    // Keep the primary login controls responsive even if a later page widget
    // fails while the remaining event handlers are being initialized.
    document.addEventListener("click", event => {
      const trigger = event.target.closest("#auth-open-btn, #hero-login-btn");
      if (!trigger) return;
      event.preventDefault();
      try {
        openAuthModal("signin");
      } catch (error) {
        const modal = $("auth-modal");
        if (modal) modal.hidden = false;
        const status = $("auth-status-msg");
        if (status) status.textContent = error?.message || "Нэвтрэх цонх нээгдсэнгүй. Хуудсыг дахин ачаална уу.";
      }
    }, true);
    // Capture login submission before any later page initializer can interfere.
    $("auth-form")?.addEventListener("submit", async event => {
      if (state.authMode !== "signin") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const status = $("auth-status-msg");
      const button = $("auth-submit-btn");
      const email = $("auth-email")?.value.trim();
      const password = $("auth-password")?.value || "";
      if (!email || !password) {
        if (status) status.textContent = "Имэйл болон нууц үгээ бүрэн оруулна уу.";
        return;
      }
      if (!state.supabase) {
        if (status) status.textContent = "Нэвтрэлтийн систем ачаалж дуусаагүй байна. Хуудсыг дахин ачаалаад оролдоно уу.";
        return;
      }
      if (button) button.disabled = true;
      if (status) { status.className = "auth-status small"; status.textContent = "Нэвтрэх хүсэлт илгээж байна…"; }
      try {
        const { data, error } = await state.supabase.auth.signInWithPassword({email,password});
        if (error) throw error;
        // Confirm that Supabase actually persisted a session before closing the dialog.
        const sessionResult = await state.supabase.auth.getSession();
        const activeSession = sessionResult?.data?.session || data?.session || null;
        if (!activeSession?.user) {
          throw new Error("Нэвтрэлт баталгаажсан боловч сесс хадгалагдсангүй. Хөтчийн cookie болон site data-г зөвшөөрөөд дахин оролдоно уу.");
        }
        // Treat successful password authentication as the source of truth.
        // Profile/library fetch failures must never roll the UI back to signed-out.
        state.session = activeSession;
        renderAuthUI();
        $("auth-modal").hidden = true;
        try {
          await loadAllData();
        } catch (dataError) {
          showGlobalNotice("Нэвтрэлт амжилттай. Харин хэрэглэгчийн мэдээлэл ачаалахад алдаа гарлаа: " + (dataError?.message || "түр алдаа"), "warn");
        }
        const confirmed = await state.supabase.auth.getSession().catch(() => null);
        if (confirmed?.data?.session?.user) state.session = confirmed.data.session;
        renderAuthUI();
      } catch (error) {
        const message = error?.message || "Нэвтрэхэд алдаа гарлаа.";
        if (status) {
          status.className = "auth-status small error";
          status.textContent = /invalid login credentials/i.test(message) ? "Имэйл эсвэл нууц үг буруу байна." :
            /failed to fetch|networkerror|load failed|timeout/i.test(message) ? "Сервертэй холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу." : message;
        }
      } finally {
        if (button) button.disabled = false;
      }
    }, true);
    document.querySelectorAll("[data-section]").forEach(btn => {
      btn.onclick = () => switchSection(btn.dataset.section);
    });
    document.querySelectorAll("[data-genshin-type]").forEach(btn => {
      btn.onclick = () => {
        genshinState.type = btn.dataset.genshinType;
        document.querySelectorAll("[data-genshin-type]").forEach(tab => tab.classList.toggle("secondary", tab !== btn));
        $("genshin-detail-panel").hidden = true;
        const isBanners = genshinState.type === "banners";
        const isTierList = genshinState.type === "tier-list";
        $("genshin-tier-panel").hidden = !isTierList;
        $("genshin-banners-panel").hidden = !isBanners;
        $("genshin-catalog").hidden = isBanners || isTierList;
        $("genshin-search").parentElement.hidden = isBanners || isTierList;
        if (isTierList) renderGenshinTierList();
        else if (isBanners) renderGenshinBanners(); else loadGenshinCatalog();
      };
    });
    $("genshin-refresh").onclick = () => loadGenshinCatalog();
    $("genshin-banner-region")?.addEventListener("change", event => { genshinBannerState.region = event.target.value; renderGenshinBanners(); });
    $("genshin-banner-search")?.addEventListener("input", renderGenshinBanners);
    ["genshin-tier-search","genshin-tier-rarity","genshin-tier-role","genshin-tier-rank"].forEach(id => {
      const el=$(id); if(el) el.addEventListener(id==="genshin-tier-search"?"input":"change",renderGenshinTierList);
    });
    $("genshin-search").oninput = renderGenshinCatalog;
    $("genshin-catalog").addEventListener("click", event => {
      const button = event.target.closest("[data-genshin-slug]");
      if (button) loadGenshinDetail(button.dataset.genshinSlug);
    });
    $("genshin-detail-close").onclick = () => { $("genshin-detail-panel").hidden = true; };

    document.querySelectorAll("[data-goto]").forEach(btn => {
      btn.onclick = () => switchSection(btn.dataset.goto);
    });

    $("auth-open-btn").onclick = () => openAuthModal("signin");
    $("hero-login-btn").onclick = () => openAuthModal("signin");
    $("auth-password-toggle").onclick = () => {
      const field = $("auth-password");
      const visible = field.type === "text";
      field.type = visible ? "password" : "text";
      $("auth-password-toggle").textContent = visible ? "Харах" : "Нуух";
      $("auth-password-toggle").setAttribute("aria-label", visible ? "Нууц үг харах" : "Нууц үг нуух");
    };
    $("auth-magic-link").onclick = () => openAuthModal("magic");

    $("auth-close-btn").onclick = () => {
      $("auth-modal").hidden = true;
    };
    $("google-signin-btn").onclick = async () => {
      if (!state.supabase) {
        $("auth-status-msg").textContent =
          state.config?.configIssue || "Supabase Auth идэвхжээгүй байна.";
        return;
      }
      const btn = $("google-signin-btn");
      btn.disabled = true;
      $("auth-status-msg").textContent = "Google нэвтрэлт рүү шилжиж байна…";
      try {
        const { error } = await state.supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: location.origin }
        });
        if (error) throw error;
      } catch (err) {
        $("auth-status-msg").textContent = err.message || "Google-ээр нэвтрэхэд алдаа гарлаа.";
        btn.disabled = false;
      }
    };
    document.querySelectorAll("[data-auth-mode]").forEach(btn => {
      btn.onclick = () => openAuthModal(btn.dataset.authMode);
    });

    $("auth-logout-btn").onclick = async () => {
      if (state.supabase) await state.supabase.auth.signOut();
      state.session = null;
      renderAuthUI();
      await loadAllData();
      if (initialSection === "genshin") await loadGenshinCatalog();
    };

    $("auth-form").onsubmit = async e => {
      e.preventDefault();
      if (!state.supabase) {
        $("auth-status-msg").textContent =
          state.config?.configIssue || "Supabase Auth идэвхжээгүй байна (/api/config шалгана уу).";
        return;
      }
      const email = $("auth-email").value.trim();
      const password = $("auth-password").value;
      const btn = $("auth-submit-btn");
      btn.disabled = true;
      $("auth-status-msg").className = "auth-status small";
      $("auth-status-msg").textContent = "Шалгаж байна…";

      try {
        if (state.authMode === "signin") {
          const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;
          state.session = data.session;
          $("auth-modal").hidden = true;
          renderAuthUI();
          await loadAllData();
        } else if (state.authMode === "signup") {
          const { data, error } = await state.supabase.auth.signUp({ email, password });
          if (error) throw error;
          if (data.session) {
            state.session = data.session;
            $("auth-modal").hidden = true;
            renderAuthUI();
            await loadAllData();
            if (!state.userProfile) {
              switchSection("profiles");
              $("account-profile-form").hidden = false;
              $("account-profile-form").scrollIntoView({ behavior: "smooth", block: "start" });
            }
          } else {
            $("auth-status-msg").className = "auth-status small success";
            $("auth-status-msg").textContent = "Баталгаажуулах имэйл илгээлээ. Имэйлээ шалгаад холбоос дээр дарна уу.";
          }
        } else {
          const { error } = await state.supabase.auth.signInWithOtp({
            email,
            options: { emailRedirectTo: location.origin }
          });
          if (error) throw error;
          $("auth-status-msg").className = "auth-status small success";
          $("auth-status-msg").textContent = "Нэвтрэх холбоосыг имэйл рүү илгээлээ. Имэйлээ шалгана уу.";
        }
      } catch (err) {
        $("auth-status-msg").className = "auth-status small error";
        const message = err.message || "Нэвтрэхэд алдаа гарлаа";
        $("auth-status-msg").textContent = /invalid login credentials/i.test(message) ? "Имэйл эсвэл нууц үг буруу байна." : /user already registered/i.test(message) ? "Энэ имэйлээр бүртгэл үүссэн байна. Нэвтрэх хэсгийг ашиглана уу." : /password should be at least/i.test(message) ? "Нууц үг дор хаяж 8 тэмдэгт байх ёстой." : /failed to fetch|networkerror|load failed|timeout/i.test(message) ? "Холболт тасарлаа эсвэл нэвтрэлтийн сервер удаан хариулж байна. Интернэтээ шалгаад дахин оролдоно уу." : message;
      } finally {
        btn.disabled = false;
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

    // Main LOREVERSE account profile
    $("account-favorite-games").addEventListener("change", event => {
      const selected = $("account-favorite-games").querySelectorAll('input[name="account-favorite-game"]:checked');
      if (selected.length > 3 && event.target.matches('input[name="account-favorite-game"]')) {
        event.target.checked = false;
        $("account-profile-msg").textContent = "Дуртай тоглоом 3 хүртэл сонгоно.";
      } else {
        $("account-profile-msg").textContent = "";
      }
    });
    $("account-profile-edit").onclick = () => {
      $("account-profile-form").hidden = false;
      $("account-profile-form").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    $("account-profile-reset").onclick = () => fillAccountProfileForm();
    $("account-profile-form").onsubmit = async e => {
      e.preventDefault();
      if (!state.session) return openAuthModal("signin");
      const msg = $("account-profile-msg");
      const save = $("account-profile-save");
      save.disabled = true;
      msg.textContent = "Үндсэн профайл хадгалж байна…";
      try {
        let avatarUrl = $("account-avatar-url").value.trim();
        const file = $("account-avatar-file").files?.[0];
        if (file) avatarUrl = await uploadToStorage(file, "avatars");
        const favoriteGameIds = Array.from(document.querySelectorAll('input[name="account-favorite-game"]:checked')).map(input => input.value).slice(0, 3);
        const platforms = Array.from(document.querySelectorAll('input[name="account-platform"]:checked')).map(x => x.value);
        const payload = {
          username: $("account-username").value.trim().toLowerCase() || null,
          displayName: $("account-display-name").value.trim(),
          avatarUrl,
          bio: $("account-bio").value.trim(),
          country: $("account-country").value.trim(),
          playerType: $("account-player-type").value,
          favoriteGameIds,
          platforms,
          socialLinks: {
            discord: $("account-discord").value.trim(),
            youtube: $("account-youtube").value.trim(),
            twitch: $("account-twitch").value.trim(),
            steam: $("account-steam").value.trim()
          },
          isPublic: $("account-is-public").value === "true"
        };
        const data = await api("/api/account-profile/me", { method: "PUT", body: JSON.stringify(payload) });
        state.userProfile = data.profile;
        fillAccountProfileForm();
        renderAccountProfile();
        $("account-profile-form").hidden = true;
        msg.textContent = "Үндсэн профайл амжилттай хадгалагдлаа. Дараа нь “Профайл засах” товчоор өөрчилж болно.";
        await loadCommunity();
      } catch (error) {
        msg.textContent = error.message || "Профайл хадгалахад алдаа гарлаа.";
      } finally {
        save.disabled = false;
      }
    };

    // Game Profiles form
    $("toggle-profile-form").onclick = () => {
      if (!state.session) return openAuthModal("signin");
      $("profile-form").reset();
      $("prof-id").value = "";
      $("prof-avatar-clear").hidden = true;
      $("profile-form-msg").textContent = "";
      $("profile-form-title").textContent = "Шинэ LOREVERSE профайл";
      $("profile-form-panel").hidden = !$("profile-form-panel").hidden;
    };
    $("cancel-profile-form").onclick = () => { $("profile-form-panel").hidden = true; };
    $("prof-avatar-file").onchange = () => { $("prof-avatar-clear").hidden = !$("prof-avatar-file").files?.length; };
    $("prof-avatar-clear").onclick = () => { $("prof-avatar-file").value = ""; $("prof-avatar-clear").hidden = true; $("profile-form-msg").textContent = ""; };
    $("prof-game-select").onchange = () => {
      const g = state.catalog.find(x => x.id === $("prof-game-select").value);
      if (g) $("prof-game-name").value = g.name;
      const isGenshin = $("prof-game-select").value === "genshin_impact";
      $("prof-player-id-label").firstChild.textContent = isGenshin ? "Genshin UID" : "Тоглогчийн ID / Genshin UID";
      $("prof-player-id").placeholder = isGenshin ? "9–10 оронтой Genshin UID" : "Тоглоомын хэрэглэгчийн ID";
      $("prof-player-id").inputMode = isGenshin ? "numeric" : "text";
    };
    $("profiles-list").addEventListener("click", e => {
      const btn = e.target.closest("[data-add-game]");
      if (!btn) return;
      const p = state.profiles.find(x => x.id === btn.dataset.addGame);
      if (!p) return;
      $("profile-form").reset();
      $("prof-id").value = "";
      $("prof-display-name").value = p.displayName;
      $("prof-avatar-url").value = p.avatarUrl || "";
      $("prof-is-public").value = p.isPublic ? "true" : "false";
      $("prof-bio").value = p.bio || "";
      $("prof-game-select").value = "custom";
      $("prof-game-name").value = "";
      $("prof-player-id").value = "";
      $("prof-level-rank").value = "";
      $("prof-avatar-clear").hidden = true;
      $("profile-form-title").textContent = "Профайлд тоглоом нэмэх";
      $("profile-form-msg").textContent = "Энэ тоглоом өмнөх LOREVERSE профайлтай ижил нэр, зураг, танилцуулгатай хадгалагдана.";
      $("profile-form-panel").hidden = false;
      $("profile-form-panel").scrollIntoView({ behavior: "smooth" });
    });
    $("profile-form").onsubmit = async e => {
      e.preventDefault();
      $("profile-form-msg").textContent = "Хадгалж байна…";
      try {
        let avatarUrl = $("prof-avatar-url").value.trim();
        const file = $("prof-avatar-file").files?.[0];
        if (file) avatarUrl = await uploadToStorage(file, "avatars");
        const id = $("prof-id").value;
        const payload = {
          displayName: $("prof-display-name").value.trim(),
          gameId: $("prof-game-select").value === "custom" ? "custom" : $("prof-game-select").value,
          gameName: $("prof-game-name").value.trim(),
          playerIdentifier: $("prof-player-id").value.trim(),
          levelRank: $("prof-level-rank").value.trim(), avatarUrl,
          isPublic: $("prof-is-public").value === "true", bio: $("prof-bio").value.trim()
        };
        if (id) await api("/api/profiles/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify(payload) });
        else await api("/api/profiles", { method: "POST", body: JSON.stringify(payload) });
        $("profile-form-panel").hidden = true;
        $("profile-form-msg").textContent = "";
        await Promise.all([loadProfiles(), loadCommunity()]);
        renderDashboard();
      } catch (err) { $("profile-form-msg").textContent = err.message; }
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

    $("steam-link-btn").onclick = async () => {
      if (!state.session) return openAuthModal("signin");
      $("steam-sync-msg").textContent = "Steam баталгаажуулалт руу шилжиж байна…";
      try {
        const data = await api("/api/links/steam/start", { method: "POST" });
        location.href = data.redirectUrl;
      } catch (err) {
        $("steam-sync-msg").textContent = err.message;
      }
    };

    $("steam-unlink-btn").onclick = async () => {
      if (!state.session) return openAuthModal("signin");
      try {
        await api("/api/links/steam", { method: "DELETE" });
        $("steam-sync-msg").textContent = "Steam аккаунтын холболт салгагдлаа.";
        await loadLinks();
      } catch (err) {
        $("steam-sync-msg").textContent = err.message;
      }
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
        await loadMarketplace();
        renderDashboard();
      } catch (err) {
        $("mkt-form-msg").textContent = err.message;
      }
    };
    $("mkt-search-btn").onclick = () => loadMarketplace().catch(err => showGlobalNotice(err.message, "error"));
    const postForm = $("community-post-form");
    if (postForm) postForm.onsubmit = async event => {
      event.preventDefault();
      const submit = $("community-post-submit");
      submit.disabled = true;
      try {
        await api("/api/community/posts",{method:"POST",body:JSON.stringify({
          body:$("community-post-body").value,
          gameSlug:$("community-post-game").value,
          category:$("community-post-category").value
        })});
        postForm.reset();
        await loadCommunity();
        showGlobalNotice("Нийтлэл амжилттай нийтлэгдлээ.","success");
      } catch(err) { showGlobalNotice(err.message,"error"); }
      finally { submit.disabled = false; }
    };
  }

  let supabaseSdkPromise = null;
  async function ensureSupabaseSdk() {
    if (window.supabase?.createClient) return true;
    if (supabaseSdkPromise) return supabaseSdkPromise;
    supabaseSdkPromise = (async () => {
      const sources = [
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js",
        "https://unpkg.com/@supabase/supabase-js@2.49.4/dist/umd/supabase.js"
      ];
      for (const src of sources) {
        try {
          await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            const timeout = window.setTimeout(() => {
              script.remove();
              reject(new Error("Supabase SDK CDN timeout"));
            }, 10000);
            script.src = src;
            script.async = true;
            script.onload = () => { window.clearTimeout(timeout); resolve(); };
            script.onerror = () => { window.clearTimeout(timeout); script.remove(); reject(new Error("Supabase SDK CDN failed")); };
            document.head.appendChild(script);
          });
          if (window.supabase?.createClient) return true;
        } catch {
          // A slow or blocked CDN must not prevent trying the fallback CDN.
        }
      }
      return Boolean(window.supabase?.createClient);
    })();
    try { return await supabaseSdkPromise; }
    finally { if (!window.supabase?.createClient) supabaseSdkPromise = null; }
  }

  async function init() {
    bindEvents();
    // Paint the account/system status immediately; config/catalog startup must not
    // leave the dashboard's static "checking" placeholder visible indefinitely.
    renderDashboard();
    const rawHash = location.hash.replace("#", "");
    const [initialSection, hashQuery] = rawHash.split("?");
    if (["dashboard", "genshin", "library", "profiles", "stats", "marketplace", "community"].includes(initialSection)) {
      switchSection(initialSection);
    }
    if (hashQuery) {
      const params = new URLSearchParams(hashQuery);
      if (params.get("steam_linked") === "1") {
        showGlobalNotice("Steam эзэмшил амжилттай баталгаажлаа.", "ok");
      } else if (params.get("steam_link_error")) {
        showGlobalNotice("Steam эзэмшил баталгаажуулалт амжилтгүй боллоо: " + params.get("steam_link_error"), "error");
      }
    }

    try {
      const [cfg, catalogRes] = await Promise.all([
        api("/api/config", { cache: "no-store" }),
        api("/api/stats/catalog")
      ]);
      state.config = cfg;
      state.catalog = catalogRes.games || [];
      populateGameSelects();
      renderSupportedGames();

      if (!cfg.steamStatsApiConfigured) {
        $("steam-api-status-text").textContent =
          "Серверт Steam API түлхүүр тохируулаагүй байна. Зөвхөн гараар статистик оруулах горим идэвхтэй.";
        $("steam-sync-btn").disabled = true;
      }

      if (!cfg.supabaseConfigured) {
        showGlobalNotice(
          cfg.configIssue ||
            `Supabase Auth (${cfg.projectRef}) тохиргоо дутуу байна (${
              (cfg.missingEnvVars || []).concat(cfg.invalidEnvVars || []).join(", ") || "SUPABASE_ANON_KEY"
            }).`,
          "warn"
        );
      } else if (!(await ensureSupabaseSdk())) {
        showGlobalNotice(
          "Supabase Auth сан CDN-ээс ачаалагдсангүй. Интернэт холболтоо шалгаад хуудсыг дахин ачаална уу.",
          "error"
        );
      } else {
        state.supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
        const { data } = await state.supabase.auth.getSession();
        state.session = data?.session || null;
        state.supabase.auth.onAuthStateChange((_event, session) => {
          state.session = session;
          renderAuthUI();
          loadAllData();
        });
      }

      renderAuthUI();
      await loadAllData();
    } catch (err) {
      showGlobalNotice(err.message || "Системийг ачаалахад алдаа гарлаа", "error");
    }
  }

  init();
})();