// Live data from ESI: sovereignty, faction warfare, incursions, alliance names; refreshed every 30 minutes.

// ---------- live data from the EVE API (sovereignty, faction warfare) ----------
const ESI = 'https://esi.evetech.net/latest';
let LIVE = null, liveState = 'loading';
const liveEl = document.getElementById('live');
const loc = () => lang === 'ar' ? 'ar-u-nu-latn' : lang;
function renderLive() {
  liveEl.className = 'live ' + liveState;
  liveEl.disabled = liveState !== 'fail';
  liveEl.textContent = liveState === 'ok'
    ? t('liveOk').replace('{t}', LIVE.at.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }))
    : t(liveState === 'fail' ? 'liveFail' : 'liveLoading');
}
async function loadLive() {
  liveState = 'loading'; renderLive();
  try {
    const get = async p => { const r = await fetch(ESI + p); if (!r.ok) throw new Error(r.status); return r.json(); };
    const [sov, fw, incs] = await Promise.all([get('/sovereignty/map/'), get('/fw/systems/'), get('/incursions/')]);
    const sovM = new Map(), fwM = new Map(), incM = new Map(), ids = new Set(), names = new Map();
    for (const s of sov) { sovM.set(s.system_id, s); if (s.alliance_id) ids.add(s.alliance_id); else if (s.corporation_id) ids.add(s.corporation_id); }
    for (const f of fw) fwM.set(f.solar_system_id, f);
    // system id -> { inc: the incursion, staging: is it the staging system }
    for (const inc of incs) {
      for (const sid of inc.infested_solar_systems || []) incM.set(sid, { inc, staging: sid === inc.staging_solar_system_id });
      if (inc.staging_solar_system_id) incM.set(inc.staging_solar_system_id, { inc, staging: true });
    }
    const list = [...ids];
    for (let i = 0; i < list.length; i += 1000) {
      const r = await fetch(ESI + '/universe/names/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(list.slice(i, i + 1000)) });
      if (r.ok) for (const x of await r.json()) names.set(x.id, x.name);
    }
    LIVE = { sov: sovM, fw: fwM, inc: incM, names, at: new Date() };
    liveState = 'ok';
  } catch (err) {
    liveState = LIVE ? 'ok' : 'fail';   // keep showing older data if a refresh fails
  }
  renderLive();
  renderLiveSelects();
  renderFilterChips();
  // imported gates take their owner from sovereignty, so routes may change with it
  rebuildJb(); renderJbUI();
  if (route.wps.length) { computeRoute(); renderRoute(); }
  if (F.sov || F.fw || F.inc) computeMatches(); else redraw();
  if (sel >= 0) select(sel, false);
}
liveEl.addEventListener('click', () => { if (liveState === 'fail') loadLive(); });
