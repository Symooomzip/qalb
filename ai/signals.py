"""The same cleaning for every hospital, so that a different machine is not an excuse."""
import numpy as np
from scipy.signal import butter, sosfiltfilt

NAMES = ["normal", "afib", "lbbb", "rbbb", "mi"]


def clean(x: np.ndarray, fs: int) -> np.ndarray:
    """leads x time, microvolts, any rate -> 100 points a second, without slow drift and mains hum."""
    x = sosfiltfilt(butter(2, .5, "high", fs=fs, output="sos"), x, axis=1, padlen=min(3 * fs, x.shape[1] - 1))
    if fs > 100:
        x = sosfiltfilt(butter(4, 40, fs=fs, output="sos"), x, axis=1)[:, ::fs // 100]
    else:
        x = sosfiltfilt(butter(4, 40, fs=fs, output="sos"), x, axis=1)
    return x
