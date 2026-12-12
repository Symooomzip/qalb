# How the AI is trained and tested

Written on 12 December 2026, before any model was trained.

## The question
From a 10 second, 12 lead ECG, which of these does it show? An ECG can show more than one.

| Name | PTB-XL statements |
| --- | --- |
| Normal | `NORM` |
| Atrial fibrillation | `AFIB` |
| Left bundle branch block | `CLBBB` (complete) |
| Right bundle branch block | `CRBBB` (complete) |
| Signs of a heart attack | every statement of the class `MI` (old or recent) |

A statement counts whatever its likelihood, as in the usual PTB-XL benchmark. ECGs with none of the five stay in the data.

## Who is in which group
The official PTB-XL folds. A patient is never in two folds.

- Folds 1 to 8: training.
- Fold 9: every choice (when to stop, calibration, thresholds, "not sure").
- Fold 10: **one** final test.
- The Chinese hospital data: not opened for modelling until everything above is fixed, then **one** test (step 3).
  Exception, already done: 200 of its ECGs were used on 12 December in a check of heartbeat spacing, without any model.

## What we compare
- **Simple model:** gradient boosting on classic measurements (heart rate, irregularity, the shape of the average beat).
- **Neural network:** a small 1D residual network on the raw signal.

Main score: average precision, averaged over the five answers, on fold 10, with a 95% interval from resampling patients.
The network is kept only if it beats the simple model.

## "Not sure"
For each of the five, two limits are set on fold 9. Above the upper limit the answer is yes, below the lower limit it is no, between them it is "not sure".
Target: at least 90% of the "yes" answers are right, and at most 5% of the real cases get a "no".
We report how often the AI refuses to answer, next to how often it is right when it does answer.

## Changes
- **12 December, before fold 10 was opened.** The first three networks only tied with the simple model on fold 9 (mean average precision 0.892, 0.889, 0.882 against 0.888).
  Second recipe, for the same folds: a smaller network that also learns the other PTB-XL statements (only the five are used afterwards), blended examples (mixup) and averaged weights.
- **12 December, just before opening fold 10.** Second recipe on fold 9: 0.899, 0.895, 0.898, all above the simple model. Kept: network 0, with the calibration and limits saved in `rules.json`. Nothing changes after this line.

# The second hospital data (step 3)

Written on 12 December 2026, after counting the labels, before any model saw these ECGs.

**Data:** PhysioNet `ecg-arrhythmia` 1.0.0: 45,152 ECGs from Shaoxing People's Hospital and Ningbo First Hospital, China.
The network, its calibration, its limits and the simple model stay exactly as they are. One run, published whatever the score.

## The labels do not say the same thing in both hospitals
Records JS00001 to JS10646 (10,247 ECGs) and the rest (34,905) were labelled differently. We call them Shaoxing and Ningbo.
For each answer we use only the part where the label means what it meant in training.

| Answer | Cases | Where | Left out of this row |
| --- | --- | --- | --- |
| Normal | only sinus rhythm, slow, fast or irregular sinus rhythm, nothing else. In PTB-XL such ECGs are always `NORM` | both | nobody |
| Atrial fibrillation | 164889003 | Shaoxing | Ningbo: 7,615 "flutter" and 0 fibrillation, so the two were mixed |
| Left bundle branch block | 733534002 (complete) | Ningbo | Shaoxing: its code also covers blocks of half the bundle. Ningbo ECGs with "left" or "bundle branch block" without more detail |
| Right bundle branch block | 713427006 (complete) | Ningbo | Shaoxing: complete or not is unknown. Ningbo ECGs with "right" or "bundle branch block" without more detail |
| Signs of a heart attack | 164865005, 54329005, 57054005 | both | ECGs labelled "abnormal Q wave" without infarction: often the sign of an old one |

The heart attack row has very few cases for so many ECGs, probably because old ones were not labelled. It is published, but is **not** in the main score.

**Left out everywhere:** the 600 ECGs in the six folders opened for the heartbeat check, ECGs with a broken header, ECGs with a lead that is flat or has missing values.

## Scores
- A condition is rarer here than in PTB-XL, and average precision falls when a condition is rare, even for the same AI. So each row is weighted to make the condition as common as in fold 10. The unweighted number is published too.
- **Main score:** mean weighted average precision over normal, atrial fibrillation, left and right bundle branch block, with a 95% interval from resampling ECGs, for both models, next to the same four on fold 10.
- Also: AUC, how often a "yes" is right (weighted), how many cases get a "no", how often the answer is "not sure".

## After the test
- **12 December.** Run once: 42,960 ECGs kept, 1,590 left out for a flat or missing lead, 2 for a broken header. Results in `results_china.json`.
- The network is not better than the simple model here. Nothing was retrained or adjusted because of this result.
- `ai/look_china.py` was written after seeing the scores. It explains the mistakes and is not part of the test.
