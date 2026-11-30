// Hover tip and the system panel (select): constellation, region, sovereignty, planets, stations, monuments, neighbours.

// ---------- hover / selection ----------
const tip = document.getElementById('tip');
function secHtml(i) { return `<span class="sec" style="color:${SECCOL[CIDX[i]]}">${secDisp(SEC[i]).toFixed(1)}</span>`; }
/** A house before the name of the home system, nothing for other systems. @param {number} systemIndex @returns {string} */
function homeMark(systemIndex) { return systemIndex === homeSystem ? `<span class="homem" title="${t('homeSystem')}">⌂</span> ` : ''; }
function setHover(i, px, py) {
  canvas.classList.toggle('over-system', i >= 0);
  if (i !== hover) { hover = i; redraw(); }
  if (i < 0) return hideTip();
  tip.innerHTML = `<b>${NAME[i]}</b> ${secHtml(i)}<div class="sub">${D.consts[CON[i]]} · ${D.regions[REG[i]]}</div>` +
    (i === homeSystem ? `<div><span class="homem">⌂</span> ${t('homeSystem')}</div>` : '') +
    (JOVE[i] ? `<div>◯ ${t('jove')}</div>` : '') +
    buildMonumentTipLines(i) +
    (LIVE && LIVE.inc.has(SYSID[i]) ? `<div><span class="inc">◆</span> ${t('incursion')}</div>` : '') +
    (JB_BY_SYS.has(i) ? `<div>${JB_BY_SYS.get(i).map(g => `<span class="jbm" style="color:${jbColor(g)}">»</span> ${NAME[g.a === i ? g.b : g.a]}`).join(', ')}</div>` : '') +
    (jbDraft >= 0 && i !== jbDraft ? `<div class="${jbLinkError(jbDraft, i) ? 'bad-c' : 'ok-c'}">» ${NAME[jbDraft]}: ${lyText(dist(jbDraft, i))}</div>` : '') +
    (F.origin >= 0 && i !== F.origin ? `<div class="sub">◎ ${NAME[F.origin]}: ${lyText(dist(F.origin, i))}</div>` : '');
  tip.style.display = 'block';
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.min(px + 14, W - tw - 8) + 'px';
  tip.style.top = (py + 16 + th > H ? py - th - 10 : py + 16) + 'px';
}
function hideTip() { tip.style.display = 'none'; }

const info = document.getElementById('info'), infoBody = document.getElementById('infoBody');
function select(i, fly) {
  // the panel is rebuilt on every refresh: stories the reader opened in this system stay open
  const openStories = i === sel ? [...infoBody.querySelectorAll('.mon details')].map(storyDetails => storyDetails.open) : [];
  sel = i;
  document.body.classList.toggle('info-open', i >= 0);
  if (i < 0) { info.classList.remove('show'); redraw(); return; }
  infoBody.innerHTML =
    `<h2>${NAME[i]} ${secHtml(i)}</h2>` +
    (i === homeSystem ? `<span class="badge homeb">⌂ ${t('homeSystem')}</span>` : '') +
    (JOVE[i] ? `<span class="badge">${t('jove')}</span>` : '') +
    `<div class="actions"><button class="wpbtn" data-wp="${i}">${route.wps.includes(i) ? '− ' + t('removeWp') : '+ ' + t('addWp')}</button>` +
    (i !== F.origin ? `<button class="jumpbtn" data-jump="${i}">◎ ${t('jumpHere')}</button>` : '') + '</div>' +
    `<dl class="kv">${kv(t('constellation'), groupLink('c', CON[i]))}${kv(t('region'), groupLink('r', REG[i]))}${jumpRow(i)}${liveRows(i)}${jbRow(i)}</dl>` +
    buildMonumentsSection(i) +
    `<dl class="kv">${kv(t('star'), esc((D.stars[lang] || D.stars.en)[STAR[i]]))}${kv(t('planets'), planetsHtml(i))}` +
    `${kv(t('moons'), fmt(MOONS[i]))}${kv(t('belts'), fmt(BELTS[i]))}</dl>` +
    stationsHtml(i) +
    `<div class="neigh-title">${t('neighbors').replace('{n}', ADJ[i].length)}</div><div class="neigh">` +
    ADJ[i].map(n => `<button data-i="${n}" class="${JOVE[n] ? 'jove' : ''}"${JOVE[n] ? ` title="${t('jove')}"` : ''}>` +
      `<span class="dot" style="background:${SECCOL[CIDX[n]]}"></span>${NAME[n]}</button>`).join('') + '</div>';
  infoBody.querySelectorAll('.mon details').forEach((storyDetails, storyPosition) => { if (openStories[storyPosition]) storyDetails.open = true; });
  info.classList.add('show');
  if (fly) flyTo(X[i], Y[i], Math.max(view.k, fitK * 7)); else redraw();
}
// distance from the jump origin, and whether the chosen ship can land there
function jumpRow(i) {
  if (F.origin < 0 || i === F.origin) return '';
  const d = dist(F.origin, i);
  let status = '';
  if (F.ship >= 0) status = !cynoAllowed(i) ? ` · <span class="bad-c">${t('noCyno')}</span>`
    : d <= jumpRange() ? ` · <span class="ok-c">${t('inRange')}</span>` : ` · <span class="bad-c">${t('outRange')}</span>`;
  return kv(t('distFrom').replace('{s}', NAME[F.origin]), lyText(d) + status);
}
const kv = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
const PCOL = ['#d9b36c', '#a68b6d', '#6fbf5f', '#e0603a', '#8f9be0', '#bfe6ff', '#3f86e0', '#c46ad8', '#9aa3ad', '#b9734a'];
function planetsHtml(i) {
  const c = PLAN[i], total = c.reduce((a, b) => a + b, 0), names = t('planetTypes');
  if (!total) return '0';
  return `${fmt(total)}<div class="chips">` + c.map((n, k) => n ? `<span class="pt"><span class="dot" style="background:${PCOL[k]}"></span>${names[k]} ${n}</span>` : '').join('') + '</div>';
}
function stationsHtml(i) {
  const list = STAT[i];
  if (!list.length) return `<div class="neigh-title">${t('noStations')}</div>`;
  const svcNames = t('services');
  return `<div class="neigh-title">${t('stations').replace('{n}', list.length)}</div><ul class="stations">` + list.map(si => {
    const [name, mask] = D.stations[si];
    const short = name.startsWith(NAME[i] + ' ') ? name.slice(NAME[i].length + 1) : name;
    const svc = svcNames.map((s, b) => mask & (1 << b) ? `<span class="svc">${s}</span>` : '').join('');
    return `<li title="${esc(name)}"><div>${esc(short)}</div>${svc ? `<div class="svcs">${svc}</div>` : ''}</li>`;
  }).join('') + '</ul>';
}
const rawFaction = id => { const f = D.factions[id]; return f ? f[lang] || f.en : `#${id}`; };
const rawOrg = id => LIVE.names.get(id) || `#${id}`;
const factionName = id => esc(rawFaction(id));
// sovereignty owner of a system as a key: 'a<alliance>', 'f<faction>', 'c<corporation>' or 'none'
function sovKey(i) {
  const s = LIVE && LIVE.sov.get(SYSID[i]);
  if (!s) return 'none';
  return s.alliance_id ? 'a' + s.alliance_id : s.faction_id ? 'f' + s.faction_id : s.corporation_id ? 'c' + s.corporation_id : 'none';
}
const sovLabel = key => key === 'none' ? t('unclaimed') : key[0] === 'f' ? rawFaction(+key.slice(1)) : rawOrg(+key.slice(1));
function liveRows(i) {
  if (!LIVE) return kv(t('sov'), `<span class="muted">${liveState === 'fail' ? '—' : '…'}</span>`);
  const id = SYSID[i], f = LIVE.fw.get(id), key = sovKey(i);
  const owner = key === 'none' ? `<span class="muted">${t('unclaimed')}</span>` : esc(sovLabel(key));
  let html = kv(t('sov'), owner);
  if (f) {
    const p = f.victory_points_threshold ? Math.round(100 * f.victory_points / f.victory_points_threshold) : 0;
    const st = (t('fwStatus')[f.contested] || f.contested).replace('{p}', p);
    const ownerNote = f.occupier_faction_id !== f.owner_faction_id ? ` (${t('fwOwner')}: ${factionName(f.owner_faction_id)})` : '';
    html += kv(t('fw'), `${factionName(f.occupier_faction_id)}${ownerNote} · ${st}`);
  }
  const inc = LIVE.inc.get(id);
  if (inc) {
    const parts = [t('incState')[inc.inc.state] || inc.inc.state, t('influence').replace('{p}', Math.round((inc.inc.influence || 0) * 100))];
    if (inc.staging) parts.push(t('staging'));
    if (inc.inc.has_boss) parts.push(t('boss'));
    html += kv(`<span class="inc">◆</span> ${t('incursion')}`, parts.join(' · '));
  }
  return html;
}
