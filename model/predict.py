"""Read one ECG with the Qalb network. For learning, not for patients.

    pip install -r model/requirements.txt
    python model/predict.py public/game/48.bin              an ECG of this repository
    python model/predict.py my_ecg.npy --rate 500          yours: 12 leads x time, in millivolts, 10 seconds

Lead order: I, II, III, aVR, aVL, aVF, V1 to V6.
"""
import argparse, json, sys
from pathlib import Path
import numpy as np, onnxruntime
here = Path(__file__).resolve().parent; sys.path.insert(0, str(here.parent / "ai"))
from signals import clean  # noqa: E402

a = argparse.ArgumentParser(); a.add_argument("ecg"); a.add_argument("--rate", type=int, help="points a second, a multiple of 100"); a = a.parse_args()
if a.ecg.endswith(".bin"): x = np.fromfile(a.ecg, "<i2").reshape(12, 1000)                # already cleaned, microvolts, 100 points a second
else:
    if not a.rate or a.rate % 100: sys.exit("Give the rate of your ECG, for example --rate 500. It must be a multiple of 100.")
    x = np.load(a.ecg)
    if x.shape != (12, a.rate * 10): sys.exit(f"Expected 12 leads x {a.rate * 10} points (10 seconds), got {x.shape}.")
    if np.abs(x).max() > 50: sys.exit("These values are too high for millivolts. Divide microvolts by 1000.")
    x = clean(x * 1000., a.rate)

r = json.loads((here / "rules.json").read_text())
score = onnxruntime.InferenceSession(here / "qalb.onnx").run(None, {"ecg": (x / 1000).astype("float32")[None]})[0][0]
p = 1 / (1 + np.exp(-(score * r["scale"] + r["shift"])))                                    # calibrated probability
for n, v, yes, no in zip(r["names"], p, r["yes"], r["no"]): print(f"{n:8} {v:6.1%}  {'yes' if v >= yes else 'no' if v < no else 'not sure'}")
