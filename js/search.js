// The system search box with suggestions (systems by name, then monuments by name).

// ---------- search ----------
const search = document.getElementById('search'), searchMsg = document.getElementById('searchMsg');
function doSearch() {
  const q = search.value.trim().toLowerCase();
  searchMsg.textContent = '';
  if (!q) return;
  let i = byName.has(q) ? byName.get(q) : -1;
  if (i < 0) i = SORTED.find(j => LOWER[j].includes(q)) ?? -1;
  if (i < 0) { searchMsg.textContent = t('notFound'); return; }
  choose(i);
}

// suggestions: first 5 systems (alphabetically) whose name starts with the typed text
const suggest = document.getElementById('suggest');
let sugg = [], active = -1;
/** @type {(Monument|null)[]} the monument behind each suggestion, null for a system found by its own name */
let suggestedMonuments = [];
const MONUMENT_SUGGESTION_LIMIT = 3;
/** After the systems, up to three monuments whose name contains the typed text (from three letters on). @param {string} query @returns {void} */
function addMonumentSuggestions(query) {
  if (query.length < 3) return;
  let addedCount = 0;
  for (const monument of MONUMENTS.monuments) {
    if (addedCount === MONUMENT_SUGGESTION_LIMIT) return;
    if (monument.category === 'outpost') continue;   // they are named after their systems, which are suggested already
    const systemIndex = BY_SID.get(monument.systemId);
    if (systemIndex === undefined) continue;
    const monumentNames = [getMonumentName(monument), monument.name.en || ''];
    if (!monumentNames.some(monumentName => monumentName.toLowerCase().includes(query))) continue;
    sugg.push(systemIndex); suggestedMonuments.push(monument); addedCount++;
  }
}
/** @param {number} systemIndex @param {Monument} monument @param {number} position @returns {string} */
function buildMonumentSuggestion(systemIndex, monument, position) {
  return `<div class="sg" role="option" id="sg${position}" data-i="${systemIndex}"><span class="monm">▲</span>` +
    `<span class="mnm">${esc(getMonumentName(monument))}</span>` +
    `<span class="rg"><span style="color:${SECCOL[CIDX[systemIndex]]}">${NAME[systemIndex]}</span> · ${D.regions[REG[systemIndex]]}</span></div>`;
}
function renderSuggest() {
  const q = search.value.trim().toLowerCase();
  searchMsg.textContent = '';
  sugg = [];
  if (q) for (const i of SORTED) if (LOWER[i].startsWith(q)) { sugg.push(i); if (sugg.length === 5) break; }
  suggestedMonuments = sugg.map(() => null);
  addMonumentSuggestions(q);
  active = sugg.length ? 0 : -1;
  if (q && !sugg.length) searchMsg.textContent = t('notFound');
  suggest.innerHTML = sugg.map((i, n) => suggestedMonuments[n] ? buildMonumentSuggestion(i, suggestedMonuments[n], n) :
    `<div class="sg" role="option" id="sg${n}" data-i="${i}">` +
    `<span class="dot" style="background:${SECCOL[CIDX[i]]}"></span>` +
    `<span class="nm"><b>${NAME[i].slice(0, q.length)}</b>${NAME[i].slice(q.length)}</span>` +
    `<span class="sv" style="color:${SECCOL[CIDX[i]]}">${secDisp(SEC[i]).toFixed(1)}</span>` +
    (JOVE[i] ? `<span class="jr" title="${t('jove')}"></span>` : '') +
    `<span class="rg">${D.regions[REG[i]]}</span></div>`).join('');
  setSuggestOpen(sugg.length > 0);
}
function setSuggestOpen(open) {
  suggest.classList.toggle('open', open);
  search.setAttribute('aria-expanded', open);
  updateActive();
}
function updateActive() {
  [...suggest.children].forEach((el, n) => { el.classList.toggle('active', n === active); el.setAttribute('aria-selected', n === active); });
  if (active >= 0 && suggest.classList.contains('open')) search.setAttribute('aria-activedescendant', 'sg' + active);
  else search.removeAttribute('aria-activedescendant');
}
function choose(i) {
  search.value = NAME[i]; searchMsg.textContent = '';
  setSuggestOpen(false); search.blur();
  select(i, true);
}
search.addEventListener('input', renderSuggest);
search.addEventListener('focus', () => { if (search.value.trim()) renderSuggest(); });
search.addEventListener('blur', () => setSuggestOpen(false));
search.addEventListener('keydown', e => {
  const open = suggest.classList.contains('open');
  if (e.key === 'ArrowDown' && open) { e.preventDefault(); active = (active + 1) % sugg.length; updateActive(); }
  else if (e.key === 'ArrowUp' && open) { e.preventDefault(); active = (active - 1 + sugg.length) % sugg.length; updateActive(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (open && active >= 0) choose(sugg[active]); else doSearch(); }
  else if (e.key === 'Escape' && open) { e.stopPropagation(); setSuggestOpen(false); }
});
suggest.addEventListener('pointerdown', e => e.preventDefault());   // keep focus in the input while clicking
suggest.addEventListener('click', e => { const el = e.target.closest('.sg'); if (el) choose(+el.dataset.i); });
suggest.addEventListener('pointermove', e => {
  const el = e.target.closest('.sg'); if (!el) return;
  const n = [...suggest.children].indexOf(el); if (n !== active) { active = n; updateActive(); }
});
