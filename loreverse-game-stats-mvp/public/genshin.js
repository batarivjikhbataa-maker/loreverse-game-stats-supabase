(function () {
  "use strict";
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function renderProfileDetails(p, details, box) {
    const g = details || {};
    const fmt = (v, suffix="") => v == null ? "—" : (typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1)) : esc(v)) + suffix;
    const characters = Array.isArray(g.characters) ? g.characters : [];
    const statLabel = {hp:"Нийт HP",atk:"Нийт довтолгоо (ATK)",def:"Нийт хамгаалалт (DEF)",elementalMastery:"Элемент эзэмшил",critRate:"Крит. магадлал",critDmg:"Крит. гэмтэл",energyRecharge:"Энерги цэнэглэлт",physicalDamage:"Биеийн гэмтлийн бонус",pyroDamage:"Галын гэмтлийн бонус",electroDamage:"Цахилгааны гэмтлийн бонус",hydroDamage:"Усны гэмтлийн бонус",dendroDamage:"Байгалийн гэмтлийн бонус",anemoDamage:"Салхины гэмтлийн бонус",geoDamage:"Газрын гэмтлийн бонус",cryoDamage:"Мөсний гэмтлийн бонус"};
    const propLabels = {FIGHT_PROP_HP:"HP",FIGHT_PROP_HP_PERCENT:"HP хувь",FIGHT_PROP_ATTACK:"Довтолгоо",FIGHT_PROP_ATTACK_PERCENT:"Довтолгооны хувь",FIGHT_PROP_DEFENSE:"Хамгаалалт",FIGHT_PROP_DEFENSE_PERCENT:"Хамгаалалтын хувь",FIGHT_PROP_CRITICAL:"Крит. магадлал",FIGHT_PROP_CRITICAL_HURT:"Крит. гэмтэл",FIGHT_PROP_CHARGE_EFFICIENCY:"Энерги цэнэглэлт",FIGHT_PROP_ELEMENT_MASTERY:"Элемент эзэмшил",FIGHT_PROP_PHYSICAL_ADD_HURT:"Биеийн гэмтэл",FIGHT_PROP_FIRE_ADD_HURT:"Галын гэмтэл",FIGHT_PROP_ELEC_ADD_HURT:"Цахилгааны гэмтэл",FIGHT_PROP_WATER_ADD_HURT:"Усны гэмтэл",FIGHT_PROP_GRASS_ADD_HURT:"Байгалийн гэмтэл",FIGHT_PROP_WIND_ADD_HURT:"Салхины гэмтэл",FIGHT_PROP_ROCK_ADD_HURT:"Газрын гэмтэл",FIGHT_PROP_ICE_ADD_HURT:"Мөсний гэмтэл"};
    const slotLabels = {EQUIP_BRACER:"Цэцэг",EQUIP_NECKLACE:"Өд",EQUIP_SHOES:"Цаг",EQUIP_RING:"Аяга",EQUIP_DRESS:"Титэм"};
    const fmtProp = (key,value) => {
      const label = propLabels[key] || String(key || "Үзүүлэлт").replace(/^FIGHT_PROP_/,"").replaceAll("_"," ");
      const n = Number(value);
      const percent = /PERCENT|CRITICAL|CHARGE_EFFICIENCY|ADD_HURT/.test(key || "");
      const shown = Number.isFinite(n) ? (percent && Math.abs(n)<=1.5 ? (n*100).toFixed(1)+"%" : n.toLocaleString("en-US",{maximumFractionDigits:1})) : esc(value);
      return {label,shown};
    };
    const characterName = c => {
      const key = String(c.assetName || "").replace(/^UI_AvatarIcon_/,"").replace(/_(?:[A-Z]\\d+|Costume\\d+).*$/,"");
      const names = {RaidenShogun:"Raiden Shogun",KamisatoAyaka:"Kamisato Ayaka",KamisatoAyato:"Kamisato Ayato",KaedeharaKazuha:"Kaedehara Kazuha",SangonomiyaKokomi:"Sangonomiya Kokomi",HuTao:"Hu Tao",YaeMiko:"Yae Miko",AratakiItto:"Arataki Itto",KujouSara:"Kujou Sara",YunJin:"Yun Jin",ShikanoinHeizou:"Shikanoin Heizou",TravelerBoy:"Aether",TravelerGirl:"Lumine"};
      return names[key] || key.replace(/([a-z])([A-Z])/g,"$1 $2") || "Genshin дүр";
    };
    const percentKeys = new Set(["critRate","critDmg","energyRecharge","physicalDamage","pyroDamage","electroDamage","hydroDamage","dendroDamage","anemoDamage","geoDamage","cryoDamage"]);
    const fmtStat = (key,value) => value == null ? "—" : percentKeys.has(key) ? (Number(value) * (Math.abs(Number(value)) <= 1.5 ? 100 : 1)).toFixed(1) + "%" : Number(value).toLocaleString("en-US",{maximumFractionDigits:1});
    const selectedCharacter = characters[0] || null;
    const tabHtml = characters.map((c,i) => '<button type="button" class="enka-avatar-tab' + (i===0?' active':'') + '" data-enka-character="' + i + '" aria-label="' + esc(c.name || ("Дүр "+(i+1))) + '"><span class="enka-avatar-fallback">✦</span></button>').join("");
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
      const weaponHtml=weapon.id?'<div class="enka-weapon">' + (weapon.icon?'<img class="enka-equip-icon" src="https://enka.network/ui/' + esc(weapon.icon) + '.png" alt="" loading="lazy" onerror="this.hidden=true">':'') + '<div><strong>Зэвсэг</strong><span>Lv. ' + esc(weapon.level??"—") + ' · R' + esc(weapon.refinement??"—") + ' · ' + esc(weapon.rarity??"—") + '★</span></div></div>':'<p class="muted" style="padding:12px 16px">Зэвсгийн мэдээлэл байхгүй.</p>';
      const artifactHtml=arts.map((a,i)=>{
        const main=a.mainStat||{}, subs=Array.isArray(a.substats)?a.substats:[];
        const mainVal=main.value==null?"—":(Number(main.value)<=1.5? (Number(main.value)*100).toFixed(1)+"%":Number(main.value).toLocaleString("en-US",{maximumFractionDigits:1}));
        return '<article class="enka-artifact"><header>' + (a.icon?'<img class="enka-artifact-icon" src="https://enka.network/ui/' + esc(a.icon) + '.png" alt="" loading="lazy" onerror="this.hidden=true">':'<span class="enka-artifact-icon">✦</span>') + '<div><strong>' + esc(slotLabels[a.slot] || ("Artifact "+(i+1))) + '</strong><span>+' + Math.max(0,Number(a.level||0)-1) + ' · ' + esc(a.rarity??"—") + '★</span></div></header><div class="enka-mainstat"><span>' + esc(fmtProp(main.propId,main.value).label) + '</span><b>' + esc(mainVal) + '</b></div><div class="enka-substats">' + (subs.length?subs.map(x=>'<div><span>' + esc(fmtProp(x.propId,x.value).label) + '</span><b>' + esc(Number(x.value)<=1.5?(Number(x.value)*100).toFixed(1)+"%":Number(x.value).toLocaleString("en-US",{maximumFractionDigits:1})) + '</b></div>').join(""):'<div>Дэд үзүүлэлт байхгүй</div>') + '</div></article>';
      }).join("");
      return '<div class="enka-character-title"><span>CHARACTER DETAILS · ' + (index+1) + '</span><h2>Character ID ' + esc(c.avatarId??"—") + ' <small>Lv. ' + esc(c.level??"—") + '</small></h2><span>Constellation C' + esc(c.constellation??0) + ' · Friendship ' + esc(c.friendship??"—") + ' · Ascension ' + esc(c.ascension??"—") + '</span></div><section class="enka-section"><h3>Дүрийн үзүүлэлт</h3><div class="enka-stats-grid">' + (statHtml||'<p class="muted" style="padding:12px">Үзүүлэлт байхгүй.</p>') + '</div></section><section class="enka-section"><h3>Weapons</h3>' + weaponHtml + '</section><section class="enka-section"><h3>Artifacts <small>' + arts.length + '/5</small></h3><div class="enka-artifacts-grid">' + (artifactHtml||'<p class="muted">Artifact мэдээлэл байхгүй.</p>') + '</div></section><details class="enka-section"><summary class="enka-details-summary">Talent болон нэмэлт мэдээлэл</summary><div class="enka-talent-list">' + Object.entries(c.talentLevels||{}).map(([id,level])=>'<span>Talent ' + esc(id) + ' · Lv. ' + esc(level) + '</span>').join("") + '</div></details>';
    };
    const content = '<section class="enka-shell"><header class="enka-topline"><div><strong>GENSHIN IMPACT · ДҮРИЙН МЭДЭЭЛЭЛ</strong><span>' + esc(g.nickname || p.displayName || "Traveler") + ' · UID ' + esc(g.uid) + ' · ' + esc(g.adventureRank!=null?"AR "+g.adventureRank:"AR —") + ' · WL ' + esc(g.worldLevel??"—") + '</span></div><span>SHOWCASE ' + characters.length + '</span></header><nav class="enka-avatar-strip" aria-label="Дүр сонгох">' + (tabHtml||'<span class="muted">Showcase хоосон байна.</span>') + '</nav><div id="enka-selected-character">' + renderCharacter(selectedCharacter,0) + '</div><p class="enka-source-note small muted">Эх сурвалж: Enka.Network · Зөвхөн нээлттэй Character Showcase-д байршуулсан мэдээлэл.</p></section>';
    box.innerHTML = content;
    const ids = characters.map(c => String(c.avatarId || "")).filter(id => /^\\d{5,12}$/.test(id));
    if (ids.length) {
      fetch("/api/genshin/character-assets?ids=" + encodeURIComponent([...new Set(ids)].join(",")), {headers:{Accept:"application/json"}})
        .then(response => response.ok ? response.json() : null)
        .then(payload => {
          const assets = payload && payload.assets || {};
          characters.forEach((c,index) => {
            const asset = assets[String(c.avatarId)];
            if (!asset || !asset.iconName) return;
            c.assetName = asset.iconName;
            c.name = characterName(c);
            const button = box.querySelector('[data-enka-character="' + index + '"]');
            if (button) button.innerHTML = '<img class="enka-avatar-image" src="https://enka.network/ui/' + esc(asset.iconName) + '.png" alt="' + esc(c.name) + '" loading="lazy">';
            const selected = box.querySelector("#enka-selected-character");
            if (selected && index === 0) selected.innerHTML = renderCharacter(c,index);
          });
        }).catch(() => {});
    }
    box.querySelectorAll("[data-enka-character]").forEach(button => button.addEventListener("click", () => {
      const index = Number(button.dataset.enkaCharacter);
      box.querySelectorAll(".enka-avatar-tab").forEach(tab => tab.classList.toggle("active", tab === button));
      const target = box.querySelector("#enka-selected-character");
      if (target && characters[index]) target.innerHTML = renderCharacter(characters[index], index);
    }));
  }

  window.LoreverseGenshin = Object.freeze({ renderProfileDetails });
})();
