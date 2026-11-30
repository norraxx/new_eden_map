// The right-click / long-press menu on a system: waypoints, home system, jump range, Ansiblex actions.

// ---------- context menu (right click / long press on a system) ----------
const ctxEl = $('ctx');
function openCtx(i, x, y) {
  hideTip();
  const note = err => err ? `<div class="ctx-note">${esc(err)}</div>` : '';
  // while an Ansiblex is being drawn, connecting it comes first
  let draft = '';
  if (jbDraft >= 0 && jbDraft !== i) {
    const err = jbLinkError(jbDraft, i);
    draft = `<button data-act="jbto" class="ctx-jb"${err ? ' disabled' : ''}>» ${esc(t('jbConnect').replace('{a}', NAME[jbDraft]).replace('{d}', lyText(dist(jbDraft, i))))}</button>` +
      note(err) + `<button data-act="jbx">× ${esc(t('jbCancel').replace('{a}', NAME[jbDraft]))}</button><div class="ctx-sep"></div>`;
  }
  let jb = '';
  for (const g of JB_BY_SYS.get(i) || [])
    jb += `<button data-act="jbrm" data-k="${pairKey(g.a, g.b)}">✕ ${esc(t('jbRemove').replace('{a}', NAME[g.a]).replace('{b}', NAME[g.b]))}</button>`;
  if (jbDraft === i) jb += `<button data-act="jbx">× ${esc(t('jbCancel').replace('{a}', NAME[i]))}</button>`;
  else if (jbDraft < 0 && jbNullsec(i) && !JB_BY_SYS.has(i)) {
    const err = jbSiteError(i);
    jb += `<button data-act="jbfrom" class="ctx-jb"${err ? ' disabled' : ''}>» ${t('jbFromHere')}</button>` + note(err);
  }
  ctxEl.innerHTML = `<div class="ctx-title">${homeMark(i)}${NAME[i]} ${secHtml(i)}</div>` + draft +
    `<button data-act="wp">+ ${t('addWp')}</button>` +
    `<button data-act="from">⚑ ${esc(t('routeFrom').replace('{a}', NAME[i]))}</button>` +
    (route.wps.includes(i) ? `<button data-act="rm">− ${t('removeWp')}</button>` : '') +
    (i === homeSystem ? `<button data-act="unhome">⌂ ${t('unsetHome')}</button>` : `<button data-act="home">⌂ ${t('setHome')}</button>`) +
    `<button data-act="jump">◎ ${t('jumpHere')}</button>` +
    `<button data-act="info">ⓘ ${t('details')}</button>` + (jb ? `<div class="ctx-sep"></div>${jb}` : '');
  ctxEl.dataset.i = i; ctxEl.hidden = false;
  const w = ctxEl.offsetWidth, h = ctxEl.offsetHeight;
  ctxEl.style.left = Math.max(8, Math.min(x, W - w - 8)) + 'px';
  ctxEl.style.top = Math.max(8, Math.min(y, H - h - 8)) + 'px';
  ctxEl.querySelector('button:not(:disabled)').focus({ preventScroll: true });
}
function closeCtx() { ctxEl.hidden = true; }
ctxEl.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return;
  const i = +ctxEl.dataset.i, act = b.dataset.act;
  closeCtx();
  if (act === 'wp') addWaypoint(i);
  else if (act === 'rm') removeWaypoint(i);
  else if (act === 'from') startRouteFrom(i);
  else if (act === 'home') setHomeSystem(i);
  else if (act === 'unhome') clearHomeSystem();
  else if (act === 'jump') setOrigin(i);
  else if (act === 'jbfrom') startJbDraft(i);
  else if (act === 'jbto') connectJb(jbDraft, i);
  else if (act === 'jbx') cancelJbDraft();
  else if (act === 'jbrm') removeJb(+b.dataset.k);
  else select(i, false);
});

ctxEl.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerdown', e => { if (!ctxEl.hidden && !e.target.closest('#ctx')) closeCtx(); }, true);
