# The Qalb ECG network

A small neural network that reads a 10 second, 12 lead ECG and answers five questions: normal, atrial fibrillation, left bundle branch block, right bundle branch block, signs of a heart attack. An ECG can get more than one "yes".

**For learning and research only. It is not a medical device: never use it for a patient.**

| File | Size | For |
| --- | --- | --- |
| [qalb.onnx](qalb.onnx) | 6 MB | Any language, with ONNX Runtime |
| [qalb.pt](qalb.pt) | 6 MB | PyTorch: the weights of `Net()` in [ai/net.py](../ai/net.py) |
| [rules.json](rules.json) | 1 KB | Calibration, and the limits for "yes", "no" and "not sure" |
| [../public/ai/heart.bin](../public/ai/heart.bin) | 3 MB | The same weights in half precision, read by [src/ai/net.js](../src/ai/net.js) in the browser |

## Try it

```bash
git clone https://github.com/Symooomzip/qalb
cd qalb
pip install -r model/requirements.txt
python model/predict.py public/game/48.bin
```

With your own ECG: save it with NumPy as 12 leads x time, in millivolts, then `python model/predict.py my_ecg.npy --rate 500`.

In PyTorch, from the folder `ai/`:

```python
import torch
from net import Net

net = Net()
net.load_state_dict(torch.load("../model/qalb.pt", weights_only=True))
net.eval()
scores = net(ecg)      # ecg: batch x 12 x 1000, in millivolts, cleaned by signals.clean
```

## What goes in

- 12 leads in the order I, II, III, aVR, aVL, aVF, V1 to V6, 10 seconds, 100 points a second, in **millivolts**.
- Cleaned by [ai/signals.py](../ai/signals.py): slow drift under 0.5 Hz and noise above 40 Hz removed. Skip this and the answers get worse.

## What comes out

Five raw scores, in the order `normal, afib, lbbb, rbbb, mi`. For each one:

```
probability = sigmoid(score * scale + shift)
"yes" if probability >= yes,  "no" if probability < no,  otherwise "not sure"
```

The limits are in `rules.json`. They were chosen on fold 9 so that 9 "yes" in 10 are right and at most 5% of the real cases get a "no".

## What is inside

1,546,357 parameters. One convolution (width 15), then ten residual blocks (width 9) that go from 40 to 144 channels while the signal gets shorter, then the mean and the maximum of each channel, and one linear layer.

## How good it is

Trained on 17,418 ECGs of PTB-XL (Germany). Tested once on 2,198 others, then once, unchanged, on 42,960 ECGs from China. Average precision, 1 is perfect:

| | Germany | China (weighted) |
| --- | --- | --- |
| Normal | 0.930 | 0.903 |
| Atrial fibrillation | 0.923 | 0.824 |
| Left bundle branch block | 0.931 | 0.907 |
| Right bundle branch block | 0.895 | 0.886 |
| Signs of a heart attack | 0.850 | not measurable |

## Known weaknesses

- It takes other fast rhythms, such as atrial flutter, for fibrillation. In China only 54% of its "yes" to fibrillation are right.
- It wrongly says "no" to 4.4% of the ECGs with signs of a heart attack.
- It finds only half of the right bundle branch blocks and is "not sure" about most of the others.
- It knows nothing about the other heart problems. "No" five times does not mean a healthy heart.
- On the Chinese ECGs, a simple model on classic measurements does just as well.

## Where it comes from

The weights were learned from [PTB-XL 1.0.3](https://physionet.org/content/ptb-xl/1.0.3/) by Wagner et al., PhysioNet, CC BY 4.0. Please cite PTB-XL if you use them. The full story is in the [main README](../README.md).

## Licence

[MIT](../LICENSE), like the code. The ECGs of PTB-XL keep their own licence, CC BY 4.0.
