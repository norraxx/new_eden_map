// Ansiblex jump gates: the saved list, owners, the gates dialog, drawing a gate by hand, arcs on the map.

// ---------- Ansiblex jump gates ----------
// ESI has no public list of them, so the map keeps its own: gates drawn on the map or pasted as a list,
// saved in this browser (localStorage) so they survive a reload.
const JB = { gates: [] };   // gate: { a, b, owner: alliance id (0 = take it from sovereignty), use }
let jbAlly = '';                                   // whose gates routes may use: '' none, '*' every gate in the list, or an alliance id
let JB_ADJ = new Map(), JB_BY_SYS = new Map();     // system -> systems reachable by a usable gate / system -> every known gate there
let TERR = [], TERR_EDGES = [];                    // sovereignty of the chosen alliance: its systems, and gates between two of them
const pairKey = (a, b) => a < b ? a * N + b : b * N + a;
function loadJb() {
  JB.gates = [];
  try {
    const d = JSON.parse(localStorage.getItem('eveMapJB') || 'null');
    if (d && Array.isArray(d.gates)) {
      for (const [sa, sb, owner] of d.gates) {
        const a = BY_SID.get(sa), b = BY_SID.get(sb);
        if (a !== undefined && b !== undefined && a !== b) JB.gates.push({ a, b, owner: +owner || 0 });
      }
    }
  } catch (e) {}
  try { jbAlly = localStorage.getItem('eveMapAlly') || ''; } catch (e) {}
  // leftovers of the EVE SSO login that the page no longer has
  try { localStorage.removeItem('eveMapSSO'); localStorage.removeItem('eveMapSSOPending'); } catch (e) {}
}
function saveJb() {
  try {
    localStorage.setItem('eveMapJB', JSON.stringify({ v: 1, gates: JB.gates.map(g => [SYSID[g.a], SYSID[g.b], g.owner]) }));
  } catch (e) {}
}
const saveAlly = () => { try { localStorage.setItem('eveMapAlly', jbAlly); } catch (e) {} };
const sovAlliance = i => ((LIVE && LIVE.sov.get(SYSID[i])) || {}).alliance_id || 0;
// owner of a gate: the alliance it was drawn for, otherwise whoever holds sovereignty in its systems
const gateOwner = g => g.owner || sovAlliance(g.a) || sovAlliance(g.b);
const allyName = id => (LIVE && LIVE.names.get(+id)) || `#${id}`;
function rebuildJb() {
  JB_ADJ = new Map(); JB_BY_SYS = new Map();
  const add = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v);
  for (const g of JB.gates) {
    g.use = jbAlly === '*' || (jbAlly !== '' && String(gateOwner(g)) === jbAlly);
    add(JB_BY_SYS, g.a, g); add(JB_BY_SYS, g.b, g);
    if (g.use) { add(JB_ADJ, g.a, g.b); add(JB_ADJ, g.b, g.a); }
  }
  TERR = []; TERR_EDGES = [];
  const ally = jbAlly && jbAlly !== '*' ? +jbAlly : 0;
  if (ally && LIVE) {
    const own = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (sovAlliance(i) === ally) { own[i] = 1; TERR.push(i); }
    // long gates (over 3 LY on the map, ~2% of them) would paint wide bands across empty space, so they are left out
    for (let e = 0; e < M; e++) {
      const a = E[2 * e], b = E[2 * e + 1];
      if (own[a] && own[b] && Math.hypot(X[a] - X[b], Y[a] - Y[b]) <= 3) TERR_EDGES.push(a, b);
    }
  }
}
// fly to the chosen alliance's space, unless some of it is already on screen
function showTerritory() {
  if (!TERR.length || !opt.terr) return;
  if (TERR.some(i => SX[i] > 0 && SX[i] < W && SY[i] > 0 && SY[i] < H)) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of TERR) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]); }
  fitBox(x0, y0, x1, y1);
}
// gates, alliance or sovereignty changed: rebuild, re-route, redraw
function jbChanged() {
  rebuildJb(); renderJbUI();
  if (jbDlg.open) fillJbText(false);
  if (route.wps.length) { computeRoute(); renderRoute(); }
  if (sel >= 0) select(sel, false); else redraw();
}
// one record per system pair; a record with a known owner is not replaced by one without
function mergeGates(list) {
  const m = new Map(JB.gates.map(g => [pairKey(g.a, g.b), g]));
  let added = 0;
  for (const g of list) {
    const k = pairKey(g.a, g.b), old = m.get(k);
    if (!old) added++;
    if (!old || g.owner || !old.owner) m.set(k, g);
  }
  JB.gates = [...m.values()];
  return added;
}
// any line with two system names: "1DQ1-A » 8QT-H4 - Name", "1DQ1-A 8QT-H4", "1DQ1-A,8QT-H4", "1DQ1-A <-> 8QT-H4" …
function parseGateList(text) {
  const out = [], bad = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const found = [];
    for (const tok of line.split(/[\s,;|»«→←↔⇄⇒<>=]+/)) {
      const i = byName.get(tok.toLowerCase());
      if (i !== undefined && !found.includes(i)) { found.push(i); if (found.length === 2) break; }
    }
    if (found.length === 2) out.push({ a: found[0], b: found[1], owner: 0 }); else bad.push(line.trim());
  }
  return { out, bad };
}
function jbRow(i) {
  const list = JB_BY_SYS.get(i);
  if (!list) return '';
  return kv(`<span class="jbm">»</span> ${t('ansiblex')}`, list.map(g => {
    const o = g.a === i ? g.b : g.a, own = gateOwner(g);
    return `<span class="jbgate"><b style="color:${jbColor(g)}">»</b> <button class="link" data-i="${o}">${NAME[o]}</button>` +
      (own ? ` <span class="muted">· ${esc(allyName(own))}</span>` : '') + '</span>';
  }).join(''));
}

// alliance pickers (route panel + dialog): alliances owning known gates first, then the other sovereignty holders
function allyOptions() {
  const coll = new Intl.Collator(loc(), { sensitivity: 'base', numeric: true });
  const cnt = new Map();
  for (const g of JB.gates) { const o = gateOwner(g); if (o) cnt.set(o, (cnt.get(o) || 0) + 1); }
  const withG = [...cnt].map(([id, n]) => [String(id), `${allyName(id)} (${fmt(n)})`]);
  const others = new Set();
  if (LIVE) for (const s of LIVE.sov.values()) if (s.alliance_id && !cnt.has(s.alliance_id)) others.add(s.alliance_id);
  const oth = [...others].map(id => [String(id), allyName(id)]);
  if (jbAlly && jbAlly !== '*' && !withG.some(o => o[0] === jbAlly) && !oth.some(o => o[0] === jbAlly)) oth.push([jbAlly, allyName(jbAlly)]);
  const opts = l => l.sort((a, b) => coll.compare(a[1], b[1])).map(([v, s]) => `<option value="${v}">${esc(s)}</option>`).join('');
  return `<option value="">${esc(t('allyNone'))}</option>` +
    (JB.gates.length || jbAlly === '*' ? `<option value="*">${esc(t('allyAll').replace('{n}', fmt(JB.gates.length)))}</option>` : '') +
    (withG.length ? `<optgroup label="${esc(t('allyWith'))}">${opts(withG)}</optgroup>` : '') +
    (oth.length ? `<optgroup label="${esc(t('allyOther'))}">${opts(oth)}</optgroup>` : '');
}
function renderJbUI() {
  const html = allyOptions();
  for (const s of [$('rtAlly'), $('jbAlly')]) { s.innerHTML = html; s.value = jbAlly; }
  const use = JB.gates.reduce((n, g) => n + (g.use ? 1 : 0), 0);
  const terr = TERR.length ? t('terrN').replace('{n}', fmt(TERR.length)) : '';
  $('rtTerr').textContent = terr;
  $('jbStatus').innerHTML = (JB.gates.length ? esc(t('jbKnown').replace('{n}', fmt(JB.gates.length)).replace('{u}', fmt(use)))
      : `<span class="muted">${esc(t('jbNone'))}</span>`) + (terr ? `<div>${esc(terr)}</div>` : '');
  renderJbList();
}
for (const s of ['rtAlly', 'jbAlly']) $(s).addEventListener('change', e => { jbAlly = e.target.value; saveAlly(); jbChanged(); showTerritory(); });

// another open tab of the map changed the gates or the alliance
window.addEventListener('storage', e => { if (e.key === 'eveMapJB' || e.key === 'eveMapAlly') { loadJb(); jbChanged(); } });

// ---------- Ansiblex dialog: the saved gates as an editable list ----------
const jbDlg = $('jbDlg'), jbText = $('jbText');
let jbTextDirty = false;   // the list is being edited: don't overwrite it until it is saved
const gateListText = () => JB.gates.map(g => `${NAME[g.a]} » ${NAME[g.b]}`).sort((a, b) => a.localeCompare(b)).join('\n');
function fillJbText(force) {
  if (!force && jbTextDirty) return;
  jbText.value = gateListText(); jbTextDirty = false;
}
function openJbDialog() {
  renderJbUI(); fillJbText(true); impMsg('');
  jbPickFrom = -1; jbFrom.value = jbTo.value = ''; renderJbPick(); jbAddMsg('');
  closeCtx(); hideHtip(); collapseControlsOnPhone();
  if (!jbDlg.open) jbDlg.showModal();
  if (!isPhone()) jbFrom.focus();   // on a phone this would pop the keyboard up over the dialog
}
function impMsg(text, cls = '') { const el = $('jbImpMsg'); el.textContent = text; el.className = 'jb-msg ' + cls; }
$('rtJb').addEventListener('click', openJbDialog);
$('jbClose').addEventListener('click', () => jbDlg.close());
jbDlg.addEventListener('click', e => {   // a click on the backdrop closes it
  const r = jbDlg.getBoundingClientRect();
  if (e.target === jbDlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) jbDlg.close();
});
jbText.addEventListener('input', () => { jbTextDirty = true; });
// "Save": the list becomes exactly what is in the box (a deleted line removes its gate);
// gates that were already there keep their owner
$('jbImport').addEventListener('click', () => {
  const { out, bad } = parseGateList(jbText.value);
  const old = new Map(JB.gates.map(g => [pairKey(g.a, g.b), g])), list = new Map();
  for (const g of out) { const k = pairKey(g.a, g.b); if (!list.has(k)) list.set(k, old.get(k) || g); }
  JB.gates = [...list.values()];
  if (JB.gates.length && !jbAlly) { jbAlly = '*'; saveAlly(); }   // pasted gates are meant to be used
  saveJb(); jbChanged(); fillJbText(true);
  impMsg(t('impDone').replace('{n}', fmt(JB.gates.length)) +
    (bad.length ? ' · ' + t('impBad').replace('{n}', fmt(bad.length)) + ': ' + bad.slice(0, 3).join(' | ') + (bad.length > 3 ? ' …' : '') : ''),
    bad.length ? 'err' : 'ok');
});
$('jbCopy').addEventListener('click', async () => {
  const text = jbText.value.trim();
  if (!text) return;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {}
  if (!ok) { jbText.focus(); jbText.select(); }   // no clipboard access: leave it selected for Ctrl+C
  impMsg(ok ? t('copied') : '', 'ok');
});
$('jbClear').addEventListener('click', () => {
  if (!JB.gates.length || !confirm(t('clearAsk'))) return;
  JB.gates = []; saveJb(); jbChanged(); fillJbText(true); impMsg('');
});

// saved gates as cards; a click on a system closes the dialog and shows the system on the map
function renderJbList() {
  const coll = new Intl.Collator(loc(), { numeric: true });
  const list = JB.gates.slice().sort((x, y) => coll.compare(NAME[x.a], NAME[y.a]) || coll.compare(NAME[x.b], NAME[y.b]));
  const sys = i => `<button class="jsys" data-i="${i}" title="${esc(t('showOnMap'))}"><span class="dot" style="background:${SECCOL[CIDX[i]]}"></span>${NAME[i]}</button>`;
  $('jbList').innerHTML = list.length ? list.map(g => {
    const own = gateOwner(g), col = jbColor(g);
    return `<div class="jbrow" style="border-inline-start-color:${col}">${sys(g.a)}<b class="jbm" style="color:${col}">»</b>${sys(g.b)}` +
      `<span class="jmeta">${lyText(dist(g.a, g.b))}${own ? ' · ' + esc(allyName(own)) : ''}</span>` +
      `<button class="jx" data-k="${pairKey(g.a, g.b)}" title="${esc(t('jbRemove').replace('{a}', NAME[g.a]).replace('{b}', NAME[g.b]))}">×</button></div>`;
  }).join('') : `<div class="muted">${esc(t('jbNone'))}</div>`;
  $('jbClear').hidden = !list.length;
}
$('jbList').addEventListener('click', e => {
  const x = e.target.closest('.jx'); if (x) return removeJb(+x.dataset.k);
  const s = e.target.closest('.jsys'); if (s) { jbDlg.close(); select(+s.dataset.i, true); }
});

// typing a gate: "From" offers systems where an Ansiblex can stand, "To" the ones within its reach (nearest first);
// the chosen "From" turns into a chip, choosing "To" adds the gate
const jbFrom = $('jbFrom'), jbTo = $('jbTo'), jbSug = $('jbSug'), jbFromChip = $('jbFromChip');
let jbPickFrom = -1, jbSugList = [], jbSugActive = -1, jbSugFor = null;
function jbAddMsg(text, cls = '') { const el = $('jbAddMsg'); el.textContent = text; el.className = 'jb-msg ' + cls; }
function renderJbPick() {
  jbFromChip.hidden = jbPickFrom < 0; jbFrom.hidden = jbPickFrom >= 0;
  if (jbPickFrom >= 0) jbFromChip.innerHTML = `<span class="dot" style="background:${SECCOL[CIDX[jbPickFrom]]}"></span>${NAME[jbPickFrom]}` +
    `<button type="button" class="tx" title="${esc(t('reset'))}">×</button>`;
}
function jbCandidates(input) {
  const q = input.value.trim().toLowerCase(), out = [];
  if (input === jbFrom) {
    if (q) for (const i of SORTED) if (LOWER[i].startsWith(q) && !jbSiteError(i)) { out.push([i]); if (out.length === 6) break; }
    return out;
  }
  if (jbPickFrom < 0) return out;
  for (let i = 0; i < N; i++)
    if (i !== jbPickFrom && (!q || LOWER[i].startsWith(q)) && !jbLinkError(jbPickFrom, i)) out.push([i, dist(jbPickFrom, i)]);
  return out.sort((a, b) => a[1] - b[1]).slice(0, 6);
}
function updJbSug() { [...jbSug.children].forEach((el, n) => el.classList.toggle('active', n === jbSugActive)); }
function closeJbSug() { jbSug.classList.remove('open'); jbSugList = []; jbSugActive = -1; }
function renderJbSug(input) {
  jbSugFor = input; jbSugList = jbCandidates(input); jbSugActive = jbSugList.length ? 0 : -1;
  const q = input.value.trim();
  jbSug.innerHTML = jbSugList.map(([i, d]) => `<div class="sg" role="option" data-i="${i}">` +
    `<span class="dot" style="background:${SECCOL[CIDX[i]]}"></span>` +
    `<span class="nm"><b>${NAME[i].slice(0, q.length)}</b>${NAME[i].slice(q.length)}</span>` +
    `<span class="sv" style="color:${SECCOL[CIDX[i]]}">${secDisp(SEC[i]).toFixed(1)}</span>` +
    `<span class="rg">${d !== undefined ? lyText(d) + ' · ' : ''}${esc(D.regions[REG[i]])}</span></div>`).join('');
  jbSug.classList.toggle('open', jbSugList.length > 0);
  updJbSug();
}
function jbChoose(i) {
  if (jbSugFor === jbFrom) {
    jbPickFrom = i; jbFrom.value = ''; renderJbPick(); closeJbSug(); jbAddMsg('');
    jbTo.focus(); renderJbSug(jbTo);
  } else {
    const a = jbPickFrom;
    jbPickFrom = -1; jbTo.value = ''; renderJbPick(); closeJbSug();
    connectJb(a, i);
    jbAddMsg(t('jbAdded').replace('{a}', NAME[a]).replace('{b}', NAME[i]), 'ok');
    jbFrom.focus();
  }
}
// Enter: the highlighted suggestion, or the exact name typed (saying why it can't be used)
function jbEnter(input) {
  if (jbSugFor === input && jbSugActive >= 0 && jbSug.classList.contains('open')) return jbChoose(jbSugList[jbSugActive][0]);
  const q = input.value.trim().toLowerCase();
  if (!q) return jbAddMsg('');
  // the exact name, or else the first system starting with it: either way, say why it isn't offered
  const i = byName.has(q) ? byName.get(q) : SORTED.find(j => LOWER[j].startsWith(q));
  if (i === undefined) return jbAddMsg(t('notFound'), 'err');
  const err = input === jbFrom ? jbSiteError(i) : jbPickFrom < 0 ? t('jbFromFirst') : jbLinkError(jbPickFrom, i);
  if (err) return jbAddMsg(err, 'err');
  jbSugFor = input; jbChoose(i);
}
function clearJbFrom() { jbPickFrom = -1; renderJbPick(); closeJbSug(); jbFrom.focus(); }
for (const inp of [jbFrom, jbTo]) {
  inp.addEventListener('input', () => {
    jbAddMsg('');
    if (inp === jbTo && jbPickFrom < 0) { closeJbSug(); return jbAddMsg(t('jbFromFirst'), 'err'); }
    renderJbSug(inp);
  });
  inp.addEventListener('focus', () => { if (inp === jbTo ? jbPickFrom >= 0 : inp.value.trim()) renderJbSug(inp); });
  inp.addEventListener('blur', closeJbSug);
  inp.addEventListener('keydown', e => {
    const open = jbSugFor === inp && jbSug.classList.contains('open');
    if (e.key === 'ArrowDown' && open) { e.preventDefault(); jbSugActive = (jbSugActive + 1) % jbSugList.length; updJbSug(); }
    else if (e.key === 'ArrowUp' && open) { e.preventDefault(); jbSugActive = (jbSugActive - 1 + jbSugList.length) % jbSugList.length; updJbSug(); }
    else if (e.key === 'Enter') { e.preventDefault(); jbEnter(inp); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); closeJbSug(); }
    else if (e.key === 'Backspace' && inp === jbTo && !inp.value && jbPickFrom >= 0) { e.preventDefault(); clearJbFrom(); }
  });
}
jbSug.addEventListener('pointerdown', e => e.preventDefault());   // keep focus in the input while clicking
jbSug.addEventListener('click', e => { const el = e.target.closest('.sg'); if (el) jbChoose(+el.dataset.i); });
jbSug.addEventListener('pointermove', e => {
  const el = e.target.closest('.sg'); if (!el) return;
  const n = [...jbSug.children].indexOf(el); if (n !== jbSugActive) { jbSugActive = n; updJbSug(); }
});
jbFromChip.addEventListener('click', e => { if (e.target.closest('.tx')) clearJbFrom(); });
// Esc with the suggestions open closes only them, not the dialog
jbDlg.addEventListener('cancel', e => { if (jbSug.classList.contains('open')) { e.preventDefault(); closeJbSug(); } });


// ---------- drawing Ansiblex gates by hand ----------
// game rules (Ansiblex Jump Bridge, type 35841): up to 5 LY between the pair, one per system,
// only where a player sovereignty hub can be (nullsec outside Pochven and NPC space)
const JB_RANGE = 5;
let jbDraft = -1;   // the system the new gate starts from
const jbNullsec = i => secDisp(SEC[i]) <= 0 && REG[i] !== POCHVEN;
function jbSiteError(i) {
  const s = LIVE && LIVE.sov.get(SYSID[i]);
  if (!jbNullsec(i) || (s && s.faction_id && !s.alliance_id)) return t('jbNotNull');
  if (JB_BY_SYS.has(i)) return t('jbHasGate').replace('{s}', NAME[i]);
  return '';
}
const jbLinkError = (a, b) => jbSiteError(b) || (dist(a, b) > JB_RANGE ? t('jbTooFar').replace('{d}', lyText(dist(a, b))) : '');
function renderJbDraft() {
  const el = $('jbDraftBar');
  el.hidden = jbDraft < 0;
  if (jbDraft >= 0) $('jbDraftText').textContent = t('jbDraft').replace('{a}', NAME[jbDraft]);
}
function startJbDraft(i) { jbDraft = i; renderJbDraft(); redraw(); }
function cancelJbDraft() { jbDraft = -1; renderJbDraft(); redraw(); }
function connectJb(a, b) {
  if (a < 0 || jbLinkError(a, b)) return;
  // a hand-drawn gate belongs to the alliance chosen for routes (or, with none chosen, to whoever holds the system)
  mergeGates([{ a, b, owner: jbAlly && jbAlly !== '*' ? +jbAlly : 0 }]);
  if (!jbAlly) { jbAlly = '*'; saveAlly(); }
  jbDraft = -1; renderJbDraft();
  saveJb(); jbChanged();
}
function removeJb(key) {
  JB.gates = JB.gates.filter(g => pairKey(g.a, g.b) !== key);
  saveJb(); jbChanged();
}
$('jbDraftX').addEventListener('click', cancelJbDraft);


// an Ansiblex gate as an arc (always bent to the same side, so both directions draw the same curve)
function arcPath(a, b) {
  if (a > b) [a, b] = [b, a];
  const x1 = SX[a], y1 = SY[a], x2 = SX[b], y2 = SY[b];
  ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2 - (y2 - y1) * 0.18, (y1 + y2) / 2 + (x2 - x1) * 0.18, x2, y2);
}
