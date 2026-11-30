// Monuments: index by system, filter chips, cards with the story, hover lines, the gold triangles on the map.

// ---------- monuments: memorials, battle sites and famous wrecks ----------
// MONUMENTS is built from the game's static data (names and stories with CCP's own translations; the SDE has
// no Hindi or Arabic, so those fall back to English) plus the systems where each one stands. "outpost" monuments
// mark where the player-built outposts stood until YC120; most of them share one text.
/** @typedef {Object<string, string>} LocalizedText language code -> text */
/** @typedef {{ systemId: number, category: string, name: LocalizedText, place: LocalizedText, text?: LocalizedText, sharedText?: string, sources: string[] }} Monument */
/** @type {string[]} in the order of the filter chips */
const MONUMENT_CATEGORIES = ['battle', 'memorial', 'achievement', 'sight', 'outpost'];
const MONUMENT_COLOR = '#e8c36a', MONUMENT_FILL = 'rgba(232,195,106,.3)';
/** @type {Map<number, Monument[]>} system index -> its monuments, those with a story of their own first */
const MONUMENTS_BY_SYSTEM = new Map();
for (const monument of MONUMENTS.monuments) {
  const systemIndex = BY_SID.get(monument.systemId);
  if (systemIndex === undefined) continue;
  if (!MONUMENTS_BY_SYSTEM.has(systemIndex)) MONUMENTS_BY_SYSTEM.set(systemIndex, []);
  MONUMENTS_BY_SYSTEM.get(systemIndex).push(monument);
}
for (const systemMonuments of MONUMENTS_BY_SYSTEM.values()) {
  systemMonuments.sort((firstMonument, secondMonument) => (firstMonument.category === 'outpost') - (secondMonument.category === 'outpost'));
}
/** @type {Uint8Array} 1 when a system has a monument besides a former-outpost one: its triangle is filled */
const HAS_STORIED_MONUMENT = new Uint8Array(N);
for (const [systemIndex, systemMonuments] of MONUMENTS_BY_SYSTEM) {
  HAS_STORIED_MONUMENT[systemIndex] = systemMonuments.some(monument => monument.category !== 'outpost') ? 1 : 0;
}
/** @type {Object<string, number>} category -> how many systems have a monument of it */
const MONUMENT_SYSTEM_COUNTS = Object.fromEntries(MONUMENT_CATEGORIES.map(category => [category,
  [...MONUMENTS_BY_SYSTEM.values()].filter(systemMonuments => systemMonuments.some(monument => monument.category === category)).length]));

/** @param {LocalizedText} localizedText @returns {string} the text in the map language, else in English */
function pickLocalized(localizedText) { return (localizedText && (localizedText[lang] || localizedText.en)) || ''; }
/** @param {Monument} monument @returns {string} */
function getMonumentName(monument) { return pickLocalized(monument.name); }
/** @param {Monument} monument @returns {string} */
function getMonumentText(monument) {
  return pickLocalized(monument.sharedText ? MONUMENTS.sharedTexts[monument.sharedText] : monument.text);
}
/** @param {number} systemIndex @returns {boolean} the system has a monument of a kind chosen in the filter */
function hasChosenMonument(systemIndex) {
  const systemMonuments = MONUMENTS_BY_SYSTEM.get(systemIndex);
  return !!systemMonuments && systemMonuments.some(monument => F.monuments.has(monument.category));
}
/** "all" chooses every kind, or clears them when every kind is chosen already. @param {string} category @returns {void} */
function toggleMonumentCategory(category) {
  if (category === 'all') {
    const isEveryKindChosen = MONUMENT_CATEGORIES.every(monumentCategory => F.monuments.has(monumentCategory));
    F.monuments.clear();
    if (!isEveryKindChosen) MONUMENT_CATEGORIES.forEach(monumentCategory => F.monuments.add(monumentCategory));
  } else if (F.monuments.has(category)) F.monuments.delete(category);
  else F.monuments.add(category);
}
/** @returns {void} */
function renderMonumentChips() {
  const isEveryKindChosen = MONUMENT_CATEGORIES.every(category => F.monuments.has(category));
  const buildChip = (chipValue, chipLabel, isOn, tipKey) =>
    `<button class="fchip c-mon${isOn ? ' on' : ''}" aria-pressed="${isOn}" data-f="mon" data-v="${chipValue}" data-tip="${tipKey}">${chipLabel}</button>`;
  $('fMon').innerHTML = buildChip('all', `<span class="ic-mon"></span>${t('monAll')} (${fmt(MONUMENTS_BY_SYSTEM.size)})`, isEveryKindChosen, 'tipMonAll') +
    MONUMENT_CATEGORIES.map(category =>
      buildChip(category, `${t('monCats')[category]} (${fmt(MONUMENT_SYSTEM_COUNTS[category])})`, F.monuments.has(category), 'tipMonF')).join('');
}
/** Paragraphs from blank lines, line breaks from single newlines. @param {string} text @returns {string} */
function formatParagraphs(text) {
  // dir="auto": an English fallback text keeps its direction on the Arabic page
  return text.split(/\n{2,}/).map(paragraph => `<p dir="auto">${esc(paragraph).replace(/\n/g, '<br>')}</p>`).join('');
}
const LEAD_MAX_LENGTH = 420, LEAD_MIN_LENGTH = 220;
/**
 * The part of a story shown at once and the part folded under "read the whole story": the first paragraph,
 * or, when it is very long (some translations come as one block), its first sentences.
 * @param {string} text @returns {[string, string]} [lead, rest]
 */
function splitStoryLead(text) {
  const paragraphs = text.split(/\n{2,}/);
  let lead = paragraphs[0], rest = paragraphs.slice(1).join('\n\n');
  if (lead.length > LEAD_MAX_LENGTH) {
    const sentenceEnd = lead.slice(LEAD_MIN_LENGTH).search(/[.!?](?=\s)|[。！？]/);
    if (sentenceEnd >= 0) {
      const cutPosition = LEAD_MIN_LENGTH + sentenceEnd + 1;
      rest = lead.slice(cutPosition).trim() + (rest ? '\n\n' + rest : '');
      lead = lead.slice(0, cutPosition);
    }
  }
  return [lead, rest];
}
/** Name, kind and place, the start of the story, and the rest of it folded. @param {Monument} monument @returns {string} */
function buildMonumentCard(monument) {
  const [lead, rest] = splitStoryLead(getMonumentText(monument)), place = pickLocalized(monument.place);
  const sourceNotes = monument.sources.map(source => t(source === 'game' ? 'monSrcGame' : 'monSrcNotes')).join(' · ');
  return `<div class="mon"><div class="mon-name"><span class="monm">▲</span> <bdi>${esc(getMonumentName(monument))}</bdi></div>` +
    `<div class="mon-meta">${t('monCats')[monument.category]}${place ? ' · ' + esc(place) : ''}</div>` +
    formatParagraphs(lead) +
    (rest ? `<details><summary>${t('monMore')}</summary>${formatParagraphs(rest)}</details>` : '') +
    `<div class="mon-src">${sourceNotes}</div></div>`;
}
/** @param {number} systemIndex @returns {string} the monuments block of the system panel, empty when there are none */
function buildMonumentsSection(systemIndex) {
  const systemMonuments = MONUMENTS_BY_SYSTEM.get(systemIndex);
  if (!systemMonuments) return '';
  return `<div class="neigh-title">${t('monuments').replace('{n}', fmt(systemMonuments.length))}</div>` +
    `<div class="mons">${systemMonuments.map(buildMonumentCard).join('')}</div>`;
}
/** Up to three monument names for the hover tip. @param {number} systemIndex @returns {string} */
function buildMonumentTipLines(systemIndex) {
  const systemMonuments = MONUMENTS_BY_SYSTEM.get(systemIndex);
  if (!systemMonuments) return '';
  return systemMonuments.slice(0, 3).map(monument => `<div><span class="monm">▲</span> ${esc(getMonumentName(monument))}</div>`).join('') +
    (systemMonuments.length > 3 ? `<div class="sub">${t('more').replace('{n}', fmt(systemMonuments.length - 3))}</div>` : '');
}
/** The first monument of a chosen kind, for the list of matching systems. @param {number} systemIndex @returns {string} */
function buildMonumentListLabel(systemIndex) {
  const firstMonument = (MONUMENTS_BY_SYSTEM.get(systemIndex) || []).find(monument => F.monuments.has(monument.category));
  if (!firstMonument) return '';
  const monumentName = esc(getMonumentName(firstMonument));
  return `<span class="mn" title="${monumentName}">▲ ${monumentName}</span>`;
}
/**
 * A gold triangle over every system with monuments: filled when one of them has a story of its own,
 * only outlined when the system has nothing but the monument of a former outpost.
 * @param {number} dotRadius @param {number} faded 1 for the faded pass, 0 for the bright one
 * @param {number} leftEdge @param {number} rightEdge @param {number} topEdge @param {number} bottomEdge @returns {void}
 */
function drawMonumentMarks(dotRadius, faded, leftEdge, rightEdge, topEdge, bottomEdge) {
  const markSize = dotRadius + 3.5;
  for (const isStoried of [0, 1]) {
    ctx.beginPath();
    for (const systemIndex of MONUMENTS_BY_SYSTEM.keys()) {
      if (FADE[systemIndex] !== faded || HAS_STORIED_MONUMENT[systemIndex] !== isStoried) continue;
      const centerX = SX[systemIndex], centerY = SY[systemIndex];
      if (centerX < leftEdge || centerX > rightEdge || centerY < topEdge || centerY > bottomEdge) continue;
      ctx.moveTo(centerX, centerY - markSize * 1.2);
      ctx.lineTo(centerX + markSize, centerY + markSize * 0.8);
      ctx.lineTo(centerX - markSize, centerY + markSize * 0.8);
      ctx.closePath();
    }
    if (isStoried) { ctx.fillStyle = MONUMENT_FILL; ctx.fill(); }
    ctx.strokeStyle = MONUMENT_COLOR; ctx.lineWidth = isStoried ? 1.5 : 1; ctx.stroke();
  }
}
