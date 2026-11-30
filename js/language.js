// The current language (remembered in this browser), t(key) for a UI string, fmt(number) for numbers.

let lang = 'en';
try { const saved = localStorage.getItem('eveMapLang'); if (I18N[saved]) lang = saved; } catch (e) {}
const t = k => I18N[lang][k] ?? I18N.en[k];
const fmt = n => n.toLocaleString(lang === 'ar' ? 'ar-u-nu-latn' : lang);
