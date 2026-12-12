// English first. The choice comes from the address (?lang=fr), then from the last visit.
const LANGS = { en: () => import("./lang/en.js"), fr: () => import("./lang/fr.js"), ar: () => import("./lang/ar.js") }, asked = new URLSearchParams(location.search).get("lang"), $ = (s) => document.querySelector(s);
let saved; try { if (Object.hasOwn(LANGS, asked)) localStorage.setItem("qalb-lang", asked); saved = localStorage.getItem("qalb-lang"); } catch { /* private window */ }
export const lang = [asked, saved].find((l) => l && Object.hasOwn(LANGS, l)) ?? "en", rtl = lang === "ar", T = (await LANGS[lang]()).default;
export const fixed = (v, n) => lang === "fr" ? v.toFixed(n).replace(".", ",") : v.toFixed(n);
export const count = (v) => v.toLocaleString(lang === "fr" ? "fr" : "en");
export const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// the page itself is written in English; the rest is filled in here
Object.assign(document.documentElement, { lang, dir: rtl ? "rtl" : "ltr" });
document.querySelectorAll("[data-t]").forEach((e) => { e.textContent = T.page[e.dataset.t]; });
document.querySelectorAll("[data-label]").forEach((e) => e.setAttribute("aria-label", T.page[e.dataset.label]));
$("#hearts .full").textContent = T.hearts.normal.full; $(".story").textContent = T.hearts.normal.story;
if (rtl) Object.assign($("#hearts .full"), { lang: "en", dir: "ltr" });                      // students also need the English name
const choice = $(".lang select"); choice.value = lang; $(".lang span").textContent = { en: "EN", fr: "FR", ar: "ع" }[lang];
choice.addEventListener("change", () => { const u = new URL(location.href); u.searchParams.set("lang", choice.value); location.href = u; });
