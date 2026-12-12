"""The neural network. Learns on folds 1-8, fold 9 chooses the best epoch. Fold 10 is never read here.   python ai/train_net.py <seed> [epochs]"""
import sys, time, numpy as np, torch
from common import *
from net import Net

seed = int(sys.argv[1]); epochs = int(sys.argv[2]) if len(sys.argv) > 2 else 30
torch.manual_seed(seed); np.random.seed(seed); torch.backends.cudnn.benchmark = True; dev = "cuda"
x, d, y, fold = load(); tr, va = np.flatnonzero(fold < 9), np.flatnonzero(fold == 9)
X = torch.from_numpy(np.array(x[tr])).to(dev); V = torch.from_numpy(np.array(x[va])).to(dev); 
# the five answers first, then every other statement seen at least 40 times: more to learn from the same ECGs
codes = d.codes.fillna("").str.split(); count = codes.iloc[tr].explode().value_counts(); more = [c for c in count.index if count[c] >= 40]
Y = torch.from_numpy(np.c_[y[tr], np.array([[c in s for c in more] for s in codes.iloc[tr]], "float32")]).to(dev); weight = torch.tensor([1.] * 5 + [.5] * len(more), device=dev)


def vary(b):                                             # small changes an electrocardiograph could make
    n, _, t = b.shape; b = torch.roll(b, int(np.random.randint(-200, 200)), 2)
    b = b * (1 + .15 * torch.randn(n, 1, 1, device=dev)) * (1 + .05 * torch.randn(n, 12, 1, device=dev))
    b = b + torch.randn_like(b) * .02 * torch.rand(n, 1, 1, device=dev)
    time_ = torch.linspace(0, 6.283, t, device=dev); b = b + .05 * torch.rand(n, 12, 1, device=dev) * torch.sin(time_ * (1 + 4 * torch.rand(n, 1, 1, device=dev)) + 6.283 * torch.rand(n, 12, 1, device=dev))
    return b * (torch.rand(n, 12, 1, device=dev) > .04)  # now and then an electrode falls off


def predict(net, data):
    net.eval()
    with torch.no_grad(): return torch.cat([net(data[i:i + 256].float() / 1000) for i in range(0, len(data), 256)]).float().cpu().numpy()


net = Net(5 + len(more)).to(dev); slow = torch.optim.swa_utils.AveragedModel(net, multi_avg_fn=torch.optim.swa_utils.get_ema_multi_avg_fn(.998), use_buffers=True); print("parameters", sum(p.numel() for p in net.parameters())); size = 96; steps = len(X) // size
opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05); plan = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, epochs * steps, pct_start=.25)
best = 0
for e in range(epochs):
    net.train(); order = torch.randperm(len(X), device=dev); total, t0 = 0, time.time()
    for s in range(steps):
        i = order[s * size:(s + 1) * size]; j = i[torch.randperm(size, device=dev)]; k = float(np.random.beta(.3, .3))
        loss = (torch.nn.functional.binary_cross_entropy_with_logits(net(k * vary(X[i].float() / 1000) + (1 - k) * vary(X[j].float() / 1000)), k * Y[i] + (1 - k) * Y[j], reduction="none").mean(0) * weight).mean()
        opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(net.parameters(), 2.); opt.step(); plan.step(); slow.update_parameters(net); total += loss.detach()
    p = predict(slow.module, V)[:, :5]; score = ap(y[va], p).mean()
    if score > best: best = score; torch.save({k: v[:5] if k.startswith("head.1") else v for k, v in slow.module.state_dict().items()}, OUT / f"net{seed}.pt"); np.save(OUT / f"net{seed}_fold9.npy", p)
    print(f"epoch {e + 1} loss {total.item() / steps:.4f} fold 9 AP {score:.4f} best {best:.4f} {time.time() - t0:.0f}s", flush=True)
show(f"net {seed}, fold 9", y[va], np.load(OUT / f"net{seed}_fold9.npy"))
