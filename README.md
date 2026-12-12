# Qalb · قلب

**Live: [qalb-ecg.vercel.app](https://qalb-ecg.vercel.app)**

A site to learn to read ECGs, on 500 real patients, with a 3D heart that shows what is going on. For students of medicine and nursing. In English, French and Arabic.

![A 3D heart with a right bundle branch block, beating in time with a real ECG](docs/img/hearts.jpg)

- **Hearts:** five 3D hearts (healthy, atrial fibrillation, left and right bundle branch block, signs of a heart attack), each beating in time with one real ECG.
- **Training:** a real ECG, a question, then the answer of the doctors and the place to look at, in yellow. Three levels. ECGs you miss come back after 3, 8 and 20 others.
- **Duel:** six ECGs against a small AI that can also say "not sure". A wrong answer costs a point.
- **Duel with a friend:** send a link. Both of you get the same ECG at the same moment, each in your own language, with the AI as the third player.
- **Mistakes:** every result of the AI, in Germany and in China, with the failures.

| Training | Duel |
| --- | --- |
| ![The answer, with the place to look at in yellow](docs/img/training.jpg) | ![You vs the AI](docs/img/duel.jpg) |

Two friends in the same duel, one in English and one in Arabic:

![A live duel on two phones](docs/img/live.jpg)

No doctor has checked the explanations yet. The right answers come from the doctors who labelled the data. The yellow zones come from a calculation ([pipeline/make_ecgs.py](pipeline/make_ecgs.py)): on these 500 ECGs it measures a median spike of 80 ms for normal ones, 140 ms for left and 134 ms for right bundle branch block.

For learning only. This is not a medical tool.

## What is real and what is drawn

- **Real:** the ECG lines (cleaned of slow drift and mains hum) and the moment of each beat. The shape of the heart.
- **Drawn by us:** the path of the electricity inside the heart, how the walls move and where the dead patch sits. They follow the timing of the ECG, but they were not measured on these patients.

## The AI

A small neural network reads a 12 lead ECG and looks for five things. It runs in the browser with no library: [src/ai/net.js](src/ai/net.js) is about 40 lines of JavaScript that give the same scores as PyTorch (largest difference 0.004 on 200 ECGs). The weights are 3 MB, and one ECG takes about half a second on a desktop PC.
Tested once, on 2,198 ECGs from 1,904 patients it had never seen (PTB-XL fold 10):

| Average precision | Network | Simple model |
| --- | --- | --- |
| Normal | 0.930 | 0.916 |
| Atrial fibrillation | 0.923 | 0.914 |
| Left bundle branch block | 0.931 | 0.864 |
| Right bundle branch block | 0.895 | **0.905** |
| Signs of a heart attack | 0.850 | 0.822 |
| **Mean** (95% interval) | **0.906** (0.883 to 0.926) | 0.884 (0.853 to 0.912) |

The gain is small: 0.001 to 0.043. The two bundle branch blocks have only 54 cases each.

It can say "not sure", and does so for at least one of the five on 46% of the ECGs. When it says "yes" it is right about 9 times in 10, except for right bundle branch block (84%).
It wrongly says "no" to 4.4% of the ECGs with signs of a heart attack and 6.6% of those with atrial fibrillation.

The rules were written before training: [docs/protocol.md](docs/protocol.md). All the numbers: [docs/results.json](docs/results.json).

### In two hospitals on another continent

Then the same AI, unchanged, read 42,960 ECGs from Shaoxing and Ningbo in China. One run, with the rules [written first](docs/protocol.md).
Conditions are rarer there, so each score is weighted to be comparable with the first test.

| Average precision | Network, Germany | Network, China | Simple model, China |
| --- | --- | --- | --- |
| Normal | 0.930 | 0.903 | 0.903 |
| Atrial fibrillation | 0.923 | 0.824 | 0.819 |
| Left bundle branch block | 0.931 | 0.907 | **0.928** |
| Right bundle branch block | 0.895 | 0.886 | **0.893** |
| **Mean of the four** (95% interval in China) | 0.920 | **0.880** (0.867 to 0.892) | **0.886** (0.875 to 0.897) |

- **The network travels fairly well, but loses its lead.** In China it only ties with the simple model (difference between -0.018 and 0.006).
- **Its "yes" to atrial fibrillation is too quick.** Right 90% of the time in Germany, 54% here after weighting (77% before). 470 of its 497 false alarms are other fast rhythms that start in the atria, such as flutter. The training data had fewer than 100 of these. It missed 1 fibrillation in 1,671.
- **It is careful with right bundle branch block.** "Yes" is right 94% of the time, but it finds only 39% of the cases and is "not sure" about 54%.
- **Signs of a heart attack are not in the mean.** Only 201 ECGs carry that label, probably because old infarctions were not labelled. It missed 3 of them, but said "yes" to 1,809 ECGs without the label.
- It was "not sure" about at least one of the five on 48% of the ECGs.

All the numbers: [docs/results_china.json](docs/results_china.json). The mistakes: `ai/look_china.py`.

## The live duel

[live/room.js](live/room.js) is one small room per duel, on Cloudflare Durable Objects. It keeps the ECG numbers, the clock and the answers, and does not show an answer before both have played (or 60 seconds have passed). A player who loses the connection or reloads the page comes back to the same place. Names and answers are deleted two hours after the end.

The room does not know the right answers, the pages do the marking: fine between friends, not for a competition.

`node tools/two_players.mjs` plays a full duel in two browser pages, with a reload, a departure and a third person at the door.

## Credits

- ECG: PTB-XL 1.0.3, Wagner et al., PhysioNet, [CC BY 4.0](https://physionet.org/content/ptb-xl/1.0.3/)
- Second test: A large scale 12-lead electrocardiogram database for arrhythmia study 1.0.0, Zheng et al., PhysioNet, [CC BY 4.0](https://physionet.org/content/ecg-arrhythmia/1.0.0/)
- Heart and vessels: Human Reference Atlas 3D Reference Organs (female heart v1.3, blood vasculature), HuBMAP, [CC BY 4.0](https://humanatlas.io/3d-reference-library), simplified and recoloured
- Fonts: Rakkas and Readex Pro, SIL Open Font License

## Run it

```bash
npm install
npm run dev
npx wrangler dev -c live/wrangler.jsonc   # the room for two friends, in another terminal
```

For the real site, build with `VITE_LIVE=wss://<your room>` and add the address of the site to `SITES` in `live/wrangler.jsonc`. Without `VITE_LIVE`, the button for two friends is hidden. The texts are in `src/lang/`.

`public/` already holds the prepared files. To rebuild them: `node pipeline/make_heart.mjs`, then `python pipeline/make_ecgs.py` (after both tests below, it uses their results).

To train the AI again: put the PTB-XL zip in `data/raw/` (or set `QALB_DATA` to another folder), then run `ai/prepare.py`, `ai/train_simple.py`, `ai/train_net.py 0` (then 1 and 2), `ai/choose.py 0 1 2`, `ai/final_test.py` and `ai/export.py`. `node tools/check_ai.mjs` compares the browser version with PyTorch.

For the second test: put the `ecg-arrhythmia` zip in the same folder, then run `ai/prepare_china.py` and `ai/test_china.py`. Both final tests refuse to run again while their results file exists.
