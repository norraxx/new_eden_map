// Route: waypoints joined by the shortest or the safest path, the route panel, the route drawn on the map.

// ---------- route: waypoints joined by the shortest or the safest path (stargates, plus usable Ansiblex gates) ----------
// segs: one path per leg; broken: legs with no path; jb: Ansiblex jumps; gateOnly: jumps the same route takes without them
// risky: lowsec/nullsec systems on the route; shortest: jumps of the shortest route (differs from jumps only in 'safe' mode)
const route = { wps: [], segs: [], broken: [], jumps: 0, jb: 0, gateOnly: 0, risky: 0, shortest: 0 };
const isGate = (a, b) => ADJ[a].includes(b);
// 'short': the fewest jumps; 'safe': stay in highsec wherever possible. Remembered in this browser.
let routeMode = 'short';
try { if (localStorage.getItem('eveMapRouteMode') === 'safe') routeMode = 'safe'; } catch (e) {}
const saveRouteMode = () => { try { localStorage.setItem('eveMapRouteMode', routeMode); } catch (e) {} };
// everything below highsec (shown security under 0.5) counts as unsafe: lowsec, nullsec, Pochven
const RISKY = new Uint8Array(N);
for (let i = 0; i < N; i++) RISKY[i] = secCat(i) === 'h' ? 0 : 1;
// safest path, Dijkstra: entering an unsafe system costs more than the longest possible route, so the path has
// the fewest unsafe systems first and the fewest jumps second — it leaves highsec only when there is no way around
function safePath(a, b, useJb) {
  const RISK = N + 1;
  const cost = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [];   // binary min-heap of cost * N + system
  const push = k => {
    let i = heap.length; heap.push(k);
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p] <= k) break; heap[i] = heap[p]; i = p; }
    heap[i] = k;
  };
  const pop = () => {
    const top = heap[0], k = heap.pop(), n = heap.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && heap[c + 1] < heap[c]) c++;
        if (heap[c] >= k) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = k;
    }
    return top;
  };
  cost[a] = 0; push(a);
  while (heap.length) {
    const k = pop(), u = k % N, d = (k - u) / N;
    if (d > cost[u]) continue;   // an outdated heap entry
    if (u === b) { const p = [b]; for (let x = b; x !== a;) { x = prev[x]; p.push(x); } return p.reverse(); }
    const jb = useJb && JB_ADJ.get(u);
    for (const v of jb ? ADJ[u].concat(jb) : ADJ[u]) {
      const nd = d + 1 + RISKY[v] * RISK;
      if (nd < cost[v]) { cost[v] = nd; prev[v] = u; push(nd * N + v); }
    }
  }
  return null;
}
// 'short' mode is a breadth-first search: a stargate jump and an Ansiblex jump cost the same
function gatePath(a, b, useJb = true, mode = routeMode) {
  if (a === b) return [a];
  if (mode === 'safe') return safePath(a, b, useJb);
  const prev = new Int32Array(N).fill(-1); prev[a] = a;
  const q = [a];
  for (let h = 0; h < q.length; h++) {
    const u = q[h], jb = useJb && JB_ADJ.get(u);
    for (const v of jb ? ADJ[u].concat(jb) : ADJ[u]) {
      if (prev[v] >= 0) continue;
      prev[v] = u;
      if (v === b) { const p = [b]; for (let x = b; x !== a;) { x = prev[x]; p.push(x); } return p.reverse(); }
      q.push(v);
    }
  }
  return null;   // e.g. Pochven or Jove space: not connected by gates
}
function computeRoute() {
  route.segs = []; route.broken = []; route.jumps = 0; route.jb = 0; route.gateOnly = 0; route.risky = 0; route.shortest = 0;
  const w = route.wps;
  if (w.length === 1) route.segs.push([w[0]]);
  for (let k = 0; k + 1 < w.length; k++) {
    const p = gatePath(w[k], w[k + 1]);
    if (!p) { route.broken.push([w[k], w[k + 1]]); continue; }
    route.segs.push(p); route.jumps += p.length - 1;
    for (let j = 1; j < p.length; j++) if (!isGate(p[j - 1], p[j])) route.jb++;
    // what the detour costs: the same leg by the shortest path
    route.shortest += routeMode === 'safe' ? gatePath(w[k], w[k + 1], true, 'short').length - 1 : p.length - 1;
  }
  if (route.jb) for (let k = 0; k + 1 < w.length; k++) { const p = gatePath(w[k], w[k + 1], false); if (p) route.gateOnly += p.length - 1; }
  let last = -1;   // a waypoint ends one leg and starts the next: count it once
  for (const s of route.segs) for (const i of s) { if (i !== last) route.risky += RISKY[i]; last = i; }
}
function saveRoute() { try { localStorage.setItem('eveMapRoute', JSON.stringify(route.wps.map(i => SYSID[i]))); } catch (e) {} }
function loadRoute() {
  try {
    const ids = JSON.parse(localStorage.getItem('eveMapRoute') || '[]');
    route.wps = ids.map(id => BY_SID.get(id)).filter(i => i !== undefined);
  } catch (e) {}
  computeRoute();
}
function routeChanged() { computeRoute(); saveRoute(); renderRoute(); if (sel >= 0) select(sel, false); redraw(); }
/** @param {number} systemIndex @returns {void} */
function addWaypoint(systemIndex) {
  if (!route.wps.length && homeSystem >= 0) route.wps.push(homeSystem);   // a new route starts from the home system
  if (route.wps[route.wps.length - 1] !== systemIndex) route.wps.push(systemIndex);
  routeChanged();
}
function removeWaypoint(i) { route.wps = route.wps.filter(x => x !== i); routeChanged(); }
/** "Route from": drops the current route (home included) and starts a new one here. @param {number} systemIndex @returns {void} */
function startRouteFrom(systemIndex) { route.wps = [systemIndex]; routeChanged(); }


const routeEl = $('route');
function renderRoute() {
  const w = route.wps;
  routeEl.hidden = !w.length;
  if (!w.length) return;
  const fin = w[w.length - 1], wpSet = new Set(w);
  for (const b of $('rtMode').querySelectorAll('[data-m]')) {
    const on = b.dataset.m === routeMode;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  }
  const sum = [route.jb
    ? t('jumpsJb').replace('{n}', fmt(route.jumps)).replace('{b}', fmt(route.jb)).replace('{g}', fmt(route.gateOnly))
    : t('jumpsN').replace('{n}', fmt(route.jumps))];
  if (route.jumps && route.risky) sum.push(t('routeRisky').replace('{d}', fmt(route.risky)));
  if (route.shortest < route.jumps) sum.push(t('routeShortest').replace('{s}', fmt(route.shortest)));   // only in 'safe' mode
  $('rtJumps').textContent = sum.join(' · ');
  $('rtWps').innerHTML = w.map((systemIndex, waypointPosition) =>
    `<span class="wp">${waypointPosition === w.length - 1 ? '<span class="plusm">+</span>' : `<span class="sqm" style="background:${SECCOL[CIDX[systemIndex]]}"></span>`}` +
    `<button class="go" data-i="${systemIndex}">${waypointPosition + 1}. ${homeMark(systemIndex)}${NAME[systemIndex]}</button>` +
    `<button class="rm" data-k="${waypointPosition}" title="${t('removeWp')}">×</button></span>`).join('');
  // one square per system, coloured by security like the in-game route bar; the destination is a plus
  // an Ansiblex jump is marked with » before the system it lands in
  const cells = [];
  for (const s of route.segs) s.forEach((i, k) => {
    if (cells.length && cells[cells.length - 1][0] === i) return;
    cells.push([i, k > 0 && !isGate(s[k - 1], i)]);
  });
  $('rtStrip').innerHTML = cells.map(([i, jb], k) => (jb ? `<span class="jbm" title="${t('ansiblex')}">»</span>` : '') + ((k === cells.length - 1 && i === fin)
    ? `<button class="fin" data-i="${i}" title="${NAME[i]}">+</button>`
    : `<button class="${wpSet.has(i) ? 'wpt' : ''}" data-i="${i}" title="${NAME[i]} ${secDisp(SEC[i]).toFixed(1)}" style="background:${SECCOL[CIDX[i]]}"></button>`)).join('');
  $('rtMsg').innerHTML = route.broken.map(([a, b]) => esc(t('noRoute').replace('{a}', NAME[a]).replace('{b}', NAME[b]))).join('<br>');
}
routeEl.addEventListener('click', e => {
  const md = e.target.closest('button[data-m]');
  if (md) { if (md.dataset.m !== routeMode) { routeMode = md.dataset.m; saveRouteMode(); routeChanged(); } return; }
  const rm = e.target.closest('button[data-k]');
  if (rm) { route.wps.splice(+rm.dataset.k, 1); return routeChanged(); }
  const go = e.target.closest('button[data-i]');
  if (go) select(+go.dataset.i, true);
});
$('rtClear').addEventListener('click', () => { route.wps = []; routeChanged(); });
$('rtRev').addEventListener('click', () => { route.wps.reverse(); routeChanged(); });

const ROUTE_HALO_WIDTH = 6, ROUTE_LINE_WIDTH = 3;
/**
 * Route legs in the colours of security: each leg fades from the colour of the system it leaves to the colour of
 * the system it enters, so the line turns from nullsec purple through lowsec orange to highsec blue where the
 * route crosses between them, like the in-game security scale.
 * @param {number[]} legSystems flat pairs of system indexes: [from, to, from, to, …]
 * @param {boolean} isAnsiblex Ansiblex legs are dashed arcs, stargate legs straight lines
 * @param {number} leftEdge @param {number} rightEdge @param {number} topEdge @param {number} bottomEdge
 * @returns {void}
 */
function drawSecurityColouredLegs(legSystems, isAnsiblex, leftEdge, rightEdge, topEdge, bottomEdge) {
  ctx.lineWidth = ROUTE_LINE_WIDTH;
  ctx.setLineDash(isAnsiblex ? [8, 5] : []);
  for (let legPosition = 0; legPosition < legSystems.length; legPosition += 2) {
    const fromSystem = legSystems[legPosition], toSystem = legSystems[legPosition + 1];
    const fromX = SX[fromSystem], fromY = SY[fromSystem], toX = SX[toSystem], toY = SY[toSystem];
    const isOffScreen = (fromX < leftEdge && toX < leftEdge) || (fromX > rightEdge && toX > rightEdge) ||
      (fromY < topEdge && toY < topEdge) || (fromY > bottomEdge && toY > bottomEdge);
    if (isOffScreen) continue;
    const fromColor = SECCOL[CIDX[fromSystem]], toColor = SECCOL[CIDX[toSystem]];
    ctx.beginPath();
    if (isAnsiblex) arcPath(fromSystem, toSystem); else { ctx.moveTo(fromX, fromY); ctx.lineTo(toX, toY); }
    if (fromColor === toColor) ctx.strokeStyle = fromColor;
    else {
      const securityGradient = ctx.createLinearGradient(fromX, fromY, toX, toY);
      securityGradient.addColorStop(0, fromColor); securityGradient.addColorStop(1, toColor);
      ctx.strokeStyle = securityGradient;
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawRoute(r, L, R, T, B) {
  const vis = i => SX[i] >= L && SX[i] <= R && SY[i] >= T && SY[i] <= B;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // stargate legs are straight; Ansiblex legs are dashed arcs, like the gates themselves
  const gl = [], bl = [];
  for (const s of route.segs) for (let k = 1; k < s.length; k++) (isGate(s[k - 1], s[k]) ? gl : bl).push(s[k - 1], s[k]);
  // a dark halo under the whole route keeps it readable over the gate lines, then every leg gets its security colours
  ctx.beginPath();
  for (let legPosition = 0; legPosition < gl.length; legPosition += 2) {
    ctx.moveTo(SX[gl[legPosition]], SY[gl[legPosition]]); ctx.lineTo(SX[gl[legPosition + 1]], SY[gl[legPosition + 1]]);
  }
  for (let legPosition = 0; legPosition < bl.length; legPosition += 2) arcPath(bl[legPosition], bl[legPosition + 1]);
  ctx.lineWidth = ROUTE_HALO_WIDTH; ctx.strokeStyle = 'rgba(7,9,13,.85)'; ctx.stroke();
  drawSecurityColouredLegs(gl, false, L, R, T, B);
  drawSecurityColouredLegs(bl, true, L, R, T, B);
  if (route.broken.length) {   // no gate path: a dashed red line between the two waypoints
    ctx.setLineDash([5, 5]); ctx.beginPath();
    for (const [a, b] of route.broken) { ctx.moveTo(SX[a], SY[a]); ctx.lineTo(SX[b], SY[b]); }
    ctx.strokeStyle = '#e57b7b'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.lineCap = 'butt';
  const fin = route.wps[route.wps.length - 1], wpSet = new Set(route.wps), h = Math.max(2.5, r + 1);
  const square = (i, big) => {
    const s = big ? h + 2 : h, x = SX[i], y = SY[i];
    ctx.fillStyle = SECCOL[CIDX[i]]; ctx.fillRect(x - s, y - s, 2 * s, 2 * s);
    ctx.lineWidth = big ? 1.8 : 1; ctx.strokeStyle = big ? '#ffffff' : 'rgba(7,9,13,.9)'; ctx.strokeRect(x - s, y - s, 2 * s, 2 * s);
  };
  // the home system keeps its house (drawHomeIcon) instead of a square or a plus
  const done = new Set([fin, homeSystem]);
  for (const s of route.segs) for (const i of s) if (!done.has(i)) { done.add(i); if (!wpSet.has(i) && vis(i)) square(i, false); }
  for (const waypointSystem of wpSet) {   // waypoints you picked: bigger, white edge
    if (waypointSystem !== fin && waypointSystem !== homeSystem && vis(waypointSystem)) square(waypointSystem, true);
  }
  if (fin !== homeSystem && vis(fin)) {   // the destination: a plus
    const p = Math.max(7, r + 6), x = SX[fin], y = SY[fin];
    ctx.beginPath(); ctx.moveTo(x - p, y); ctx.lineTo(x + p, y); ctx.moveTo(x, y - p); ctx.lineTo(x, y + p);
    ctx.lineCap = 'square'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(7,9,13,.9)'; ctx.stroke();
    ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffd84d'; ctx.stroke(); ctx.lineCap = 'butt';
  }
}
