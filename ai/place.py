"""Where the heavy files live: the folder in QALB_DATA, or data/ in the project."""
import os
from pathlib import Path

DATA = Path(os.environ.get("QALB_DATA") or Path(__file__).resolve().parent.parent / "data")
