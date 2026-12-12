import numpy as np, pandas as pd
from sklearn.metrics import average_precision_score, roc_auc_score
from place import DATA
from signals import NAMES

OUT = DATA / "models"; OUT.mkdir(exist_ok=True)


def load():
    d = pd.read_csv(DATA / "ptbxl.csv"); x = np.load(DATA / "ptbxl_100.npy", mmap_mode="r")
    return x, d, d[NAMES].to_numpy("float32"), d.strat_fold.to_numpy()


def ap(y, p): return np.array([average_precision_score(y[:, i], p[:, i]) for i in range(y.shape[1])])
def auc(y, p): return np.array([roc_auc_score(y[:, i], p[:, i]) for i in range(y.shape[1])])
def show(title, y, p): print(f"{title:26} mean AP {ap(y, p).mean():.4f} |", "  ".join(f"{n} {a:.3f}" for n, a in zip(NAMES, ap(y, p))), "| AUC", auc(y, p).round(3), flush=True)
