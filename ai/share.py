"""The chosen network -> model/: qalb.pt and qalb.onnx, the files to download. Checks that both give the scores of the training on fold 9."""
import shutil, numpy as np, onnxruntime, torch
from pathlib import Path
from common import *
from net import Net
import json

root = Path(__file__).resolve().parent.parent; where = root / "model"; best = json.loads((OUT / "rules.json").read_text())["net"]
state = torch.load(OUT / f"net{best}.pt", map_location="cpu", weights_only=True); torch.save(state, where / "qalb.pt"); shutil.copy(root / "public" / "ai" / "rules.json", where / "rules.json")
net = Net(); net.load_state_dict(state); net.eval()
torch.onnx.export(net, (torch.zeros(2, 12, 1000),), where / "qalb.onnx", input_names=["ecg"], output_names=["score"], dynamic_shapes=({0: torch.export.Dim("batch")},), external_data=False, dynamo=True)
x, d, y, fold = load(); X = np.array(x[fold == 9]).astype("float32") / 1000; run = onnxruntime.InferenceSession(where / "qalb.onnx")
z = np.concatenate([run.run(None, {"ecg": X[i:i + 64]})[0] for i in range(0, len(X), 64)]); print(len(X), "ECGs, largest difference in score", np.abs(z - np.load(OUT / f"net{best}_fold9.npy")).max())
