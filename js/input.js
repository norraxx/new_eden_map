// Mouse, touch and wheel on the map: zoom, pan, pinch, long press, picking the system under the pointer; zoom buttons.

// ---------- zoom / pan ----------
const clampK = k => Math.max(fitK * 0.5, Math.min(fitK * 150, k));
function zoomAt(px, py, f) {
  const k = clampK(view.k * f); f = k / view.k;
  view.x = px - (px - view.x) * f; view.y = py - (py - view.y) * f; view.k = k;
  redraw();
}
let anim = null;
// sx, sy: the screen point where (wx, wy) should end up (the viewport centre by default)
function flyTo(wx, wy, k, ms = 500, sx = W / 2, sy = H / 2) {
  const k0 = view.k, cx0 = (sx - view.x) / k0, cy0 = (sy - view.y) / k0, t0 = performance.now();
  k = clampK(k);
  const id = {}; anim = id;
  const step = now => {
    if (anim !== id) return;
    let t = Math.min(1, (now - t0) / ms); t = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const kk = Math.exp(Math.log(k0) + (Math.log(k) - Math.log(k0)) * t);
    const cx = cx0 + (wx - cx0) * t, cy = cy0 + (wy - cy0) * t;
    view.k = kk; view.x = sx - cx * kk; view.y = sy - cy * kk; draw();
    if (t < 1) requestAnimationFrame(step); else anim = null;
  };
  requestAnimationFrame(step);
}
function flyFit() {
  computeFit();
  flyTo((minX + maxX) / 2, (minY + maxY) / 2, fitK);
}

canvas.addEventListener('wheel', e => {
  e.preventDefault(); anim = null;
  const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
  zoomAt(e.clientX, e.clientY, Math.exp(-d * 0.0018));
}, { passive: false });

const pointers = new Map();
let drag = null, pinch = null, moved = false;
let longPress = null, longPressFired = false;   // touch screens have no right click: a long press opens the menu
const cancelLongPress = () => { clearTimeout(longPress); longPress = null; };
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;   // right/middle button: handled by contextmenu
  anim = null;
  closeCtx();
  collapseControlsOnPhone();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; moved = false; longPressFired = false;
    if (e.pointerType !== 'mouse') {
      const x = e.clientX, y = e.clientY;
      longPress = setTimeout(() => {
        longPress = null;
        const [i] = hitTest(x, y);
        if (i >= 0 && !moved) { longPressFired = true; if (navigator.vibrate) navigator.vibrate(15); openCtx(i, x, y); }
      }, 550);
    }
  }
  else if (pointers.size === 2) { pinch = startPinch(); moved = true; cancelLongPress(); }
});
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (longPressFired) return;
  const [i] = hitTest(e.clientX, e.clientY);
  if (i >= 0) openCtx(i, e.clientX, e.clientY); else closeCtx();
});
function startPinch() {
  const [a, b] = [...pointers.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, k: view.k, vx: view.x, vy: view.y };
}
canvas.addEventListener('pointermove', e => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const k = clampK(pinch.k * d / pinch.d);
    const wx = (pinch.cx - pinch.vx) / pinch.k, wy = (pinch.cy - pinch.vy) / pinch.k;
    view.k = k; view.x = cx - wx * k; view.y = cy - wy * k; redraw();
    return;
  }
  if (pointers.size === 1 && drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) > (e.pointerType === 'mouse' ? 4 : 8)) { moved = true; cancelLongPress(); canvas.classList.add('dragging'); hideTip(); }
    if (moved) { view.x = drag.vx + dx; view.y = drag.vy + dy; redraw(); }
    return;
  }
  if (e.pointerType === 'mouse') {
    const [i, ri] = hitTest(e.clientX, e.clientY);
    setHover(i, e.clientX, e.clientY);
    if (ri >= 0) canvas.classList.add('over-system');
  }
});
function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  cancelLongPress();
  if (pointers.size === 1) {      // pinch -> one finger left: continue as drag without a jump
    const p = [...pointers.values()][0];
    drag = { x: p.x, y: p.y, vx: view.x, vy: view.y }; pinch = null;
  } else if (pointers.size === 0) {
    if (!moved && !longPressFired && e.type === 'pointerup') mapClick(e.clientX, e.clientY);
    drag = null; pinch = null; canvas.classList.remove('dragging');
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pointers.size) setHover(-1); });
canvas.addEventListener('dblclick', e => { const [i, ri] = hitTest(e.clientX, e.clientY); if (i < 0 && ri < 0) zoomAt(e.clientX, e.clientY, 2); });

// tol: how many pixels around the dot still count as a hit
function pick(px, py, tol = 6) {
  const r = Math.max(1.4, Math.min(6, 1 + view.k / fitK * 0.4)) + tol;
  let best = -1, bd = r * r;
  for (let i = 0; i < N; i++) {
    const dx = X[i] * view.k + view.x - px, dy = Y[i] * view.k + view.y - py, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}


// ---------- zoom buttons ----------
document.getElementById('zin').onclick = () => { anim = null; zoomAt(W / 2, H / 2, 1.6); };
document.getElementById('zout').onclick = () => { anim = null; zoomAt(W / 2, H / 2, 1 / 1.6); };
document.getElementById('zfit').onclick = flyFit;
