"""From raw scores to "yes", "no" or "not sure"."""
import numpy as np


def logit(p): p = np.clip(p, 1e-6, 1 - 1e-6); return np.log(p / (1 - p))


def probability(score, r): return 1 / (1 + np.exp(-(score * np.array(r["scale"]) + np.array(r["shift"]))))


def answer(p, r):
    """1 yes, 0 no, -1 not sure, for each of the five."""
    return np.where(p >= np.array(r["yes"]), 1, np.where(p < np.array(r["no"]), 0, -1))


def report(y, a):
    """For each of the five: how good are the answers, and how often is there none."""
    out = {}
    for i, n in enumerate(NAMES):
        t, v = y[:, i] == 1, a[:, i]
        out[n] = {"cases": int(t.sum()), "yes": int((v == 1).sum()), "yes_right": round(float(t[v == 1].mean()), 4) if (v == 1).any() else None,
                  "cases_found": round(float((v[t] == 1).mean()), 4), "cases_not_sure": round(float((v[t] == -1).mean()), 4), "cases_missed": round(float((v[t] == 0).mean()), 4),
                  "not_sure": round(float((v == -1).mean()), 4)}
    return out


from signals import NAMES  # noqa: E402
