"""The ECGs of the site, all from PTB-XL fold 10, which the AI never saw in training.

public/ecg/<name>.json     the five hearts: one lead and the moment of each wave
public/game/<n>.bin        the 500 ECGs to practise on: 12 leads x 1000 points, int16 microvolts, exactly what the AI reads
public/game/list.json      who they are, what the doctors wrote, where to look, and a level from 1 to 3
public/mistakes.json       three times the AI did not get it, for the truth page
"""
import io, json, random, sys, zipfile
from pathlib import Path
import numpy as np, pandas as pd
from scipy.signal import butter, medfilt, sosfiltfilt

ROOT = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT / "ai"))
from place import DATA
from signals import NAMES
from simple import beats as find_beats

FS, LEADS = 500, "I II III aVR aVL aVF V1 V2 V3 V4 V5 V6".split()
HEARTS = {"normal": (1835, "II"), "afib": (10342, "II"), "lbbb": (16100, "V1"), "rbbb": (12552, "V1"), "mi": (6337, "V2")}
d = pd.read_csv(DATA / "ptbxl.csv"); x = np.load(DATA / "ptbxl_100.npy", mmap_mode="r"); r = np.load(DATA / "models" / "fold10.npz"); z = zipfile.ZipFile(DATA / "raw" / "ptb-xl-1.0.3.zip"); names = {n.rsplit("/", 1)[1]: n for n in z.namelist() if n.endswith("_hr.dat")}
row = {int(e): i for i, e in enumerate(r["ecg_id"])}; place = {int(e): i for i, e in enumerate(d.ecg_id)}
who = lambda e: {"age": int(min(90, d.age[place[e]])), "sex": ["man", "woman"][int(d.sex[place[e]])]}


# the leads that look at each wall of the heart, for the statements of the class "infarction"
WALLS = {"IMI": ("inferior", "II III aVF"), "ILMI": ("inferolateral", "II III aVF V5 V6"), "IPMI": ("inferoposterior", "II III aVF V1 V2"), "IPLMI": ("inferoposterior", "II III aVF V1 V2 V5 V6"), "ASMI": ("anteroseptal", "V1 V2 V3 V4"), "AMI": ("anterior", "V2 V3 V4"),
         "ALMI": ("anterolateral", "I aVL V3 V4 V5 V6"), "LMI": ("lateral", "I aVL V5 V6"), "PMI": ("posterior", "V1 V2 V3"), "INJAS": ("anteroseptal", "V1 V2 V3 V4"), "INJAL": ("anterolateral", "I aVL V3 V4 V5 V6"), "INJIN": ("inferior", "II III aVF"), "INJLA": ("lateral", "I aVL V5 V6"), "INJIL": ("inferolateral", "II III aVF V5 V6")}


def waves(e, fib):
    """All the leads at 500 Hz, cleaned, and for each beat: start of the small bump, start and end of the spike."""
    raw = np.frombuffer(z.read(names[f"{e:05d}_hr.dat"]), "<i2").reshape(-1, 12).T / 1000
    drift = np.array([medfilt(medfilt(np.pad(v, 400, "edge"), 101), 301)[400:-400] for v in raw]); y = sosfiltfilt(butter(3, 45, fs=FS, output="sos"), raw - drift, axis=1)
    # where the spikes start and end, seen on all the leads together
    slope = np.sqrt((np.gradient(y, axis=1) ** 2).sum(0)); slope = np.convolve(slope, np.ones(5) / 5, "same"); out = []
    for p in find_beats(np.array(x[place[e]], "float32"))[0] * 5:
        if p < 260 or p + 100 > 5000: continue
        p = p - 40 + int(slope[p - 40:p + 40].argmax()); calm = np.median(slope[p - 260:p - 60]) if not fib else np.median(slope); limit = calm + .1 * (slope[p] - calm); on = off = p
        while on > p - 70 and slope[on - 10:on].max() > limit: on -= 1
        while off < p + 80 and slope[off:off + 12].max() > calm + .05 * (slope[p] - calm): off += 1
        seg = y[1, on - 115:on - 12]; k = on - 115 + int(seg.argmax()); half = np.median(y[1, on - 14:on - 4]) + .18 * (y[1, k] - np.median(y[1, on - 14:on - 4])); ps = k
        while ps > k - 40 and y[1, ps] > half: ps -= 1
        out.append([ps, on, off])
    b = np.array(out); width = int(np.median(b[:, 2] - b[:, 1])); b[:, 2] = b[:, 1] + width; pr = b[:, 1] - b[:, 0]; far = abs(pr - np.median(pr)) > 10; b[far, 0] = b[far, 1] - int(np.median(pr))
    return y, b, width


def heart(name, e, lead):
    y, b, width = waves(e, name == "afib"); b = b[b[:, 1] + 380 < 5000]; pr = b[:, 1] - b[:, 0]
    start, end = b[0, 1] - 160, b[-1, 1] - 160; line = y[LEADS.index(lead)]; loop = line[start:end].copy(); n = 40; loop[-n:] += np.linspace(0, 1, n) * (loop[0] - loop[-1])
    uv = (loop[::2] * 1000).round().astype(int); i = row[e]; assert d.strat_fold[place[e]] == 10
    q = {"id": e, "lead": lead, **who(e), "rate": round(60 * FS / np.diff(b[:, 1]).mean()), "qrs": width / FS, "ai": r["p"][i].round(3).tolist(), "fs": 250, "microvolts": uv.tolist(),
         "beats": [{**({} if name == "afib" else {"p": round((v[0] - start) / FS, 3)}), "q": round((v[1] - start) / FS, 3)} for v in b[:-1].tolist()]}
    (ROOT / "public" / "ecg" / f"{name}.json").write_text(json.dumps(q, separators=(",", ":"))); print(name, e, q["rate"], "a minute, spike", width * 2, "ms, PR", int(np.median(pr)) * 2, "ms, range", uv.min(), uv.max(), "s", (end - start) / FS, [c for c in b[:, 1]])
    return y, b, start


if __name__ == "__main__":
    draw = [(n, *heart(n, *HEARTS[n]), HEARTS[n][1]) for n in NAMES]
    # the 500 ECGs to practise on: exactly one of the five answers, checked by a doctor. All the rare ones, and the rest drawn at random
    rng = random.Random(1); y = r["y"]; a = r["a"]; hearts = {h[0] for h in HEARTS.values()}; pool = {n: sorted(e for e, i in row.items() if y[i].sum() == 1 and y[i, k] == 1 and d.validated_by_human[place[e]] and e not in hearts) for k, n in enumerate(NAMES)}
    rare = {n: pool[n] for n in ("afib", "lbbb", "rbbb")}; rest = 500 - sum(map(len, rare.values())); chosen = [(e, n) for n, v in rare.items() for e in v] + [(e, n) for n, m in (("normal", rest // 2), ("mi", rest - rest // 2)) for e in rng.sample(pool[n], m)]
    rng.shuffle(chosen); items = []; folder = ROOT / "public" / "game"
    for old in folder.glob("*"): old.unlink()
    for i, (e, n) in enumerate(chosen):
        k, v = NAMES.index(n), a[row[e]]; right = v[k] == 1 and (v == 1).sum() == 1; (folder / f"{i}.bin").write_bytes(np.array(x[place[e]], "<i2").tobytes())
        q = {"id": e, "truth": n, **who(e), "ok": right}; _, b, width = waves(e, n == "afib"); q |= {"qrs": width * 2, "beats": [[round(u / FS, 2) for u in w[(1 if n == "afib" else 0):]] for w in b.tolist()]}
        if n == "mi": w = [WALLS[c] for c in d.codes[place[e]].split() if c in WALLS]; q |= {"walls": [c[0] for c in w], "leads": [l for l in LEADS if any(l in c[1].split() for c in w)]}
        items.append(q)
    # three levels inside each answer: what the AI recognises best is the easiest
    for k, n in enumerate(NAMES):
        group = sorted((q for q in items if q["truth"] == n), key=lambda q: -r["p"][row[q["id"]], k])
        for j, q in enumerate(group): q["level"] = 1 + 3 * j // len(group)
    t = pd.DataFrame(items); (folder / "list.json").write_text(json.dumps([{k: v for k, v in q.items() if k != "ok"} for q in items], separators=(",", ":")))
    print(pd.crosstab(t.truth, t.level)); print(t.groupby("truth").qrs.describe().round()); print("without walls", sum(q["truth"] == "mi" and not q["walls"] for q in items), "few beats", sum(len(q["beats"]) < 4 for q in items))
    (folder / "summary.json").write_text(json.dumps({"ecgs": len(items), "right": int(t.ok.sum()), "unsure": sum(int((a[row[e]] == 1).sum() == 0) for e, _ in chosen)}))
    # three failures: a false alarm in China, a missed heart attack, a "not sure". Drawn at random once, then kept
    c = pd.read_csv(DATA / "china.csv"); q = np.load(DATA / "models" / "china.npz"); cx = np.load(DATA / "china_100.npy", mmap_mode="r")
    i = int(np.flatnonzero(c["name"] == "JS02359")[0]); m, n = 15810, 8504
    line = lambda v, lead: [int(u) for u in v[LEADS.index(lead), 200:800]]
    out = {"alarm": {"id": c["name"][i], "lead": "II", "age": int(c.age[i]), "sex": ["man", "woman"][int(c.sex[i])], "ai": q["p"][i].round(3).tolist(), "microvolts": line(cx[i], "II")}}
    for k, e, lead in (("missed", m, "II"), ("unsure", n, "V1")): out[k] = {"id": e, "lead": lead, **who(e), "codes": d.codes[place[e]], "ai": r["p"][row[e]].round(3).tolist(), "microvolts": line(x[place[e]], lead)}
    (ROOT / "public" / "mistakes.json").write_text(json.dumps(out)); print({k: {u: w for u, w in v.items() if u != "microvolts"} for k, v in out.items()}, c.codes[i])
    if "--plot" in sys.argv:
        import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
        f, ax = plt.subplots(5, 1, figsize=(18, 20))
        for q, (n, sig, b, start, lead) in zip(ax, draw):
            q.plot(sig[LEADS.index(lead)], "k", lw=1); q.set_title(n)
            for v in b: [q.axvline(u, c=c, lw=.8) for u, c in zip(v, "brg")]
        plt.tight_layout(); plt.savefig(DATA / "tmp" / "hearts.png", dpi=60)
