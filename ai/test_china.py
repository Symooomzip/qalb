"""The one test on the Chinese hospitals. Refuses to run twice. The rules are in docs/protocol.md."""
import json, sys, joblib, torch
from pathlib import Path
from common import *
from decide import answer, probability
from net import Net
from simple import measure

where = Path(__file__).resolve().parent.parent / "docs" / "results_china.json"
if where.exists(): sys.exit("This test was already done. Its results are in docs/results_china.json.")
d = pd.read_csv(DATA / "china.csv"); x = np.load(DATA / "china_100.npy"); y = d[NAMES].to_numpy(); use = d[[f"use_{n}" for n in NAMES]].to_numpy() == 1; rules = json.loads((OUT / "rules.json").read_text())
torch.set_grad_enabled(False); net = Net(); net.load_state_dict(torch.load(OUT / f"net{rules['net']}.pt", map_location="cpu")); net.eval()
z = torch.cat([net(torch.from_numpy(x[i:i + 128]).float() / 1000) for i in range(0, len(x), 128)]).numpy(); p = probability(z, rules); a = answer(p, rules)
f = np.c_[np.array(joblib.Parallel(6)(joblib.delayed(measure)(v) for v in x)), d.age.clip(0, 90), d.sex].astype("float32")
s = np.stack([m.predict_proba(f)[:, 1] for m in joblib.load(OUT / "simple.joblib")], 1); np.savez(OUT / "china.npz", p=p, s=s, a=a)
old = np.load(OUT / "fold10.npz"); common = old["y"].mean(0)                       # how common each condition is in fold 10


def weight(t, i): return np.where(t == 1, common[i] / t.mean(), (1 - common[i]) / (1 - t.mean()))
def wap(i, q, k): t = y[k, i]; return average_precision_score(t, q[k, i], sample_weight=weight(t, i))


main, out = range(4), {"ecgs": len(d), "answers": {}}
for i, n in enumerate(NAMES):
    k = np.flatnonzero(use[:, i]); t = y[k, i]; w = weight(t, i); v = a[k, i]; r = {"ecgs": len(k), "cases": int(t.sum())}
    for who, q, o in (("network", p, old["p"]), ("simple", s, old["s"])):
        r[who] = {"ap_weighted": wap(i, q, k), "ap_fold10": average_precision_score(old["y"][:, i], o[:, i]), "ap_raw": average_precision_score(t, q[k, i]), "auc": roc_auc_score(t, q[k, i]), "auc_fold10": roc_auc_score(old["y"][:, i], o[:, i])}
    r |= {"yes": int((v == 1).sum()), "yes_right_weighted": (w * t)[v == 1].sum() / w[v == 1].sum(), "yes_right_raw": t[v == 1].mean(), "cases_found": (v[t == 1] == 1).mean(), "cases_not_sure": (v[t == 1] == -1).mean(), "cases_missed": (v[t == 1] == 0).mean(), "not_sure": (v == -1).mean()}
    out["answers"][n] = r
rng = np.random.default_rng(0); b = []
for _ in range(1000):
    j = rng.integers(len(d), size=len(d)); ks = [j[use[j, i]] for i in main]; b.append([np.mean([wap(i, q, k) for i, k in zip(main, ks)]) for q in (p, s)])
b = np.array(b); span = lambda v: np.percentile(v, [2.5, 97.5]).tolist()
for c, who in enumerate(("network", "simple")):
    r = [out["answers"][NAMES[i]][who] for i in main]; out[who] = {"main_score": np.mean([q["ap_weighted"] for q in r]), "interval": span(b[:, c]), "same_four_on_fold10": np.mean([q["ap_fold10"] for q in r])}
out |= {"difference_interval": span(b[:, 0] - b[:, 1]), "ecgs_with_a_not_sure": (a == -1).any(1).mean()}
tidy = lambda o: {k: tidy(v) for k, v in o.items()} if isinstance(o, dict) else [tidy(v) for v in o] if isinstance(o, list) else round(float(o), 4) if isinstance(o, (float, np.floating)) else o
where.write_text(json.dumps(tidy(out), indent=1)); print(json.dumps(tidy(out), indent=1))
