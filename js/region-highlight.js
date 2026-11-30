// Highlighting a region or constellation, clicks on the map, fitting a box of the map into the free part of the screen.

// ---------- region / constellation highlight ----------
const groupName = (type, id) => type === 'r' ? D.regions[id] : D.consts[id];
const isGroup = (type, id) => !!group && group.type === type && group.id === id;
function groupLink(type, id) {
  return `<button class="link${isGroup(type, id) ? ' on' : ''}" data-group="${type}" data-id="${id}">${groupName(type, id)}</button>`;
}
function pickRegionLabel(px, py) {
  for (const h of regionHits) if (px >= h[0] - 3 && px <= h[2] + 3 && py >= h[1] - 3 && py <= h[3] + 3) return h[4];
  return -1;
}
// [system, region label] under the pointer: a click right on a dot wins, then a region name,
// then the nearest dot with a looser tolerance (region names often sit on top of systems)
function hitTest(px, py) {
  const exact = pick(px, py, 2);
  if (exact >= 0) return [exact, -1];
  const ri = pickRegionLabel(px, py);
  if (ri >= 0) return [-1, ri];
  return [pick(px, py), -1];
}
function mapClick(px, py) {
  const [i, ri] = hitTest(px, py);
  if (i >= 0) return select(i, false);
  if (ri >= 0) return setGroup('r', ri);
  if (sel >= 0) select(-1); else if (group) setGroup(null);   // click on empty space: close the panel, then the highlight
}
// clicking the highlighted group again turns the highlight off
function setGroup(type, id) {
  if (type && isGroup(type, id)) type = null;
  group = type ? { type, id } : null;
  INGROUP.fill(0);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  if (group) for (let i = 0; i < N; i++) {
    if ((type === 'r' ? REG[i] : CON[i]) !== id) continue;
    INGROUP[i] = 1;
    x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]);
  }
  renderGroupBox();
  if (sel >= 0) select(sel, false);   // refresh the links in the system panel
  if (!group) return redraw();
  fitBox(x0, y0, x1, y1);
}
// fit a box of map coordinates into the part of the screen that the panels do not cover
function fitBox(x0, y0, x1, y1) {
  const left = W > 760 ? 340 : 16, right = W - (info.classList.contains('show') && W > 640 ? 322 : 16);
  const top = 60, bottom = H - (routeEl.hidden || W <= 640 ? 16 : routeEl.offsetHeight + 24), pad = 40;
  const k = Math.min(fitK * 14, (right - left - pad * 2) / Math.max(x1 - x0, 0.5), (bottom - top - pad * 2) / Math.max(y1 - y0, 0.5));
  flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.max(fitK, k), 500, (left + right) / 2, (top + bottom) / 2);
}
const groupBox = document.getElementById('groupbox');
function renderGroupBox() {
  groupBox.hidden = !group;
  if (!group) return;
  let s = 0, o = 0;
  for (let i = 0; i < N; i++) if (INGROUP[i]) { s++; o += JOVE[i]; }
  groupBox.querySelector('.gb-kind').textContent = t(group.type === 'r' ? 'region' : 'constellation');
  groupBox.querySelector('.gb-name').textContent = groupName(group.type, group.id);
  groupBox.querySelector('.gb-stats').textContent = t('groupStats').replace('{s}', fmt(s)).replace('{o}', fmt(o));
}
groupBox.querySelector('.gb-x').addEventListener('click', () => setGroup(null));
