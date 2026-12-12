"""Download a big file in pieces, several at once, and continue where it stopped.   python tools/fetch.py <url> <file>"""
import os, sys, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
url, path = sys.argv[1:]; size = int(urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=30).headers["Content-Length"])
have = os.path.getsize(path) if os.path.exists(path) else 0; STEP = 4 << 20; part = path + ".parts"; os.makedirs(part, exist_ok=True)


def piece(a):
    b, f = min(a + STEP, size) - 1, f"{part}/{a}"
    while not (os.path.exists(f) and os.path.getsize(f) == b - a + 1):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"}), timeout=30).read()
            if len(data) == b - a + 1: open(f, "wb").write(data)
        except Exception: time.sleep(2)
    return f


t0 = time.time(); todo = list(range(have, size, STEP))
with ThreadPoolExecutor(12) as ex, open(path, "ab") as out:
    for i, f in enumerate(ex.map(piece, todo)):
        out.write(open(f, "rb").read()); out.flush(); os.remove(f)
        if i % 50 == 0: print(f"{out.tell() / size:.0%} {(out.tell() - have) / 1e6 / (time.time() - t0):.1f} MB/s", flush=True)
os.rmdir(part); z = zipfile.ZipFile(path); print(path, len(z.namelist()), "files", os.path.getsize(path) == size, flush=True)
