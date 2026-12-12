"""A small 1D residual network: 12 leads x 1000 points -> 5 answers. Small enough to run in a phone's browser."""
import torch
from torch import nn


class Block(nn.Module):
    def __init__(self, a, b, stride):
        super().__init__()
        self.way = nn.Sequential(nn.Conv1d(a, b, 9, stride, 4, bias=False), nn.BatchNorm1d(b), nn.ReLU(True), nn.Dropout(.1), nn.Conv1d(b, b, 9, 1, 4, bias=False), nn.BatchNorm1d(b))
        self.short = nn.Sequential(nn.AvgPool1d(stride, stride, ceil_mode=True) if stride > 1 else nn.Identity(), nn.Conv1d(a, b, 1, bias=False), nn.BatchNorm1d(b)) if a != b or stride > 1 else nn.Identity()

    def forward(self, x): return torch.relu(self.way(x) + self.short(x))


class Net(nn.Module):
    def __init__(self, out=5, w=(40, 56, 80, 112, 144)):
        super().__init__()
        self.stem = nn.Sequential(nn.Conv1d(12, w[0], 15, 1, 7, bias=False), nn.BatchNorm1d(w[0]), nn.ReLU(True))
        self.body = nn.Sequential(*[m for a, b in zip((w[0],) + w, w) for m in (Block(a, b, 2), Block(b, b, 1))])
        self.head = nn.Sequential(nn.Dropout(.4), nn.Linear(w[-1] * 2, out))

    def forward(self, x):                                   # x in millivolts
        h = self.body(self.stem(x)); return self.head(torch.cat([h.mean(2), h.amax(2)], 1))
