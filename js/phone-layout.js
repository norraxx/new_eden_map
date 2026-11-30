// Phones: the left panel folds down to the title and the search box.

// ---------- phones: fold the left panel ----------
const controlsEl = $('controls'), ctlToggle = $('ctlToggle');
const isPhone = () => window.matchMedia('(max-width: 640px)').matches;
function setControlsCollapsed(c) {
  controlsEl.classList.toggle('collapsed', c);
  ctlToggle.setAttribute('aria-expanded', String(!c));
  ctlToggle.textContent = c ? '☰' : '✕';
}
ctlToggle.addEventListener('click', () => setControlsCollapsed(!controlsEl.classList.contains('collapsed')));
function collapseControlsOnPhone() { if (isPhone() && !controlsEl.classList.contains('collapsed')) setControlsCollapsed(true); }
$('fList').addEventListener('click', e => { if (e.target.closest('.fitem')) collapseControlsOnPhone(); });
