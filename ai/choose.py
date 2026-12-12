"""Every choice, on fold 9 only: which network, calibration, and the limits for "not sure". Writes models/rules.json.   python ai/choose.py 0 1 2"""
import json, sys
from sklearn.linear_model import LogisticRegression
from common import *
from decide import answer, probability, report

x, d, y, fold = load(); y = y[fold == 9]; seeds = sys.argv[1:]
scores = {s: np.load(OUT / f"net{s}_fold9.npy") for s in seeds}
for s, z in scores.items(): show(f"net {s}, fold 9", y, z)
show("simple, fold 9", y, np.load(OUT / "simple_fold9.npy"))
best = max(seeds, key=lambda s: ap(y, scores[s]).mean()); z = scores[best]
rules = {"net": best, "scale": [], "shift": [], "yes": [], "no": []}
for i in range(len(NAMES)):
    m = LogisticRegression().fit(z[:, i:i + 1], y[:, i]); rules["scale"].append(float(m.coef_[0, 0])); rules["shift"].append(float(m.intercept_[0]))
p = probability(z, rules)
for i in range(len(NAMES)):
    t, q = y[:, i] == 1, p[:, i]; order = np.sort(np.unique(q))
    yes = next(v for v in order if t[q >= v].mean() >= .9)                 # from here up, 9 "yes" in 10 are right
    no = np.quantile(q[t], .05)                                             # below this, 5% of the real cases
    if no > yes: yes = no = float(np.sqrt(yes * no))                        # both promises hold with a single limit
    rules["yes"].append(float(yes)); rules["no"].append(float(no))
a = answer(p, rules); (OUT / "rules.json").write_text(json.dumps(rules, indent=1)); print(json.dumps(rules))
for n, r in report(y, a).items(): print(n, r)
print("ECGs with at least one 'not sure':", round(float((a == -1).any(1).mean()), 3))
