import express from "express";

type PublicStatus = {
  gameId: string;
  gameName: string;
  status: "operational" | "degraded" | "maintenance" | "outage" | "unknown";
  statusLabel: string;
  detail: string;
  sourceName: string;
  sourceUrl: string;
  checkedAt: string | null;
};

const CACHE_MS = 90_000;
let cached: { expiresAt: number; payload: { statuses: PublicStatus[]; updatedAt: string } } | null = null;

const GAMES = [
  { gameId: "cs2", gameName: "Counter-Strike 2" },
  { gameId: "dota2", gameName: "Dota 2" },
  { gameId: "pubg-mobile", gameName: "PUBG Mobile" },
  { gameId: "mobile-legends", gameName: "Mobile Legends" },
  { gameId: "genshin-impact", gameName: "Genshin Impact" },
  { gameId: "valorant", gameName: "VALORANT" },
  { gameId: "free-fire", gameName: "Free Fire" },
  { gameId: "hsr", gameName: "Honkai: Star Rail" },
  { gameId: "lol", gameName: "League of Legends" },
  { gameId: "roblox", gameName: "Roblox" }
];

function statusLabel(status: PublicStatus["status"]): string {
  return ({ operational: "Хэвийн", degraded: "Сааталтай", maintenance: "Засвар үйлчилгээ", outage: "Үйлчилгээ тасарсан", unknown: "Баталгаажаагүй" })[status];
}

async function fetchJson(url: string): Promise<any> {
  const response = await fetch(url, {
    headers: { "accept": "application/json", "user-agent": "LOREVERSE-Game-Intel/1.0" },
    signal: AbortSignal.timeout(6500)
  });
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
  return response.json();
}

function mapIndicator(indicator: unknown): PublicStatus["status"] {
  const value = String(indicator ?? "").toLowerCase();
  if (["none", "operational", "normal"].includes(value)) return "operational";
  if (["minor", "minor_outage", "degraded_performance", "partial_outage", "major"].includes(value)) return "degraded";
  if (["maintenance", "under_maintenance"].includes(value)) return "maintenance";
  if (["critical", "major_outage"].includes(value)) return "outage";
  return "unknown";
}

async function getStatuses() {
  const now = new Date().toISOString();
  const statuses: PublicStatus[] = GAMES.map(game => ({
    ...game, status: "unknown", statusLabel: "Баталгаажаагүй",
    detail: "Энэ тоглоомын албан ёсны машинд уншигдах статусын feed одоогоор холбогдоогүй.",
    sourceName: "Албан ёсны статусын эх сурвалж", sourceUrl: "", checkedAt: null
  }));

  const [roblox, cs2] = await Promise.allSettled([
    fetchJson("https://status.roblox.com/api/v2/summary.json"),
    fetchJson("https://api.steampowered.com/ICSGOServers_730/GetGameServersStatus/v1/")
  ]);

  if (roblox.status === "fulfilled") {
    const summary = roblox.value;
    const indicator = mapIndicator(summary.status?.indicator);
    const components = Array.isArray(summary.components) ? summary.components : [];
    const problemComponents = components.filter((c: any) => c.status && !["operational"].includes(String(c.status).toLowerCase()));
    const item = statuses.find(s => s.gameId === "roblox")!;
    item.status = indicator;
    item.statusLabel = statusLabel(indicator);
    item.detail = problemComponents.length
      ? problemComponents.slice(0, 3).map((c: any) => `${c.name}: ${c.status}`).join(" · ")
      : String(summary.status?.description || "Roblox-ийн албан ёсны статусын хураангуй.");
    item.sourceName = "Roblox Status";
    item.sourceUrl = "https://status.roblox.com/";
    item.checkedAt = now;
  }

  if (cs2.status === "fulfilled") {
    const services = cs2.value?.result?.services;
    const item = statuses.find(s => s.gameId === "cs2")!;
    if (Array.isArray(services) && services.length) {
      const unhealthy = services.filter((service: any) => Number(service.status) > 0);
      item.status = unhealthy.length ? "degraded" : "operational";
      item.statusLabel = statusLabel(item.status);
      item.detail = unhealthy.length
        ? unhealthy.slice(0, 3).map((service: any) => String(service.name || "Steam service")).join(", ") + " — асуудал илэрсэн"
        : "Valve-ийн CS2 Game Coordinator API шалгалт амжилттай.";
      item.sourceName = "Valve Steam Web API";
      item.sourceUrl = "https://api.steampowered.com/ICSGOServers_730/GetGameServersStatus/v1/";
      item.checkedAt = now;
    } else {
      item.detail = "Valve API хариу өгсөн боловч үйлчилгээний жагсаалт танигдсангүй.";
    }
  }

  // Riot publishes official regional notices, not a global uptime probe. Keep it explicitly labeled as notices-only.
  for (const id of ["valorant", "lol"]) {
    const item = statuses.find(s => s.gameId === id)!;
    item.sourceName = "Riot Games Service Status";
    item.sourceUrl = "https://status.riotgames.com/";
    item.detail = "Riot-ийн албан ёсны мэдэгдлийн хуудас. Энэ самбарт бүс нутгийн live feed хараахан холбогдоогүй.";
  }

  return { statuses, updatedAt: now };
}

function widgetHtml() {
  return `<!doctype html><html lang="mn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  *{box-sizing:border-box}body{margin:0;background:transparent;color:#f5f6ff;font:14px system-ui,-apple-system,sans-serif}.wrap{padding:18px;border-radius:16px;background:linear-gradient(135deg,#0c1427,#191531);border:1px solid #ffffff20}.head{display:flex;justify-content:space-between;align-items:end;gap:12px;margin-bottom:14px}.head h2{font-size:20px;margin:0}.head p{font-size:11px;color:#9eabc6;margin:5px 0 0}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.item{padding:12px;border:1px solid #ffffff20;border-radius:12px;background:#ffffff08;min-width:0}.name{font-weight:700;font-size:13px}.state{display:flex;align-items:center;gap:6px;margin-top:7px;font-size:12px}.dot{width:8px;height:8px;border-radius:50%;background:#64748b}.operational .dot{background:#34d399}.degraded .dot,.maintenance .dot{background:#fbbf24}.outage .dot{background:#fb7185}.detail{font-size:10px;color:#aab5cd;line-height:1.5;margin-top:6px}.source{display:block;color:#b9a8ff;text-decoration:none;font-size:10px;margin-top:7px}.foot{font-size:10px;color:#8e9bb6;margin-top:12px}@media(max-width:460px){.grid{grid-template-columns:1fr}.head h2{font-size:17px}}</style></head><body><section class="wrap"><header class="head"><div><h2>Тоглоомын серверийн статус</h2><p>Зөвхөн баталгаажсан эх сурвалжийн төлөв</p></div></header><div id="grid" class="grid"><div class="item">Мэдээлэл ачаалж байна…</div></div><div id="foot" class="foot"></div></section><script>
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  async function load(){const grid=document.getElementById("grid"),foot=document.getElementById("foot");try{const r=await fetch("/api/public/game-intel/status",{cache:"no-store"});if(!r.ok)throw Error("status "+r.status);const d=await r.json();grid.innerHTML=d.statuses.map(s=>'<article class="item '+esc(s.status)+'"><div class="name">'+esc(s.gameName)+'</div><div class="state"><i class="dot"></i><strong>'+esc(s.statusLabel)+'</strong></div><div class="detail">'+esc(s.detail)+'</div>'+(s.sourceUrl?'<a class="source" target="_blank" rel="noopener" href="'+esc(s.sourceUrl)+'">Эх сурвалж: '+esc(s.sourceName)+'</a>':'')+'</article>').join("");foot.textContent="Сүүлд шалгасан: "+new Date(d.updatedAt).toLocaleString("mn-MN")+" · 90 секунд тутам шинэчилнэ"}catch(e){grid.innerHTML='<div class="item">Статусын мэдээллийг түр татаж чадсангүй.</div>';foot.textContent="Холболтын алдаа. Дараа дахин шалгана."}}
  load();setInterval(load,90000);
  </script></body></html>`;
}

export function createGameIntelRouter() {
  const router = express.Router();
  router.get("/status", async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
    try {
      if (cached && cached.expiresAt > Date.now()) return res.json(cached.payload);
      const payload = await getStatuses();
      cached = { expiresAt: Date.now() + CACHE_MS, payload };
      res.json(payload);
    } catch {
      res.status(503).json({ error: "Тоглоомын статусын мэдээллийг түр татаж чадсангүй." });
    }
  });
  router.get("/widget", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=60");
    res.type("html").send(widgetHtml());
  });
  return router;
}
