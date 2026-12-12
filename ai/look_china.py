"""After the test: who are the mistakes? Explains the result, changes nothing. Reads models/china.npz."""
from common import *

d = pd.read_csv(DATA / "china.csv"); r = np.load(OUT / "china.npz"); p, s, a = r["p"], r["s"], r["a"]; codes = d.codes.str.split().map(set); has = lambda *c: codes.map(lambda v: bool(v & set(c))).to_numpy(); sh = (d.part == "shaoxing").to_numpy()
NAME = {"426177001": "slow sinus", "426783006": "sinus", "164890007": "flutter", "427084000": "fast sinus", "164934002": "T change", "55827005": "left high voltage", "55930002": "ST-T change", "59931005": "T inversion", "427393009": "irregular sinus", "164889003": "fibrillation", "429622005": "ST down", "39732003": "left axis", "284470004": "early atrial beats", "10370003": "pacemaker", "428750005": "ST-T", "713427006": "complete RBBB", "427172004": "early ventricular beats", "17338001": "early ventricular beats", "164917005": "abnormal Q", "164930006": "ST", "698252002": "slow conduction", "426761007": "supraventricular tachycardia", "365413008": "poor R progression", "713422000": "atrial tachycardia", "733534002": "complete LBBB", "445118002": "left anterior block", "713426002": "incomplete RBBB", "251146004": "low voltage"}
for i, n in enumerate(NAMES):
    u = d[f"use_{n}"].to_numpy() == 1; t = d[n].to_numpy() == 1; w = u & ~t & (a[:, i] == 1); c = codes[w].explode().value_counts().head(8)
    print(f"\n{n}: {w.sum()} wrong yes. Their labels:", ", ".join(f"{NAME.get(k, k)} {v / w.sum():.0%}" for k, v in c.items()))
    m = u & t & (a[:, i] == 0); print(f"   {m.sum()} cases called no:", codes[m].explode().map(lambda k: NAME.get(k, k)).value_counts().head(6).to_dict())
fl = has("164890007"); A = sh & ~has("164889003"); yes = a[:, 1] == 1
print("\nShaoxing flutter called fibrillation", (yes & fl & sh).sum(), "of", (fl & sh).sum(), "| other ECGs called fibrillation", (yes & A & ~fl).sum(), "of", (A & ~fl).sum())
k = sh & ~(fl & ~has("164889003")); t = d.afib.to_numpy()[k]; c = np.load(OUT / "fold10.npz")["y"][:, 1].mean(); w = np.where(t == 1, c / t.mean(), (1 - c) / (1 - t.mean()))
print(f"AF row without flutter: weighted AP network {average_precision_score(t, p[k, 1], sample_weight=w):.3f}, simple {average_precision_score(t, s[k, 1], sample_weight=w):.3f}, yes right {((w * t)[yes[k]].sum() / w[yes[k]].sum()):.3f}")
print(f"Ningbo flutter code called fibrillation {(yes & fl & ~sh).mean() / (fl & ~sh).mean():.0%}")
for n, g in {"complete LBBB": has("733534002"), "pacemaker": has("10370003"), "abnormal Q": has("164917005"), "Shaoxing RBBB code": has("59118001") & sh, "Shaoxing LBBB code": has("164909002") & sh}.items(): print(f"{n:20} {g.sum():5} ECGs, says yes to:", {m: f"{v:.0%}" for m, v in zip(NAMES, (a[g] == 1).mean(0))})
