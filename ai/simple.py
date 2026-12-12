"""Classic measurements of an ECG, the kind a machine from the 1980s could make."""
import numpy as np


def beats(x):
    g = np.abs(np.diff(x, axis=1)); g = (g / (np.median(g.std(1)) + 1)).sum(0); g = np.convolve(g, np.ones(8) / 8, "same")
    limit, out = .45 * np.percentile(g, 98), []
    for i in range(1, len(g) - 1):
        if g[i] > limit and g[i] == g[max(0, i - 25):i + 26].max() and (not out or i - out[-1] > 25): out.append(i)
    return np.array(out), g


def measure(x):
    """12 leads x 1000 points, microvolts -> a row of numbers."""
    x = x.astype(np.float32); pk, g = beats(x); rr = np.diff(pk) / 100
    rhythm = [len(pk), *(np.percentile(rr, [10, 50, 90]) if len(rr) else [0] * 3), *((rr.std() / rr.mean(), np.abs(np.diff(rr)).mean() / rr.mean()) if len(rr) > 3 else (np.nan, np.nan))]
    cut = [x[:, p - 30:p + 45] for p in pk if p >= 30 and p + 45 <= 1000]
    if not cut: return np.r_[rhythm, np.full(1 + 12 * 24, np.nan)]
    m = np.median(cut, axis=0); m = m - np.median(m[:, 12:20], axis=1, keepdims=True)          # the average beat
    v = np.abs(np.diff(m, axis=1)).sum(0); wide = (v[15:50] > .18 * v[15:50].max()).sum()        # how long the spike lasts
    shape = m[:, 4:74].reshape(12, 14, 5).mean(2)                                                 # 14 steps of 50 ms
    q = m[:, 22:40]; extra = np.stack([q.max(1), q.min(1), q.argmax(1), q.argmin(1), np.abs(q).sum(1), m[:, 42:72].max(1), m[:, 42:72].min(1), m[:, 38:42].mean(1), m[:, 5:22].max(1), np.std([c - c.mean(1, keepdims=True) for c in cut], axis=0).mean(1)], 1)
    return np.r_[rhythm, wide, np.concatenate([shape, extra], 1).ravel()]
