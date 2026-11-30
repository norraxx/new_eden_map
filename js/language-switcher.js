// The language menu and applyLang(), which re-renders every translated part of the page.

// ---------- language switcher ----------
const langBtn = document.getElementById('langBtn'), langMenu = document.getElementById('langMenu');
langMenu.innerHTML = LANGS.map(([c, n]) =>
  `<button role="menuitemradio" data-lang="${c}"><span lang="${c}">${n}</span><span>${c}</span></button>`).join('');
function toggleMenu(open = !langMenu.classList.contains('open')) {
  langMenu.classList.toggle('open', open); langBtn.setAttribute('aria-expanded', open);
}
langBtn.addEventListener('click', () => toggleMenu());
langMenu.addEventListener('click', e => {
  const b = e.target.closest('button[data-lang]'); if (!b) return;
  lang = b.dataset.lang;
  try { localStorage.setItem('eveMapLang', lang); } catch (err) {}
  toggleMenu(false); applyLang();
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#lang')) toggleMenu(false); });

function applyLang() {
  const root = document.documentElement;
  root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const s = t(el.dataset.i18nTitle) + (el.dataset.key ? ` (${el.dataset.key})` : '');
    el.title = s; el.setAttribute('aria-label', s);
  });
  document.getElementById('meta').textContent = t('stats').replace('{s}', fmt(N)).replace('{j}', fmt(M)).replace('{o}', fmt(joveCount));
  const name = LANGS.find(l => l[0] === lang)[1];
  langBtn.querySelector('.name').textContent = name;
  langBtn.querySelector('.code').textContent = lang;
  langBtn.title = t('lang'); langBtn.setAttribute('aria-label', `${t('lang')}: ${name}`);
  langMenu.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', b.dataset.lang === lang));
  if (searchMsg.textContent) searchMsg.textContent = t('notFound');
  renderGroupBox();
  renderLive();
  renderMapOpts();
  renderFilters();
  renderJbUI();
  renderJbDraft();
  renderRoute();
  closeCtx();
  hideTip(); hideHtip();
  if (sel >= 0) select(sel, false);
}
