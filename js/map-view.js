// The map canvas: view transform, map layers (opt), draw() and its helpers (territory, labels).

// ---------- canvas & view ----------
// the legend's security colour bar
document.getElementById('secbar').innerHTML = SECCOL.map((c, i) => `<div><span style="background:${c}"></span>${(i / 10).toFixed(1)}</div>`).join('');
const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1, fitK = 1;
const view = { k: 1, x: 0, y: 0 };
const SX = new Float32Array(N), SY = new Float32Array(N);
const opt = { jove: true, mon: true, dim: false, regions: true, inc: true, jb: true, terr: true };   // map layers, remembered in this browser
try { const s = JSON.parse(localStorage.getItem('eveMapOpts') || '{}'); for (const k in opt) if (typeof s[k] === 'boolean') opt[k] = s[k]; } catch (e) {}
const saveOpts = () => { try { localStorage.setItem('eveMapOpts', JSON.stringify(opt)); } catch (e) {} };
const INC_COL = '#a6c43a', INC_FILL = 'rgba(166,196,58,.35)', JB_COL = '94,224,255';
const JB_MINE = '61,220,132', JB_OTHER = '255,77,77';   // Ansiblex lines: your alliance / other alliances
const jbColor = g => `rgb(${g.use ? JB_MINE : JB_OTHER})`;
let hover = -1, sel = -1;
let group = null;                       // highlighted region/constellation: { type: 'r' | 'c', id }
const INGROUP = new Uint8Array(N), FADE = new Uint8Array(N);
const regionHits = [];                  // region labels drawn in the last frame: [x0, y0, x1, y1, regionIndex]

const LABEL_FONT = '11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const REGION_FONT = '600 12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
let labelW = null;

function computeFit() {
  const pad = 40;
  fitK = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxY - minY));
}
function fitView() {
  computeFit();
  view.k = fitK;
  view.x = W / 2 - (minX + maxX) / 2 * fitK;
  view.y = H / 2 - (minY + maxY) / 2 * fitK;
}
function resize(keep) {
  const cx = (W / 2 - view.x) / view.k, cy = (H / 2 - view.y) / view.k, z = view.k / fitK;
  dpr = window.devicePixelRatio || 1;
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  if (keep) {
    computeFit();
    view.k = fitK * z; view.x = W / 2 - cx * view.k; view.y = H / 2 - cy * view.k;
  } else fitView();
  redraw();
}

let pending = false;
function redraw() { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; draw(); }); } }

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, W, H);
  const k = view.k, ox = view.x, oy = view.y, z = k / fitK;
  for (let i = 0; i < N; i++) { SX[i] = X[i] * k + ox; SY[i] = Y[i] * k + oy; }
  // a system is faded when it is outside the highlighted region/constellation,
  // or when "dim other systems" is on and it has no observatory
  const jdim = opt.jove && opt.dim;
  for (let i = 0; i < N; i++) FADE[i] = (group && !INGROUP[i]) || (filterActive && !MATCH[i]) || (jdim && !JOVE[i]) ? 1 : 0;
  if (F.origin >= 0) FADE[F.origin] = 0;   // the jump origin always stays visible
  const fadeAny = group || filterActive || jdim, focus = group || filterActive;
  const m = 30, L = -m, R = W + m, T = -m, B = H + m;

  // territory of the chosen alliance, under everything else
  if (opt.terr && TERR.length) drawTerritory(k);

  // gate connections (faded ones first, so the highlighted ones sit on top)
  ctx.lineWidth = Math.min(1.6, 0.55 + z * 0.06);
  const EC = ['80,115,170', '170,70,70', '160,85,195'], EA = [0.5, 0.55, 0.65];
  for (const faded of [1, 0]) {
    for (let c = 0; c < 3; c++) {
      const list = ECLS[c];
      ctx.beginPath();
      for (let j = 0; j < list.length; j += 2) {
        const a = list[j], b = list[j + 1];
        const f = fadeAny && (FADE[a] === 1 || FADE[b] === 1);
        if (f !== !!faded) continue;
        const x1 = SX[a], y1 = SY[a], x2 = SX[b], y2 = SY[b];
        if ((x1 < L && x2 < L) || (x1 > R && x2 > R) || (y1 < T && y2 < T) || (y1 > B && y2 > B)) continue;
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      }
      ctx.strokeStyle = `rgba(${EC[c]},${faded ? EA[c] * 0.25 : focus ? Math.min(1, EA[c] * 1.5) : EA[c]})`;
      ctx.stroke();
    }
  }
  if (sel >= 0) {
    ctx.beginPath();
    for (const n of ADJ[sel]) { ctx.moveTo(SX[sel], SY[sel]); ctx.lineTo(SX[n], SY[n]); }
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.stroke();
  }

  // Ansiblex gates as arcs: green — the chosen alliance's (routes use them), red — everybody else's;
  // gates outside the highlighted region/filter are drawn first and faint, your own ones on top
  if (opt.jb && JB.gates.length) {
    for (const [mine, faded] of [[false, true], [true, true], [false, false], [true, false]]) {
      ctx.beginPath();
      for (const g of JB.gates) {
        if (!!g.use !== mine || !!(fadeAny && FADE[g.a] && FADE[g.b]) !== faded) continue;
        const x1 = SX[g.a], y1 = SY[g.a], x2 = SX[g.b], y2 = SY[g.b];
        if ((x1 < L && x2 < L) || (x1 > R && x2 > R) || (y1 < T && y2 < T) || (y1 > B && y2 > B)) continue;
        arcPath(g.a, g.b);
      }
      ctx.strokeStyle = `rgba(${mine ? JB_MINE : JB_OTHER},${faded ? 0.3 : 0.9})`; ctx.lineWidth = mine ? 1.8 : 1.5; ctx.stroke();
    }
  }

  // jump range: the circle is the 2D projection of the range sphere, so every system that can be
  // reached lies inside it; systems inside it can still be out of range because of their height
  if (jumpOn()) {
    const o = F.origin, rr = jumpRange() * k;
    ctx.beginPath(); ctx.arc(SX[o], SY[o], rr, 0, 6.2832);
    ctx.fillStyle = 'rgba(255,184,77,.05)'; ctx.fill();
    ctx.setLineDash([7, 5]); ctx.strokeStyle = 'rgba(255,184,77,.85)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
  }
  // an Ansiblex being drawn: its 5 LY reach, and a preview towards the system under the pointer
  if (jbDraft >= 0) {
    const o = jbDraft;
    ctx.beginPath(); ctx.arc(SX[o], SY[o], JB_RANGE * k, 0, 6.2832);
    ctx.fillStyle = `rgba(${JB_COL},.05)`; ctx.fill();
    ctx.setLineDash([7, 5]); ctx.strokeStyle = `rgba(${JB_COL},.85)`; ctx.lineWidth = 1.5; ctx.stroke();
    if (hover >= 0 && hover !== o) {
      ctx.beginPath(); arcPath(o, hover);
      ctx.strokeStyle = jbLinkError(o, hover) ? '#e57b7b' : `rgb(${JB_COL})`; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // systems
  const r = Math.max(1.4, Math.min(6, 1 + z * 0.4));
  for (const faded of [1, 0]) {
    ctx.globalAlpha = faded ? 0.2 : 1;
    for (let c = 0; c < 11; c++) {
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        if (CIDX[i] !== c || FADE[i] !== faded) continue;
        if (i === homeSystem) continue;   // the home system is a house, drawn by drawHomeIcon
        const x = SX[i], y = SY[i];
        if (x < L || x > R || y < T || y > B) continue;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
      }
      ctx.fillStyle = SECCOL[c]; ctx.fill();
    }
    if (opt.jove) {
      const rr = r + 2.2;
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        if (!JOVE[i] || FADE[i] !== faded) continue;
        const x = SX[i], y = SY[i];
        if (x < L || x > R || y < T || y > B) continue;
        ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, 6.2832);
      }
      ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = z < 1.5 ? 1 : 1.4; ctx.stroke();
    }
    if (opt.mon) drawMonumentMarks(r, faded, L, R, T, B);
    // incursions: a green diamond around infested systems, filled for the staging system
    if (opt.inc && LIVE && LIVE.inc.size) {
      const rd = r + 4.5;
      for (const staging of [false, true]) {
        ctx.beginPath();
        for (const [sid, v] of LIVE.inc) {
          const i = BY_SID.get(sid);
          if (i === undefined || FADE[i] !== faded || v.staging !== staging) continue;
          const x = SX[i], y = SY[i];
          if (x < L || x > R || y < T || y > B) continue;
          ctx.moveTo(x, y - rd); ctx.lineTo(x + rd, y); ctx.lineTo(x, y + rd); ctx.lineTo(x - rd, y); ctx.closePath();
        }
        if (staging) { ctx.fillStyle = INC_FILL; ctx.fill(); }
        ctx.strokeStyle = INC_COL; ctx.lineWidth = staging ? 2 : 1.4; ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  if (F.origin >= 0) {
    ctx.beginPath(); ctx.arc(SX[F.origin], SY[F.origin], r + 7, 0, 6.2832);
    ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  if (jbDraft >= 0) {
    ctx.beginPath(); ctx.arc(SX[jbDraft], SY[jbDraft], r + 7, 0, 6.2832);
    ctx.strokeStyle = `rgb(${JB_COL})`; ctx.lineWidth = 2.5; ctx.stroke();
    // the circle is flat but the range is 3D: ring the systems that really can take the other end
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      if (i === jbDraft || SX[i] < L || SX[i] > R || SY[i] < T || SY[i] > B || dist(jbDraft, i) > JB_RANGE || jbSiteError(i)) continue;
      ctx.moveTo(SX[i] + r + 3, SY[i]); ctx.arc(SX[i], SY[i], r + 3, 0, 6.2832);
    }
    ctx.strokeStyle = `rgba(${JB_COL},.9)`; ctx.lineWidth = 1.5; ctx.stroke();
  }
  if (route.wps.length) drawRoute(r, L, R, T, B);
  drawHomeIcon(r);   // over the route, so a route from home starts at the house
  for (const [i, col, w] of [[hover, 'rgba(255,255,255,.7)', 1.5], [sel, '#ffffff', 2.2]]) {
    if (i < 0) continue;
    ctx.beginPath(); ctx.arc(SX[i], SY[i], r + 5, 0, 6.2832);
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  }

  // labels share one collision grid so they never overlap
  const grid = makeGrid();
  regionHits.length = 0;

  // region names (largest regions first; overlapping ones wait until you zoom in)
  if (opt.regions && z < 4.5) {
    ctx.font = REGION_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1.5px';
    if (!regionW) regionW = D.regions.map(n => ctx.measureText(n.toUpperCase()).width);
    const a = Math.min(1, (4.5 - z) / 2) * 0.75;
    ctx.lineWidth = 4; ctx.strokeStyle = `rgba(7,9,13,${a})`;
    const activeR = group && group.type === 'r' ? group.id : -1;
    const order = REGION_ORDER.includes(activeR) ? [activeR, ...REGION_ORDER.filter(ri => ri !== activeR)] : REGION_ORDER;
    for (const ri of order) {
      const x = RC[ri].x * k + ox, y = RC[ri].y * k + oy, hw = regionW[ri] / 2 + 3;
      if (x < -200 || x > W + 200 || y < -50 || y > H + 50) continue;
      const rect = [x - hw, y - 9, x + hw, y + 9];
      if (!grid.tryPlace(rect)) continue;
      regionHits.push([...rect, ri]);
      ctx.fillStyle = ri === activeR ? 'rgba(140,190,255,.95)' : `rgba(215,225,240,${group ? a * 0.6 : a})`;
      const label = D.regions[ri].toUpperCase();
      ctx.strokeText(label, x, y); ctx.fillText(label, x, y);
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  // system names
  drawLabels(r, z, grid);
}

// the alliance's systems as one shape: a disc around every system plus a band along every gate between
// two of its systems, painted solid on a separate layer and laid over the map half-transparent, so
// overlaps don't add up; painting it twice (wider in a light colour, then narrower) leaves an outline
const terrCv = document.createElement('canvas'), tctx = terrCv.getContext('2d');
function drawTerritory(k) {
  if (terrCv.width !== canvas.width || terrCv.height !== canvas.height) { terrCv.width = canvas.width; terrCv.height = canvas.height; }
  tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.clearRect(0, 0, terrCv.width, terrCv.height);
  tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rad = Math.max(6, Math.min(26, 0.9 * k)), pad = rad + 4;
  const off = i => SX[i] < -pad || SX[i] > W + pad || SY[i] < -pad || SY[i] > H + pad;
  for (const [r, col] of [[rad + 1.5, '#9cc4ff'], [rad, '#2d5bb0']]) {
    tctx.fillStyle = tctx.strokeStyle = col;
    tctx.beginPath();
    for (const i of TERR) if (!off(i)) { tctx.moveTo(SX[i] + r, SY[i]); tctx.arc(SX[i], SY[i], r, 0, 6.2832); }
    tctx.fill();
    tctx.beginPath();
    for (let j = 0; j < TERR_EDGES.length; j += 2) {
      const a = TERR_EDGES[j], b = TERR_EDGES[j + 1];
      if (off(a) && off(b) && ((SX[a] < 0 && SX[b] < 0) || (SX[a] > W && SX[b] > W) || (SY[a] < 0 && SY[b] < 0) || (SY[a] > H && SY[b] > H))) continue;
      tctx.moveTo(SX[a], SY[a]); tctx.lineTo(SX[b], SY[b]);
    }
    tctx.lineWidth = 2 * r; tctx.lineCap = 'round'; tctx.stroke();
  }
  ctx.globalAlpha = 0.3; ctx.drawImage(terrCv, 0, 0, W, H); ctx.globalAlpha = 1;
}

function makeGrid() {
  const cell = 24, map = new Map();
  const cells = (rc, fn) => {
    for (let gx = Math.floor(rc[0] / cell); gx <= Math.floor(rc[2] / cell); gx++)
      for (let gy = Math.floor(rc[1] / cell); gy <= Math.floor(rc[3] / cell); gy++) if (fn(gx * 100000 + gy)) return true;
    return false;
  };
  const hits = rc => cells(rc, key => (map.get(key) || []).some(b => rc[0] < b[2] && rc[2] > b[0] && rc[1] < b[3] && rc[3] > b[1]));
  const add = rc => cells(rc, key => { (map.get(key) || map.set(key, []).get(key)).push(rc); });
  return { tryPlace(rc, force) { if (!force && hits(rc)) return false; add(rc); return true; } };
}

function drawLabels(r, z, grid) {
  ctx.font = LABEL_FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  if (!labelW) labelW = NAME.map(n => ctx.measureText(n).width);
  const order = [];
  const push = i => { if (i >= 0 && SX[i] > -50 && SX[i] < W + 10 && SY[i] > -10 && SY[i] < H + 20) order.push(i); };
  push(sel); push(hover); push(F.origin); push(jbDraft); push(homeSystem);
  route.wps.forEach(push);
  if (z >= 2.5) for (const s of route.segs) s.forEach(push);
  if (sel >= 0) ADJ[sel].forEach(push);
  if (opt.inc && LIVE) for (const [sid, v] of LIVE.inc) {
    const i = BY_SID.get(sid);
    if (i !== undefined && !FADE[i] && (v.staging || z >= 2.5)) push(i);
  }
  if (group) for (let i = 0; i < N; i++) if (INGROUP[i] && !FADE[i]) push(i);
  if (filterActive) for (let i = 0; i < N; i++) if (MATCH[i] && !FADE[i]) push(i);
  if (opt.jove && z >= 2.5) for (let i = 0; i < N; i++) if (JOVE[i] && !FADE[i]) push(i);
  if (z >= 4) for (let i = 0; i < N; i++) if (!(opt.jove && JOVE[i])) push(i);
  const placed = new Set();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7,9,13,.9)'; ctx.lineJoin = 'round';
  for (const i of order) {
    if (placed.has(i)) continue;
    const markerHalfWidth = i === homeSystem ? calculateHomeIconSize(r) : r;   // the house is wider than a dot
    const x = SX[i] + markerHalfWidth + 3, y = SY[i] + 4;
    const forced = i === sel || i === hover || i === F.origin || i === jbDraft;
    if (!grid.tryPlace([x - 1, y - 11, x + labelW[i] + 1, y + 3], forced)) continue;
    placed.add(i);
    const dimmed = FADE[i] && !forced && !(sel >= 0 && ADJ[sel].includes(i));
    ctx.fillStyle = forced ? '#ffffff' : dimmed ? 'rgba(170,180,195,.35)' : (opt.jove && JOVE[i]) ? '#f2f5fa' : '#a9b4c4';
    ctx.strokeText(NAME[i], x, y); ctx.fillText(NAME[i], x, y);
  }
}
