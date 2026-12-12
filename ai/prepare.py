"""PTB-XL zip -> data/ptbxl_100.npy (ECGs x 12 leads x 1000 points, microvolts) and data/ptbxl.csv (labels, folds)."""
import ast, io, zipfile
import numpy as np, pandas as pd
from place import DATA
from signals import clean

z = zipfile.ZipFile(DATA / "raw" / "ptb-xl-1.0.3.zip")
root = next(n for n in z.namelist() if n.endswith("ptbxl_database.csv")).rsplit("/", 1)[0] + "/"
d = pd.read_csv(io.BytesIO(z.read(root + "ptbxl_database.csv")))
s = pd.read_csv(io.BytesIO(z.read(root + "scp_statements.csv")), index_col=0)
heart_attack = set(s.index[s.diagnostic_class == "MI"])
codes = d.scp_codes.map(lambda c: set(ast.literal_eval(c)))
for name, want in {"normal": {"NORM"}, "afib": {"AFIB"}, "lbbb": {"CLBBB"}, "rbbb": {"CRBBB"}, "mi": heart_attack}.items():
    d[name] = codes.map(lambda c: int(bool(c & want)))
x = np.lib.format.open_memmap(DATA / "ptbxl_100.npy", "w+", "int16", (len(d), 12, 1000))
for i, f in enumerate(d.filename_lr):
    raw = np.frombuffer(z.read(f"{root}{f}.dat"), "<i2").reshape(-1, 12).T          # already in microvolts
    x[i] = np.clip(clean(raw.astype(float), 100), -32000, 32000)
x.flush()
d["codes"] = codes.map(lambda c: " ".join(sorted(c)))
d[["ecg_id", "patient_id", "age", "sex", "strat_fold", "validated_by_human", "normal", "afib", "lbbb", "rbbb", "mi", "codes"]].to_csv(DATA / "ptbxl.csv", index=False)
group = d.strat_fold.map(lambda f: "train" if f < 9 else "choose" if f == 9 else "test")
print(d.groupby(group)[["normal", "afib", "lbbb", "rbbb", "mi"]].sum().assign(all=group.value_counts()), "\nnone of the five:", int((d[["normal", "afib", "lbbb", "rbbb", "mi"]].sum(axis=1) == 0).sum()))
