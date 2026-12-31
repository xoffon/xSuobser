"use strict";

const i18n = (() => {
 const {default: fallback, languages, messages} = XSUOBSER_LOCALES;
 const preferenceKey = "xsuobser.language";
 const supported = new Map(languages.map(({code}) => [code.toLowerCase(), code]));
 const numberFormats = new Map();
 let active = fallback;
 let preference = "";
 let dateFormat;

 function detect(systemLanguage) {
  const parts = String(systemLanguage ?? "").toLowerCase().replace(/_/g, "-").split("-");
  while (parts.length) {
   const match = supported.get(parts.join("-"));
   if (match) return match;
   parts.pop();
  }
  return fallback;
 }

 function apply(selected, systemLanguage) {
  preference = supported.get(String(selected).toLowerCase()) ?? "";
  active = preference || detect(systemLanguage);
  numberFormats.clear();
  dateFormat = new Intl.DateTimeFormat(active, {dateStyle: "medium", timeZone: "UTC"});
 }

 function initialize(systemLanguage, storage) {
  let saved = "";
  try { saved = storage()?.getItem(preferenceKey) ?? ""; } catch {}
  apply(saved, systemLanguage);
 }

 function choose(selected, systemLanguage, storage) {
  apply(selected, systemLanguage);
  try {
   const local = storage();
   if (!local) return false;
   if (preference) local.setItem(preferenceKey, preference);
   else local.removeItem(preferenceKey);
   return true;
  } catch {
   return false;
  }
 }

 function t(key, args = {}) {
  const lookup = catalog => Object.prototype.hasOwnProperty.call(catalog, key) ? catalog[key] : "";
  return (lookup(messages[active]) || lookup(messages[fallback]) || key)
   .replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (token, name) =>
    Object.prototype.hasOwnProperty.call(args, name) ? String(args[name]) : token);
 }

 function number(value, digits = 2) {
  if (!Number.isFinite(value)) return "—";
  if (!numberFormats.has(digits)) {
   numberFormats.set(digits, new Intl.NumberFormat(active, {
    minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false
   }));
  }
  return numberFormats.get(digits).format(value);
 }

 function date(iso) {
  const time = Date.parse(iso + "T00:00:00Z");
  return Number.isFinite(time) ? dateFormat.format(time) : "";
 }

 return {languages, initialize, choose, t, number, date,
  get active() { return active; }, get preference() { return preference; }};
})();
