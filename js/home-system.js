// The home system: the default first waypoint of every new route, and the house drawn in place of its dot.

// ---------- home system: the default first waypoint of every new route ----------
// Clearing the route removes it from the route, but it stays the home: the next waypoint added starts from it again.
// Remembered in this browser.
/** @type {number} index of the home system, -1 when there is none */
let homeSystem = -1;
/** @returns {void} */
function saveHomeSystem() {
  try { localStorage.setItem('eveMapHome', JSON.stringify(homeSystem >= 0 ? SYSID[homeSystem] : null)); } catch (error) {}
}
/** @returns {void} */
function loadHomeSystem() {
  try {
    const savedSystemIndex = BY_SID.get(JSON.parse(localStorage.getItem('eveMapHome') || 'null'));
    if (savedSystemIndex !== undefined) homeSystem = savedSystemIndex;
  } catch (error) {}
}
/** The current route starts from the new home too, in place of the old home if it started there. @param {number} systemIndex @returns {void} */
function setHomeSystem(systemIndex) {
  if (homeSystem >= 0 && route.wps[0] === homeSystem) route.wps.shift();
  if (route.wps[0] !== systemIndex) route.wps.unshift(systemIndex);
  homeSystem = systemIndex; saveHomeSystem();
  routeChanged();
}
/** @returns {void} */
function clearHomeSystem() {
  if (route.wps[0] === homeSystem) route.wps.shift();
  homeSystem = -1; saveHomeSystem();
  routeChanged();
}


// ---------- the home system on the map: a house in place of its dot, filled with its security colour ----------
/** Half the width of the house (also its height above the centre); a bit bigger than a dot so it is easy to find. @param {number} dotRadius @returns {number} */
function calculateHomeIconSize(dotRadius) { return Math.max(6, dotRadius + 4); }
/** @param {number} dotRadius @returns {void} */
function drawHomeIcon(dotRadius) {
  if (homeSystem < 0) return;
  const iconSize = calculateHomeIconSize(dotRadius), centerX = SX[homeSystem], centerY = SY[homeSystem];
  if (centerX < -iconSize || centerX > W + iconSize || centerY < -iconSize || centerY > H + iconSize) return;
  const eavesY = centerY - 0.05 * iconSize, floorY = centerY + 0.85 * iconSize, wallHalfWidth = 0.7 * iconSize;
  ctx.beginPath();
  ctx.moveTo(centerX, centerY - iconSize);   // roof ridge
  ctx.lineTo(centerX + iconSize, eavesY); ctx.lineTo(centerX + wallHalfWidth, eavesY); ctx.lineTo(centerX + wallHalfWidth, floorY);
  ctx.lineTo(centerX - wallHalfWidth, floorY); ctx.lineTo(centerX - wallHalfWidth, eavesY); ctx.lineTo(centerX - iconSize, eavesY);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(7,9,13,.9)'; ctx.stroke();   // dark halo: readable over route lines and other dots
  ctx.fillStyle = SECCOL[CIDX[homeSystem]]; ctx.fill();
  if (iconSize >= 8) {   // a door, once the house is big enough to show one
    const doorWidth = 0.34 * iconSize, doorHeight = 0.5 * iconSize;
    ctx.fillStyle = 'rgba(7,9,13,.8)'; ctx.fillRect(centerX - doorWidth / 2, floorY - doorHeight, doorWidth, doorHeight);
  }
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
}
