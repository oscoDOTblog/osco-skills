"""Shrinks the painted pictures for the website: python pictures.py OUT_FOLDER v5-near=heron-v5-near ..."""
import os, sys
from PIL import Image
O = os.path.dirname(os.path.abspath(__file__)) + "/out"; out = sys.argv[1]
for job in sys.argv[2:]:
    tag, name = job.split("="); lean = tag[:2] in ("v5", "v6"); put = lambda src, dst, k, q: (lambda i: i.resize((i.width // k, i.height // k), Image.LANCZOS) if k > 1 else i)(Image.open(f"{O}/{tag}-{src}.png").convert("RGB")).save(f"{out}/{name}{dst}.webp", quality=q, method=6)
    for f in ("heron", "silver"): put(f + "_base", "-" + f, 1, 82); put(f + "_orm", f"-{f}-gloss", 2, 80)                                          # gloss always needs less detail than color
    put("heron_normal", "-relief", 2 if lean else 1, 80)
