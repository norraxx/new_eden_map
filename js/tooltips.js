// Help tips: hovering an element with data-tip shows the translated description after a short delay.

// ---------- hover descriptions for filters and map layers (data-tip) ----------
const htip = $('htip');
let htipEl = null, htipTimer = null;
function showHtip(el) {
  htip.textContent = t(el.dataset.tip); htip.style.display = 'block';
  const r = el.getBoundingClientRect(), w = htip.offsetWidth, h = htip.offsetHeight;
  const x = Math.max(8, Math.min(lang === 'ar' ? r.right - w : r.left, window.innerWidth - w - 8));
  let y = r.bottom + 6;
  if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 6);
  htip.style.left = x + 'px'; htip.style.top = y + 'px';
}
function hideHtip() { clearTimeout(htipTimer); htipEl = null; htip.style.display = 'none'; }
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return;   // touch screens have no hover
  const el = e.target.closest ? e.target.closest('[data-tip]') : null;
  if (el === htipEl) return;
  hideHtip();
  if (el) { htipEl = el; htipTimer = setTimeout(() => { if (htipEl === el && el.isConnected) showHtip(el); }, 300); }
});
document.addEventListener('scroll', hideHtip, true);
document.addEventListener('pointerdown', hideHtip, true);
