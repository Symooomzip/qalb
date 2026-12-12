"""ecg-arrhythmia zip -> china_100.npy (ECGs x 12 leads x 1000 points, microvolts) and china.csv (labels, who counts in which row). The rules are in docs/protocol.md."""
import re, zipfile
import numpy as np, pandas as pd
from place import DATA
from signals import NAMES, clean

OPENED = {"01/010", "01/012", "01/015", "02/020", "02/023", "03/030"}          # folders seen before the test
LEADS = "I II III aVR aVL aVF V1 V2 V3 V4 V5 V6".split()
SINUS = {"426783006", "426177001", "427084000", "427393009"}
HEART_ATTACK = {"164865005", "54329005", "57054005"}

z = zipfile.ZipFile(DATA / "raw" / "ecg-arrhythmia-1.0.0.zip"); rows, signals, out = [], [], {"opened before": 0, "broken header": 0, "flat or missing lead": 0}
for f in sorted(n for n in z.namelist() if n.endswith(".hea")):
    if "/".join(f.split("/")[2:4]) in OPENED: out["opened before"] += 1; continue
    h = z.read(f).decode("latin1"); lines = h.splitlines(); get = lambda k: (re.search(rf"#\s*{k}:\s*(\S+)", h) or [0, ""])[1]
    if lines[0].split()[1:4] != ["12", "500", "5000"] or [(l.split() or [""])[-1] for l in lines[1:13]] != LEADS or any(l.split()[2] != "1000/mV" for l in lines[1:13]): out["broken header"] += 1; continue
    raw = np.frombuffer(z.read(f[:-4] + ".mat")[24:24 + 120000], "<i2").reshape(5000, 12).T
    if (raw.min(1) == raw.max(1)).any() or (raw == -32768).any(): out["flat or missing lead"] += 1; continue
    name = f.rsplit("/", 1)[1][:-4]; c = set(get("Dx").split(",")); first = int(name[2:]) <= 10646; vague = "6374002" in c
    r = {"name": name, "part": "shaoxing" if first else "ningbo", "age": float(get("Age")) if get("Age").isdigit() else np.nan, "sex": {"Male": 0, "Female": 1}.get(get("Sex"), np.nan),
         "normal": c <= SINUS, "afib": "164889003" in c, "lbbb": "733534002" in c, "rbbb": "713427006" in c, "mi": bool(c & HEART_ATTACK),
         "use_normal": True, "use_afib": first, "use_lbbb": not first and ("733534002" in c or not (vague or "164909002" in c)),
         "use_rbbb": not first and ("713427006" in c or not (vague or "59118001" in c)), "use_mi": bool(c & HEART_ATTACK) or "164917005" not in c, "codes": " ".join(sorted(c))}
    rows.append({k: int(v) if isinstance(v, bool) else v for k, v in r.items()}); signals.append(np.clip(clean(raw.astype(float), 500), -32000, 32000).astype("int16"))
    if len(rows) % 5000 == 0: print(len(rows), flush=True)
d = pd.DataFrame(rows); d.to_csv(DATA / "china.csv", index=False)
x = np.lib.format.open_memmap(DATA / "china_100.npy", "w+", "int16", (len(d), 12, 1000))
for i, s in enumerate(signals): x[i] = s
x.flush(); print("left out:", out, "| kept:", len(d), d.part.value_counts().to_dict())
for n in NAMES: u = d[d[f"use_{n}"] == 1]; print(f"{n:7} {int(u[n].sum()):6} cases in {len(u)}")
