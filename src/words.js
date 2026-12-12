import { T } from "./i18n.js";
// The five answers, in the order the AI gives them. STEPS: seconds after the spike when the caption changes.
const AR = { normal: "قلب سليم", afib: "الرجفان الأذيني", lbbb: "إحصار الحزمة اليسرى", rbbb: "إحصار الحزمة اليمنى", mi: "احتشاء عضلة القلب" };
const STEPS = { normal: [.08, .3, .52], afib: [.08, .3], lbbb: [.05, .17, .38, .6], rbbb: [.05, .13, .34, .56], mi: [.09, .32, .54] };
export const NAMES = Object.keys(AR);
export const HEARTS = Object.fromEntries(NAMES.map((n) => {
  const t = T.hearts[n], s = STEPS[n], after = (q) => { const i = s.findIndex((v) => q < v); return i < 0 ? s.length : i; };
  return [n, { ...t, ar: AR[n], now: (p, q) => t.now[n === "afib" ? after(q) : p < .1 ? 0 : p < q ? 1 : 2 + after(q)] }];
}));
export const percent = (v) => v > .995 ? T.over(99) : v < .005 ? T.under(1) : T.pc(Math.round(v * 100));
export const person = (q) => T.person(q.sex === "man", q.age);
export const list = (a) => a.length > 1 ? `${a.slice(0, -1).join(T.comma)}${T.and}${a.at(-1)}` : a[0];
const ltr = (s) => `<bdi dir="ltr">${s}</bdi>`;
export const signed = (n) => ltr(String(n).replace("-", "−"));
export const points = (p) => ltr(p > 0 ? "+1" : p < 0 ? "−1" : "0");
