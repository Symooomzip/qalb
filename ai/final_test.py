"""The one test on fold 10. Refuses to run twice."""
import json, sys, joblib, torch
from pathlib import Path
from common import *
from decide import answer, probability, report
from net import Net
from simple import measure

where = Path(__file__).resolve().parent.parent / "docs" / "results.json"
if where.exists(): sys.exit("Fold 10 was already used. Its results are in docs/results.json.")
x, d, y, fold = load(); t = np.flatnonzero(fold == 10); y = y[t]; X = np.array(x[t]); rules = json.loads((OUT / "rules.json").read_text())
net = Net(); net.load_state_dict(torch.load(OUT / f"net{rules['net']}.pt", map_location="cpu")); net.eval()
with torch.no_grad(): z = torch.cat([net(torch.from_numpy(X[i:i + 128]).float() / 1000) for i in range(0, len(X), 128)]).numpy()
f = np.c_[np.array([measure(v) for v in X]), d.age.clip(0, 90).to_numpy()[t], d.sex.to_numpy()[t]].astype("float32")
s = np.stack([m.predict_proba(f)[:, 1] for m in joblib.load(OUT / "simple.joblib")], 1); p = probability(z, rules); a = answer(p, rules)
show("simple, fold 10", y, s); show("network, fold 10", y, p)
rng = np.random.default_rng(0); groups = [np.flatnonzero(v) for v in (d.patient_id.to_numpy()[t][None] == np.unique(d.patient_id.to_numpy()[t])[:, None])]; b = []
for _ in range(1000):
    i = np.concatenate([groups[k] for k in rng.integers(len(groups), size=len(groups))]); b.append((ap(y[i], p[i]).mean(), ap(y[i], s[i]).mean()))
b = np.array(b); span = lambda v: [round(float(q), 4) for q in np.percentile(v, [2.5, 97.5])]
out = {"ecgs": len(t), "patients": len(groups), "network": {"mean_ap": round(float(ap(y, p).mean()), 4), "interval": span(b[:, 0]), "ap": dict(zip(NAMES, ap(y, p).round(4).tolist())), "auc": dict(zip(NAMES, auc(y, p).round(4).tolist()))},
       "simple": {"mean_ap": round(float(ap(y, s).mean()), 4), "interval": span(b[:, 1]), "ap": dict(zip(NAMES, ap(y, s).round(4).tolist())), "auc": dict(zip(NAMES, auc(y, s).round(4).tolist()))},
       "difference_interval": span(b[:, 0] - b[:, 1]), "answers": report(y, a), "ecgs_with_a_not_sure": round(float((a == -1).any(1).mean()), 4)}
where.write_text(json.dumps(out, indent=1)); np.savez(OUT / "fold10.npz", p=p, s=s, a=a, y=y, ecg_id=d.ecg_id.to_numpy()[t]); print(json.dumps(out, indent=1))
