"""The simple model. Learns on folds 1-8, looks at fold 9 only to stop. Fold 10 is never read here."""
import joblib, numpy as np
from joblib import Parallel, delayed
from sklearn.ensemble import HistGradientBoostingClassifier
from common import *
from simple import measure

x, d, y, fold = load(); use = np.flatnonzero(fold < 10)
f = np.full((len(x), 6 + 1 + 12 * 24), np.nan, "float32"); f[use] = np.array(Parallel(8, batch_size=200)(delayed(measure)(np.array(x[i])) for i in use))
f = np.c_[f, d.age.clip(0, 90), d.sex]; tr, va = fold < 9, fold == 9; models, best = [], []
for i, n in enumerate(NAMES):
    top = None
    for lr, leaves in ((.05, 15), (.05, 31), (.1, 15)):
        m = HistGradientBoostingClassifier(learning_rate=lr, max_leaf_nodes=leaves, max_iter=400, l2_regularization=1, early_stopping=True, validation_fraction=.1, random_state=0).fit(f[tr], y[tr, i])
        s = average_precision_score(y[va, i], m.predict_proba(f[va])[:, 1])
        if top is None or s > top[0]: top = (s, m, lr, leaves)
    models.append(top[1]); best.append(top[2:])
p = np.stack([m.predict_proba(f[va])[:, 1] for m in models], 1); show("simple, fold 9", y[va], p); print(best)
joblib.dump(models, OUT / "simple.joblib"); np.save(OUT / "simple_fold9.npy", p)
