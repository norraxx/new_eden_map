// Filters (F): security, planets, moons, belts, stations, sovereignty, faction warfare, incursions, monuments, jump range.

// ---------- filters ----------
// sec: 'h' | 'l' | 'n'; planets: planet type indexes (all required); station: -1 = any station, 0..3 = service bits
// secMin/secMax: the security slider, in tenths (-10 … 10 = -1.0 … 1.0, as the game shows it)
const F = { sec: new Set(), secMin: -10, secMax: 10, planets: new Set(), moons: 0, belts: 0, station: new Set(), sov: '', fw: '', inc: false,
            monuments: new Set(), ship: -1, jdc: 5, origin: -1 };   // monuments: the chosen MONUMENT_CATEGORIES

// jump drives: base range in light years (EVE University wiki); Jump Drive Calibration adds 20% per level
const SHIP_BASE = [4.0, 3.5, 3.75, 3.5, 4.0, 3.0, 3.0, 5.0, 5.0];   // order matches t('ships')
const POCHVEN = D.regions.indexOf('Pochven');
try {
  const saved = JSON.parse(localStorage.getItem('eveMapJump') || '{}');
  if (saved.jdc >= 1 && saved.jdc <= 5) F.jdc = saved.jdc;
  if (saved.ship >= -1 && saved.ship < SHIP_BASE.length) F.ship = saved.ship;
} catch (e) {}
const saveJump = () => { try { localStorage.setItem('eveMapJump', JSON.stringify({ ship: F.ship, jdc: F.jdc })); } catch (e) {} };
const jumpOn = () => F.ship >= 0 && F.origin >= 0;
const jumpRange = () => SHIP_BASE[F.ship] * (1 + 0.2 * F.jdc);
const dist = (a, b) => Math.hypot(X[a] - X[b], Y[a] - Y[b], HGT[a] - HGT[b]);
// cynos cannot be lit in highsec or Pochven, so jump drives cannot land there
const cynoAllowed = i => secDisp(SEC[i]) < 0.5 && REG[i] !== POCHVEN;
const MATCH = new Uint8Array(N);
let filterActive = false, matchCount = 0;
const secCat = i => { const d = secDisp(SEC[i]); return d >= 0.5 ? 'h' : d > 0 ? 'l' : 'n'; };
function matches(i) {
  if (F.sec.size && !F.sec.has(secCat(i))) return 0;
  if (secRangeOn()) { const d = Math.round(secDisp(SEC[i]) * 10); if (d < F.secMin || d > F.secMax) return 0; }
  for (const k of F.planets) if (!(PLAN[i][k] > 0)) return 0;
  if (MOONS[i] < F.moons || BELTS[i] < F.belts) return 0;
  if (F.station.size) {
    if (!STAT[i].length) return 0;
    let mask = 0; for (const si of STAT[i]) mask |= D.stations[si][1];
    for (const b of F.station) if (b >= 0 && !(mask & (1 << b))) return 0;
  }
  if (F.sov && (!LIVE || sovKey(i) !== F.sov)) return 0;
  if (F.fw) {
    const f = LIVE && LIVE.fw.get(SYSID[i]);
    if (!f || (F.fw !== 'any' && String(f.occupier_faction_id) !== F.fw)) return 0;
  }
  if (F.inc && !(LIVE && LIVE.inc.has(SYSID[i]))) return 0;
  if (F.monuments.size && !hasChosenMonument(i)) return 0;
  if (jumpOn() && (i === F.origin || !cynoAllowed(i) || dist(F.origin, i) > jumpRange())) return 0;
  return 1;
}
const secRangeOn = () => F.secMin > -10 || F.secMax < 10;
function computeMatches() {
  filterActive = !!(F.sec.size || secRangeOn() || F.planets.size || F.moons > 0 || F.belts > 0 || F.station.size || F.sov || F.fw || F.inc || F.monuments.size || jumpOn());
  matchCount = 0;
  for (let i = 0; i < N; i++) matchCount += (MATCH[i] = filterActive ? matches(i) : 0);
  renderFilterResults();
  redraw();
}
function renderFilterChips() {
  const chip = (g, v, label, on, dot, tip, cls) =>
    `<button class="fchip${cls ? ' ' + cls : ''}${on ? ' on' : ''}" aria-pressed="${on}" data-f="${g}" data-v="${v}"${tip ? ` data-tip="${tip}"` : ''}>` +
    `${dot ? `<span class="dot" style="background:${dot}"></span>` : ''}${label}</button>`;
  $('fSec').innerHTML = [['h', 'secHigh', SECCOL[9], 'tipSecH'], ['l', 'secLow', SECCOL[4], 'tipSecL'], ['n', 'secNull', SECCOL[0], 'tipSecN']]
    .map(([v, k, c, tip]) => chip('sec', v, t(k), F.sec.has(v), c, tip)).join('');
  $('fPlanets').innerHTML = t('planetTypes').map((n, k) => chip('planets', k, n, F.planets.has(k), PCOL[k])).join('');
  $('fStation').innerHTML = [t('anyStation'), ...t('services')].map((n, k) => chip('station', k - 1, n, F.station.has(k - 1))).join('');
  $('fJdc').innerHTML = [1, 2, 3, 4, 5].map(l => chip('jdc', l, String(l), F.jdc === l)).join('');
  let incN = 0; if (LIVE) for (const sid of LIVE.inc.keys()) if (BY_SID.has(sid)) incN++;
  // incursions: one chip draws them on the map, the other filters the systems
  $('fInc').innerHTML = optChip('inc') + (LIVE ? chip('inc', 1, `${t('incChip')} (${fmt(incN)})`, F.inc, INC_COL, 'tipIncF', 'c-inc')
                                               : `<span class="muted">${liveState === 'fail' ? '—' : '…'}</span>`);
  renderMonumentChips();
}
// on/off chips for map layers (they change only the drawing, never the filter results)
const OPT_CHIPS = {
  jove: ['chipJove', 'tipJove', 'c-jove', '<span class="ic-ring"></span>'],
  mon: ['chipMon', 'tipMon', 'c-mon', '<span class="ic-mon"></span>'],
  dim: ['optDim', 'tipDim', '', ''],
  regions: ['optRegions', 'tipRegions', '', ''],
  inc: ['chipIncShow', 'tipIncShow', 'c-inc', '<span class="ic-dia"></span>'],
  terr: ['chipTerr', 'tipTerr', 'c-terr', '<span class="ic-terr"></span>'],
  jb: ['optJb', 'tipJb', 'c-jb', '<svg class="ic-arc" width="18" height="8" viewBox="0 0 18 8" aria-hidden="true"><path d="M1 7Q4.5 0 8 7" fill="none" stroke="rgb(61,220,132)" stroke-width="1.6"/><path d="M10 7Q13.5 0 17 7" fill="none" stroke="rgb(255,77,77)" stroke-width="1.6"/></svg>'],
};
function optChip(k) {
  const [label, tip, cls, icon] = OPT_CHIPS[k], dep = k === 'dim' && !opt.jove;
  return `<button class="fchip ${cls}${opt[k] ? ' on' : ''}${dep ? ' dep' : ''}" aria-pressed="${opt[k]}" data-o="${k}" data-tip="${tip}">${icon}${t(label)}</button>`;
}
function renderMapOpts() {
  $('mapOpts').innerHTML = ['jove', 'dim', 'mon', 'regions', 'terr', 'jb'].map(optChip).join('') +
    `<button class="linkbtn gear" id="jbOpen" data-tip="jbTitle">⚙ ${t('jbManage')}</button>`;
}
function toggleOpt(k) {
  if (k === 'dim' && !opt.jove) opt.jove = opt.dim = true;   // dimming needs the observatories shown, so turn both on
  else opt[k] = !opt[k];
  saveOpts(); renderMapOpts(); renderFilterChips(); redraw();
  if (k === 'terr' && opt.terr) showTerritory();
}
$('mapOpts').addEventListener('click', e => {
  if (e.target.closest('#jbOpen')) return openJbDialog();
  const c = e.target.closest('[data-o]'); if (c) toggleOpt(c.dataset.o);
});
function renderLiveSelects() {
  const sovSel = $('fSov'), fwSel = $('fFw');
  if (!LIVE) {
    for (const s of [sovSel, fwSel]) { s.innerHTML = `<option value="">${liveState === 'fail' ? '—' : '…'}</option>`; s.disabled = true; }
    return;
  }
  const sc = new Map(), fc = new Map(); let fwTotal = 0;
  for (let i = 0; i < N; i++) {
    const k = sovKey(i); sc.set(k, (sc.get(k) || 0) + 1);
    const f = LIVE.fw.get(SYSID[i]);
    if (f) { fwTotal++; fc.set(f.occupier_faction_id, (fc.get(f.occupier_faction_id) || 0) + 1); }
  }
  // alphabetical (in the current language), "unclaimed" first
  const coll = new Intl.Collator(loc(), { sensitivity: 'base', numeric: true });
  const owners = [...sc].map(([k, n]) => [k, n, sovLabel(k)])
    .sort((a, b) => (b[0] === 'none') - (a[0] === 'none') || coll.compare(a[2], b[2]));
  sovSel.innerHTML = `<option value="">${t('any')}</option>` +
    owners.map(([k, n, label]) => `<option value="${k}">${esc(label)} (${fmt(n)})</option>`).join('');
  fwSel.innerHTML = `<option value="">${t('any')}</option><option value="any">${t('anyFw')} (${fmt(fwTotal)})</option>` +
    [...fc].sort((a, b) => b[1] - a[1]).map(([id, n]) => `<option value="${id}">${esc(t('occupiedBy').replace('{f}', rawFaction(id)))} (${fmt(n)})</option>`).join('');
  sovSel.disabled = fwSel.disabled = false;
  // a chosen owner may have disappeared after a refresh
  sovSel.value = F.sov; if (sovSel.value !== F.sov) F.sov = '';
  fwSel.value = F.fw; if (fwSel.value !== F.fw) F.fw = '';
}
function renderFilterResults() {
  $('fcount').textContent = filterActive ? `(${fmt(matchCount)})` : '';
  $('fMatches').textContent = filterActive ? (matchCount ? t('matches').replace('{n}', fmt(matchCount)) : t('noMatches')) : '';
  $('fReset').hidden = !filterActive;
  $('fListBox').hidden = !filterActive || !matchCount;
  renderFilterList();
}
function renderFilterList() {
  if (!$('fListBox').open || !filterActive) return;
  const LIMIT = 300; let items = [];
  if (jumpOn()) {   // nearest first, with the distance instead of the region
    for (let i = 0; i < N; i++) if (MATCH[i]) items.push(i);
    const o = F.origin;
    items = items.map(i => [i, dist(o, i)]).sort((a, b) => a[1] - b[1]).slice(0, LIMIT);
  } else {
    for (const i of SORTED) if (MATCH[i]) { items.push([i]); if (items.length === LIMIT) break; }
  }
  $('fList').innerHTML = items.map(([i, d]) =>
    `<button class="fitem" data-i="${i}"><span class="dot" style="background:${SECCOL[CIDX[i]]}"></span>${NAME[i]}` +
    `${JOVE[i] ? `<span class="jr" title="${t('jove')}"></span>` : ''}${F.monuments.size ? buildMonumentListLabel(i) : ''}` +
    `<span class="rg">${d !== undefined ? lyText(d) : D.regions[REG[i]]}</span></button>`).join('') +
    (matchCount > LIMIT ? `<div class="muted" style="padding:4px 6px">${t('more').replace('{n}', fmt(matchCount - LIMIT))}</div>` : '');
}
const lyText = d => `${d.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${t('ly')}`;
function renderJump() {
  const names = t('ships'), mult = 1 + 0.2 * F.jdc;
  $('fShip').innerHTML = `<option value="-1">${t('shipNone')}</option>` +
    names.map((n, k) => `<option value="${k}">${n} — ${lyText(SHIP_BASE[k] * mult)}</option>`).join('');
  $('fShip').value = String(F.ship);
  const o = $('fOrigin');
  if (F.origin < 0) o.innerHTML = `<span class="muted">${t('pickOrigin')}</span>`;
  else o.innerHTML = `${t('origin')}: <b>${NAME[F.origin]}</b> <button class="linkbtn" id="fOriginX" title="${t('reset')}">×</button>` +
    (F.ship >= 0 ? ` · ${t('range')} ${lyText(jumpRange())}` : '');
}
// make a system the jump origin (from the system panel button, or the selected system when a ship is picked)
function setOrigin(i) {
  F.origin = i;
  renderJump(); computeMatches();
  if (sel >= 0) select(sel, false);
  if (i >= 0 && F.ship < 0) { $('filters').open = true; $('fShip').focus(); }
}
function renderFilters() { renderJump(); renderFilterChips(); renderLiveSelects(); renderFilterResults(); }

$('filters').addEventListener('click', e => {
  const c = e.target.closest('.fchip');
  if (e.target.id === 'fOriginX') return setOrigin(-1);
  if (c && c.dataset.o) return toggleOpt(c.dataset.o);
  if (c) {
    if (c.dataset.f === 'inc') F.inc = !F.inc;
    else if (c.dataset.f === 'mon') toggleMonumentCategory(c.dataset.v);
    else if (c.dataset.f === 'jdc') { F.jdc = +c.dataset.v; saveJump(); renderJump(); }
    else {
      const set = F[c.dataset.f], v = c.dataset.f === 'sec' ? c.dataset.v : +c.dataset.v;
      set.has(v) ? set.delete(v) : set.add(v);
    }
    renderFilterChips(); computeMatches(); return;
  }
  const it = e.target.closest('.fitem');
  if (it) select(+it.dataset.i, true);
});
for (const key of ['moons', 'belts']) {
  const el = $('f' + key[0].toUpperCase() + key.slice(1));
  el.addEventListener('input', () => { F[key] = Math.max(0, parseInt(el.value, 10) || 0); computeMatches(); });
}
$('fShip').addEventListener('change', e => {
  F.ship = +e.target.value; saveJump();
  if (F.ship >= 0 && F.origin < 0 && sel >= 0) F.origin = sel;   // picking a ship uses the selected system as the origin
  renderJump(); computeMatches();
  if (sel >= 0) select(sel, false);
});
$('fSov').addEventListener('change', e => { F.sov = e.target.value; computeMatches(); });
$('fFw').addEventListener('change', e => { F.fw = e.target.value; computeMatches(); });
$('fListBox').addEventListener('toggle', renderFilterList);

// security slider: the track is the game's security colours, the parts outside the range are darkened
const secMinEl = $('fSecMin'), secMaxEl = $('fSecMax');
$('srTrack').style.background = `linear-gradient(to right, ${SECCOL[0]} 0%, ${SECCOL[0]} 50%, ` +
  SECCOL.slice(1).map((c, k) => `${c} ${55 + k * 5}%`).join(', ') + ')';
const secText = v => `<span style="color:${SECCOL[v <= 0 ? 0 : v]}">${(v / 10).toFixed(1)}</span>`;
function renderSecRange() {
  secMinEl.value = F.secMin; secMaxEl.value = F.secMax;
  $('srOutL').style.width = (F.secMin + 10) * 5 + '%';
  $('srOutR').style.width = (10 - F.secMax) * 5 + '%';
  $('srMin').innerHTML = secText(F.secMin); $('srMax').innerHTML = secText(F.secMax);
  // when the thumbs meet, the one that can still move away goes on top (the upper one near -1.0, the lower one near 1.0)
  const minTop = F.secMin > 0;
  secMinEl.style.zIndex = minTop ? 2 : 1; secMaxEl.style.zIndex = minTop ? 1 : 2;
}
for (const el of [secMinEl, secMaxEl]) el.addEventListener('input', () => {
  let lo = +secMinEl.value, hi = +secMaxEl.value;
  if (lo > hi) { if (el === secMinEl) hi = lo; else lo = hi; }   // the thumbs push each other instead of crossing
  F.secMin = lo; F.secMax = hi;
  renderSecRange(); computeMatches();
});
renderSecRange();
$('fReset').addEventListener('click', () => {
  F.sec.clear(); F.planets.clear(); F.station.clear(); F.monuments.clear(); F.moons = F.belts = 0; F.sov = F.fw = ''; F.inc = false; F.origin = -1;
  F.secMin = -10; F.secMax = 10; renderSecRange();
  $('fMoons').value = $('fBelts').value = '';
  renderJump(); renderFilterChips(); renderLiveSelects(); computeMatches();
  if (sel >= 0) select(sel, false);
});

infoBody.addEventListener('click', e => {
  const w = e.target.closest('button[data-wp]');
  if (w) { const i = +w.dataset.wp; return route.wps.includes(i) ? removeWaypoint(i) : addWaypoint(i); }
  const j = e.target.closest('button[data-jump]');
  if (j) return setOrigin(+j.dataset.jump);
  const g = e.target.closest('button[data-group]');
  if (g) return setGroup(g.dataset.group, +g.dataset.id);
  const b = e.target.closest('button[data-i]'); if (b) select(+b.dataset.i, true);
});
document.getElementById('infoClose').onclick = () => select(-1);
