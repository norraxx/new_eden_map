// Keyboard shortcuts, window resize, and the start-up sequence. Loads last: everything it calls is defined by now.

window.addEventListener('keydown', e => {
  if (jbDlg.open) return;   // the dialog handles its own keys (Esc closes it)
  if (e.key === 'Escape' && langMenu.classList.contains('open')) { toggleMenu(false); langBtn.focus(); return; }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) { if (e.key === 'Escape') e.target.blur(); return; }
  if (e.key === '+' || e.key === '=') zoomAt(W / 2, H / 2, 1.6);
  else if (e.key === '-' || e.key === '_') zoomAt(W / 2, H / 2, 1 / 1.6);
  else if (e.key === '0') flyFit();
  else if (e.key === 'Escape') {
    if (!ctxEl.hidden) closeCtx(); else if (jbDraft >= 0) cancelJbDraft(); else if (sel >= 0) select(-1); else if (group) setGroup(null);
  }
  else if (e.key === '/') { e.preventDefault(); search.focus(); }
});
window.addEventListener('resize', () => { closeCtx(); resize(true); });
loadJb();
rebuildJb();
loadHomeSystem();
loadRoute();
applyLang();
resize(false);
loadLive();
setInterval(loadLive, 30 * 60 * 1000);   // sovereignty and faction warfare change slowly; refresh every 30 minutes
