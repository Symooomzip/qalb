"""The chosen network -> public/ai/heart.bin: the weights in half precision, in the order src/ai/net.js reads them. Batch normalisation is folded into the convolutions.

Also writes test ECGs and their scores, for:  node tools/check_ai.mjs
"""
import json, numpy as np, torch
from pathlib import Path
from common import *
from net import Net

where = Path(__file__).resolve().parent.parent / "public" / "ai"; where.mkdir(exist_ok=True); rules = json.loads((OUT / "rules.json").read_text())
net = Net(); net.load_state_dict(torch.load(OUT / f"net{rules['net']}.pt", map_location="cpu")); net.eval(); parts = []


def put(conv, norm):
    k = norm.weight / torch.sqrt(norm.running_var + norm.eps); parts.extend([conv.weight * k[:, None, None], norm.bias - norm.running_mean * k])


put(net.stem[0], net.stem[1])
for b in net.body:
    put(b.way[0], b.way[1]); put(b.way[4], b.way[5])
    if len(b.short._modules): put(b.short[1], b.short[2])
parts += [net.head[1].weight, net.head[1].bias]
w = np.concatenate([p.detach().numpy().ravel() for p in parts]).astype("<f2"); assert np.isfinite(w).all(); (where / "heart.bin").write_bytes(w.tobytes())
(where / "rules.json").write_text(json.dumps({"names": NAMES, **{k: [round(v, 5) for v in rules[k]] for k in ("scale", "shift", "yes", "no")}}))
x, d, y, fold = load(); X = np.array(x[fold == 9][:200]); test = DATA / "web"; test.mkdir(exist_ok=True); X.astype("<i2").tofile(test / "x.bin"); np.load(OUT / f"net{rules['net']}_fold9.npy")[:200].astype("<f4").tofile(test / "z.bin")
print("weights", len(w), "KB", round(len(w) * 2 / 1024))
