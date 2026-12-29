"""Takes the timeline pictures from the site's own viewer, so every car has the same light, angle and size.

    pip install playwright pillow numpy
    python website/cards.py evo-x                    every model of a showcase
    python website/cards.py evo-x heron-v6-near      one model, in each of its finishes

Run it from the repository root. Set CHROME to a browser if Playwright has none of its own."""
import io, json, os, signal, subprocess, sys, time, urllib.request
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
W, H, PORT, WIDE = 1280, 800, 4188, .86                      # WIDE is the share of the picture that the car fills
CSS = """html,body,#app,main{background:transparent!important}body *{visibility:hidden}.stage,.stage canvas{visibility:visible!important}
.stage{position:fixed!important;inset:0 auto auto 0;width:1200px!important;height:750px!important;border:0!important;background:none!important;z-index:9999}
.stage:before,.stage:after{display:none!important}"""

def wanted(study, only):
    d = json.load(open(f"showcases/{study}/showcase.json"))
    for m in d["models"]:
        if only and m["id"] not in only: continue
        looks = next((b.get("finishes") for b in d.get("branches", []) if b["id"] == m.get("branch")), None)
        yield from [m["id"] + ("" if f["kind"] == "livery" else "-" + f["id"]) for f in looks] if looks else [m["id"]]
def crop(shot):
    """Cuts to the car, leaving its soft shadow around it, and fades the shadow out before the edge."""
    a = np.asarray(shot.getchannel("A")) > 250; x = np.where(a.sum(0) > 6)[0]; y = np.where(a.sum(1) > 6)[0]
    w = (x[-1] - x[0]) / WIDE; h = w * H / W; cx, cy = (x[0] + x[-1]) / 2, (y[0] + y[-1]) / 2 + h * .02
    box = [round(v) for v in (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)]; im = shot.crop(box).resize((W, H), Image.LANCZOS)
    edge = lambda n, m: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / m, 0, 1); fade = np.minimum.outer(edge(H, 90), edge(W, 70)); fade = fade * fade * (3 - 2 * fade)
    p = np.asarray(im).copy(); solid = p[..., 3] > 250; p[..., 3] = np.where(solid, p[..., 3], p[..., 3] * fade); return Image.fromarray(p), w

study, only = sys.argv[1], sys.argv[2:]; ids = list(wanted(study, only)); folder = f"website/public/studies/{study}/"
if not ids: sys.exit("No such model")
for i in ids:                                                 # the catalog needs a picture before the site can start
    f = f"{folder}{i}-card.webp"
    if not os.path.exists(f) or Image.open(f).size != (W, H): Image.new("RGBA", (W, H), (0, 0, 0, 0)).save(f)
if not os.path.exists("website/src/catalog.json"): subprocess.run(["node", "website/catalog.mjs"], check=True)
server = subprocess.Popen(["npx", "vite", "--config", "website/vite.config.ts", "--port", str(PORT), "--strictPort"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
try:
    for _ in range(60):
        try: urllib.request.urlopen(f"http://localhost:{PORT}/"); break
        except OSError: time.sleep(.5)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME"), args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        g = b.new_context(viewport=dict(width=1240, height=800), device_scale_factor=2).new_page()
        for i in ids:
            g.goto(f"http://localhost:{PORT}/showcases/{study}/{i}"); g.wait_for_function("document.querySelector('.stage canvas')&&!document.querySelector('.loading')", timeout=90000); g.add_style_tag(content=CSS); g.wait_for_timeout(1500)
            shot = Image.open(io.BytesIO(g.screenshot(omit_background=True, clip=dict(x=0, y=0, width=1200, height=750)))).convert("RGBA"); im, w = crop(shot)
            im.save(f"{folder}{i}-card.webp", quality=84, method=6); print(i, "from", round(w), "pixels", os.path.getsize(f"{folder}{i}-card.webp"), flush=True)
        b.close()
finally:
    os.killpg(server.pid, signal.SIGTERM)
