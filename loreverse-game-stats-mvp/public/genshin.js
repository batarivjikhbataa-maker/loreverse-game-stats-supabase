(function () {
  "use strict";
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function renderProfileDetails(profile, details, container) {
    const g = details || {};
    const g = d.genshin;
    const fmt = (v, suffix="") => v == null ? "—" : (typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1)) : esc(v)) + suffix;
    const characters = Array.isArray(g.characters) ? g.characters : [];
    const statLabel = {hp:"Max HP",atk:"ATK",def:"DEF",elementalMastery:"Elemental Mastery",critRate:"CRIT Rate",critDmg:"CRIT DMG",energyRecharge:"Energy Recharge",physicalDamage:"Physical DMG Bonus",pyroDamage:"Pyro DMG Bonus",electroDamage:"Electro DMG Bonus",hydroDamage:"Hydro DMG Bonus",dendroDamage:"Dendro DMG Bonus",anemoDamage:"Anemo DMG Bonus",geoDamage:"Geo DMG Bonus",cryoDamage:"Cryo DMG Bonus"};
    const percentKeys = new Set(["critRate","critDmg","energyRecharge","physicalDamage","pyroDamage","electroDamage","hydroDamage","dendroDamage","anemoDamage","geoDamage","cryoDamage"]);
    const fmtStat = (key,value) => value == null ? "—" : percentKeys.has(key) ? (Number(value) * (Math.abs(Number(value)) <= 1.5 ? 100 : 1)).toFixed(1) + "%" : Number(value).toLocaleString("en-US",{maximumFractionDigits:1});
    const selectedCharacter = characters[0] || null;
    const tabHtml = characters.map((c,i) => '<button type="button" class="enka-avatar-tab' + (i===0?' active':'') + '" data-enka-character="' + i + '" aria-label="Дүр ' + (i+1) + '"><span class="enka-avatar-fallback">' + esc(String(c.avatarId || i+1).slice(-2)) + '</span></button>').join("");
    const renderCharacter = (c,index) => {
      if (!c) return '<div class="empty-box">Нийтийн Showcase-д дүр байхгүй байна.</div>';
      const st=c.stats||{}, weapon=c.weapon||{}, arts=Array.isArray(c.artifacts)?c.artifacts:[];
      const totalStats=["hp","atk","def","elementalMastery","critRate","critDmg","energyRecharge","physicalDamage","pyroDamage","electroDamage","hydroDamage","dendroDamage","anemoDamage","geoDamage","cryoDamage"];
      const statHtml=totalStats.filter(k=>st[k]!=null).map(k=>{
        const baseKey=k==="hp"?"baseHp":k==="atk"?"baseAtk":k==="def"?"baseDef":null;
        const base=baseKey?st[baseKey]:null;
        const extra=base!=null?Number(st[k])-Number(base):null;
        return '<div class="enka-stat-row"><span>' + esc(statLabel[k]||k) + '</span><strong>' + esc(fmtStat(k,st[k])) + (base!=null?'<small>' + esc(fmtStat(k,base)) + ' base · +' + esc(fmtStat(k,extra)) + '</small>':'') + '</strong></div>';
      }).join("");
      const weaponHtml=weapon.id?'<div class="enka-weapon">' + (weapon.icon?'<img class="enka-equip-icon" src="https://enka.network/ui/' + esc(weapon.icon) + '.png" alt="" loading="lazy" onerror="this.hidden=true">':'') + '<div><strong>Weapon ID ' + esc(weapon.id) + '</strong><span>Lv. ' + esc(weapon.level??"—") + ' · R' + esc(weapon.refinement??"—") + ' · ' + esc(weapon.rarity??"—") + '★</span></div></div>':'<p class="muted" style="padding:12px 16px">Зэвсгийн мэдээлэл байхгүй.</p>';
      const artifactHtml=arts.map((a,i)=>{
        const main=a.mainStat||{}, subs=Array.isArray(a.substats)?a.substats:[];
        const mainVal=main.value==null?"—":(Number(main.value)<=1.5? (Number(main.value)*100).toFixed(1)+"%":Number(main.value).toLocaleString("en-US",{maximumFractionDigits:1}));
        return '<article class="enka-artifact"><header>' + (a.icon?'<img class="enka-artifact-icon" src="https://enka.network/ui/' + esc(a.icon) + '.png" alt="" loading="lazy" onerror="this.hidden=true">':'<span class="enka-artifact-icon">✦</span>') + '<div><strong>Artifact ' + (i+1) + '</strong><span>+' + Math.max(0,Number(a.level||0)-1) + ' · ' + esc(a.rarity??"—") + '★</span></div></header><div class="enka-mainstat"><span>' + esc(main.propId||"Main stat") + '</span><b>' + esc(mainVal) + '</b></div><div class="enka-substats">' + (subs.length?subs.map(x=>'<div><span>' + esc(x.propId||"Substat") + '</span><b>' + esc(Number(x.value)<=1.5?(Number(x.value)*100).toFixed(1)+"%":Number(x.value).toLocaleString("en-US",{maximumFractionDigits:1})) + '</b></div>').join(""):'<div>Дэд үзүүлэлт байхгүй</div>') + '</div></article>';
      }).join("");
      return '<div class="enka-character-title"><span>CHARACTER DETAILS · ' + (index+1) + '</span><h2>Character ID ' + esc(c.avatarId??"—") + ' <small>Lv. ' + esc(c.level??"—") + '</small></h2><span>Constellation C' + esc(c.constellation??0) + ' · Friendship ' + esc(c.friendship??"—") + ' · Ascension ' + esc(c.ascension??"—") + '</span></div><section class="enka-section"><h3>Character Stats</h3><div class="enka-stats-grid">' + (statHtml||'<p class="muted" style="padding:12px">Үзүүлэлт байхгүй.</p>') + '</div></section><section class="enka-section"><h3>Weapons</h3>' + weaponHtml + '</section><section class="enka-section"><h3>Artifacts <small>' + arts.length + '/5</small></h3><div class="enka-artifacts-grid">' + (artifactHtml||'<p class="muted">Artifact мэдээлэл байхгүй.</p>') + '</div></section><details class="enka-section"><summary class="enka-details-summary">Talent болон нэмэлт мэдээлэл</summary><div class="enka-talent-list">' + Object.entries(c.talentLevels||{}).map(([id,level])=>'<span>Talent ' + esc(id) + ' · Lv. ' + esc(level) + '</span>').join("") + '</div></details>';
    };
    const content = '<section class="enka-shell"><header class="enka-topline"><div><strong>GENSHIN IMPACT · CHARACTER DETAILS</strong><span>' + esc(g.nickname || p.displayName || "Traveler") + ' · UID ' + esc(g.uid) + ' · ' + esc(g.adventureRank!=null?"AR "+g.adventureRank:"AR —") + ' · WL ' + esc(g.worldLevel??"—") + '</span></div><span>SHOWCASE ' + characters.length + '</span></header><nav class="enka-avatar-strip" aria-label="Дүр сонгох">' + (tabHtml||'<span class="muted">Showcase хоосон байна.</span>') + '</nav><div id="enka-selected-character">' + renderCharacter(selectedCharacter,0) + '</div><p class="enka-source-note small muted">Эх сурвалж: Enka.Network · Зөвхөн нээлттэй Character Showcase-д байршуулсан мэдээлэл.</p></section>';
    box.innerHTML = content;
    box.querySelectorAll("[data-enka-character]").forEach(button => button.addEventListener("click", () => {
      const index = Number(button.dataset.enkaCharacter);
      box.querySelectorAll(".enka-avatar-tab").forEach(tab => tab.classList.toggle("active", tab === button));
      const target = box.querySelector("#enka-selected-character");
      if (target && characters[index]) target.innerHTML = renderCharacter(characters[index], index);
    }));
  }

  window.LoreverseGenshin = Object.freeze({ renderProfileDetails });
})();
