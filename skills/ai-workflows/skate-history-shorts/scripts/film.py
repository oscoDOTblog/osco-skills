#!/usr/bin/env python3
"""Voice, pictures and sound for an episode. Run from the series folder.

  voice EP [--recordings DIR]    make or import the narration and measure its timing
  frames EP [--at MOMENT ...]    contact sheet; by default one frame from each shot. A moment is a time in seconds,
                                 or a shot and a word it says: 5:treacherous, 6:off+.3, 6:off-.1
  sheet                          reference sheets of the cast, for approving the look
  render EP [--shots N ...] [--scale .5] [--clean]
                                 the film. --shots redraws only those and reuses the rest.
                                 --scale .5 is a draft; full size needs the approvals that skate.py ready checks

The style is set once, when the series or episode is started. Each shot comes from its approved take, else scenes.js, else its template, else a card with its brief.
Needs ffmpeg, a Chrome or Chromium that Playwright can start, and: pip install playwright numpy pillow
The built-in narrator also needs kokoro-onnx. See references/animation-guide.md.
"""
import argparse
import base64
import io
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import skate  # noqa: E402

KIT = skate.SKILL / "film"
FPS = 30


def need(name, pip):
    try:
        return __import__(name)
    except ImportError:
        skate.die(f"{pip} is not installed. Run: pip install {pip}")


def ffmpeg(*args, **kw):
    if not shutil.which("ffmpeg"):
        skate.die("ffmpeg is not installed")
    return subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", kw.pop("log", "error"), *map(str, args)], check=True, **kw)


def read_audio(path, rate):
    """Any audio file as mono float samples."""
    np = need("numpy", "numpy")
    if not Path(path).is_file():
        skate.die(f"{path} not found")
    raw = ffmpeg("-i", path, "-ac", 1, "-ar", rate, "-f", "f32le", "-", capture_output=True).stdout
    return np.frombuffer(raw, "<f4").astype(float)


def episode(key):
    ser, d = skate.series(), skate.find_episode(key)
    ep = skate.load(d / "episode.json")
    if skate.report(ser, ep, d):
        sys.exit("fix the errors first")
    return ser, ep, d


# ---------------------------------------------------------------- voice

def trim(a, sr):
    """Cut the silence at both ends, keeping a little air."""
    np = need("numpy", "numpy")
    w = sr // 100
    loud = [i for i in range(0, len(a) - w, w) if np.sqrt((a[i:i + w] ** 2).mean()) > .008]
    return a[max(0, loud[0] - w):min(len(a), loud[-1] + w * 6)] if loud else a


def level(a, target=.13):
    np = need("numpy", "numpy")
    loud = a[np.abs(a) > .01]
    return a * target / np.sqrt((loud ** 2).mean()) if len(loud) else a


def kokoro(ser):
    folder = Path(os.environ.get("KOKORO_DIR", Path.home() / ".cache/kokoro"))
    models, voices = sorted(folder.glob("*.onnx")), sorted([*folder.glob("voices*.bin"), *folder.glob("voices*.npz")])
    if not models or not voices:
        skate.die(f"no narrator model in {folder}. Put kokoro-v1.0.onnx and voices-v1.0.bin there (links in "
                  "references/animation-guide.md), set KOKORO_DIR, or record it yourself and use --recordings")
    engine = need("kokoro_onnx", "kokoro-onnx").Kokoro(str(models[0]), str(voices[-1]))
    v = ser.get("voice_model", {})
    # New series name their voice. An old one that does not keeps am_michael, so its narrator never changes.
    return lambda text: engine.create(text, voice=v.get("name", "am_michael"), speed=v.get("speed", 1), lang="en-us")


def cmd_voice(a):
    np, sound = need("numpy", "numpy"), __import__("sound")
    ser, ep, d = episode(a.ep)
    sr, pick, began = sound.SR, skate.profile()["roles"]["narration"], time.time()
    if not a.recordings and (pick["mode"] == "manual" or pick["provider"] and "kokoro" not in pick["provider"].lower()):
        skate.die(f"providers.json gives narration to {pick['provider'] or 'a person'}. Pass that audio with --recordings, or change the choice there")
    say = None if a.recordings else kokoro(ser)
    gap, breath = (ser.get("voice_model", {}).get(k, d_) for k, d_ in (("pause", .16), ("shot_pause", .30)))
    out, t, shots = [np.zeros(int(.12 * sr))], .12, []

    def add(x):
        nonlocal t
        out.append(x)
        t += len(x) / sr

    for s in ep["shots"]:
        start, sents, parts = t, [], skate.sentences(s["narration"])
        if a.recordings:
            files = sorted(Path(a.recordings).expanduser().glob(f"{s['n']:02}.*"))
            if len(files) != 1:
                skate.die(f"expected one file named {s['n']:02}.wav (or .m4a, .mp3) in {a.recordings}")
            x = level(trim(read_audio(files[0], sr), sr))
            weights = [sum(w for _, w in skate.spoken_words(p, {})) for p in parts]
            u = t
            for p, w in zip(parts, weights):
                e = u + len(x) / sr * w / sum(weights)
                sents.append((p, u, e))
                u = e
            add(x)
        else:
            for i, p in enumerate(parts):
                x, rate = say(p)
                x = np.interp(np.arange(0, len(x), rate / sr), np.arange(len(x)), x)
                x = level(trim(x, sr))
                sents.append((p, t, t + len(x) / sr))
                add(x)
                if i < len(parts) - 1:
                    add(np.zeros(int(gap * (2 if p.endswith("?") else 1) * sr)))
        add(np.zeros(int(breath * sr)))
        shots.append({"start": start, "end": t, "sents": sents})
    add(np.zeros(int(1.1 * sr)))
    # Cut just before the next line starts.
    for x, y in zip(shots, shots[1:]):
        x["end"] = y["start"] = round(y["start"] - .12, 3)
    shots[0]["start"], shots[-1]["end"] = 0, round(t, 3)
    voice = np.concatenate(out)
    (d / "audio").mkdir(exist_ok=True)
    sound.write_wav(d / "audio/voice.wav", np.tanh(voice * 1.2) / 1.2)
    timing = {**skate.make_timing(ser, ep, shots), "measured": True}
    skate.save(d / "timing.json", timing)
    skate.build(ser, ep, d)
    skate.log_usage(ep["id"], "narration", (pick["provider"] or "recording") if a.recordings else "Kokoro, on this computer",
                    model=pick["model"] or "" if a.recordings else ser.get("voice_model", {}).get("name", "am_michael"),
                    source=a.recordings or "narration.txt", output=f"{d}/audio/voice.wav", seconds=round(time.time() - began, 1),
                    amount=round(t, 1), unit="seconds of audio")
    print(f"wrote {d}/audio/voice.wav, {t:.1f}s. Listen to it before going on")


# ---------------------------------------------------------------- pictures

def scripts():
    """Everything the page runs, in order. The series can add or replace styles."""
    own = {p.name: p for p in (KIT / "styles").glob("*.js")}
    own.update({p.name: p for p in Path("styles").glob("*.js")})
    cast = Path("cast.js") if Path("cast.js").exists() else skate.SKILL / "assets/cast.js"
    return [KIT / "engine.js", *(own[k] for k in sorted(own)), KIT / "bowl.js", KIT / "templates.js", cast]


def take_frames(path, seconds, into):
    """An approved clip as 30 pictures a second, filling the frame. Its own sound is left out."""
    into.mkdir()
    ffmpeg("-i", path, "-t", f"{seconds:.3f}", "-vf", f"fps={FPS},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920",
           "-q:v", 2, into / "%05d.jpg")
    out = sorted(into.glob("*.jpg"))
    if not out:
        skate.die(f"{path} has no pictures")
    if len(out) < seconds * FPS - 2:
        print(f"  warning  {path.name} is {len(out) / FPS:.1f}s but its shot runs {seconds:.1f}s. The last picture is held")
    return out


class Stage:
    """A browser page with the episode loaded. Files are handed to it directly; nothing touches the network."""

    def __init__(self, ser, ep=None, folder=None):
        self.style = skate.style_of(ser, ep or {})
        if self.style not in skate.styles():
            skate.die(f"no style '{self.style}'. Choose from: {', '.join(skate.styles())}")
        files = {f"/js/{i:02}-{p.name}": p for i, p in enumerate(scripts())}
        self.timing = skate.load_timing(ser, ep, folder) if ep else None
        data, takes = "", {}
        self.tmp, self.clips = tempfile.TemporaryDirectory(), set()
        for s, m in zip(ep["shots"], self.timing["shots"]) if ep else []:
            take = skate.approved_take(folder, s)
            if not take:
                continue
            still = take.suffix.lower() in skate.IMAGES
            pics = [take] if still else take_frames(take, m["end"] - m["start"], Path(self.tmp.name) / str(s["n"]))
            files.update({f"/take/{s['n']}/{i}": p for i, p in enumerate(pics)})
            takes[s["n"]] = {"count": len(pics), "still": still}
            if not still:
                self.clips.add(s["n"])
        media = sorted(p for p in (folder / "media").glob("*") if p.suffix.lower() in skate.IMAGES) \
            if folder and (folder / "media").is_dir() else []
        files.update({f"/media/{p.name}": p for p in media})
        if ep:
            clean = json.dumps({"ep": {"shots": ep["shots"]}, "tm": self.timing}).replace("</", "<\\/")
            data = f"<script>const D={clean};const EPISODE=D.ep;TM=D.tm;SH=TM.shots;useStyle({json.dumps(self.style)})</script>"
            files["/scenes.js"] = folder / "scenes.js"
        tags = "".join(f'<script src="{u}"></script>' for u in files if u.startswith("/js/"))
        load = "".join(f"MEDIA[{json.dumps(p.name)}]=await pic('/media/'+encodeURIComponent({json.dumps(p.name)}));" for p in media)
        page = f"""<!doctype html><meta charset=utf8><style>@font-face{{font-family:Shrikhand;src:url(/fonts/shrikhand.woff2)}}
@font-face{{font-family:"Archivo Black";src:url(/fonts/archivo-black.woff2)}}body{{margin:0}}</style><canvas id=c width=1080 height=1920></canvas>
{tags}{data}{'<script src="/scenes.js"></script>' if ep else ''}<script>const cv=document.getElementById('c');ctx=cv.getContext('2d');
const pic=u=>new Promise((y,n)=>{{const i=new Image;i.onload=()=>y(i);i.onerror=n;i.src=u}});
window.ready=(async()=>{{await document.fonts.load('40px Shrikhand');await document.fonts.load('40px "Archivo Black"');{load}}})();
const shot=(q,k)=>{{if(k===1)return cv.toDataURL('image/jpeg',q).slice(23);const o=new OffscreenCanvas(W*k,H*k),x=o.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cv,0,0,W*k,H*k);return o.convertToBlob({{type:'image/jpeg',quality:q}}).then(b=>new Promise(r=>{{const f=new FileReader;f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(b)}}))}};
const TAKES={json.dumps(takes)};
window.frame=async(T,k,both)=>{{ctx=cv.getContext('2d');const g=shotAt(T),c=TAKES[g.n];TAKE=c?{{still:c.still,img:await pic(`/take/${{g.n}}/${{cl(Math.floor((T-g.start)*{FPS}),0,c.count-1)}}`)}}:null;draw(T,!both);const a=await shot(.94,k);if(!both)return[a];caption(T);return[await shot(.94,k),a]}};
window.sheet=(name,style)=>{{useStyle(style);const o=new OffscreenCanvas(1536,1536);ctx=o.getContext('2d');BOIL=1;ctx.save();ctx.scale(1.43,1.43);sky('#F6ECD6');ctx.restore();SHEETS[name]();return o.convertToBlob({{type:'image/png'}}).then(b=>new Promise(r=>{{const f=new FileReader;f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(b)}}))}}</script>"""
        fonts = {f"/fonts/{p.name}": p for p in (KIT / "fonts").glob("*.woff2")}
        files.update(fonts)
        need("playwright", "playwright")
        from playwright.sync_api import Error, sync_playwright
        self.pw = sync_playwright().start()
        self.browser = None
        for opts in ({}, {"channel": "chrome"}, {"executable_path": shutil.which("google-chrome") or shutil.which("chromium") or ""}):
            if opts.get("executable_path") == "":
                continue
            try:
                self.browser = self.pw.chromium.launch(**opts)
                break
            except Error:
                continue
        if not self.browser:
            self.pw.stop()
            skate.die("no browser found. Install Chrome, or run: playwright install chromium")
        self.page = self.browser.new_page(viewport={"width": 1080, "height": 1920})
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))

        def serve(r):
            from urllib.parse import unquote, urlparse
            path = unquote(urlparse(r.request.url).path)
            if path == "/":
                r.fulfill(body=page, content_type="text/html")
            elif path in files and files[path].is_file():
                r.fulfill(body=files[path].read_bytes(), content_type=mimetypes.guess_type(files[path].name)[0] or "font/woff2")
            else:
                r.fulfill(status=404, body="")
        self.page.route("**/*", serve)
        self.page.goto("http://film.local/")
        self.page.evaluate("window.ready")
        self.stop_on_error()

    def stop_on_error(self):
        if self.errors:
            self.close()
            skate.die("in the drawing code: " + self.errors[0])

    def frame(self, t, scale=1, both=False):
        from playwright.sync_api import Error
        try:
            return [base64.b64decode(x) for x in self.page.evaluate("([t,k,b])=>frame(t,k,b)", [t, scale, both])]
        except Error as e:
            self.close()
            skate.die(f"drawing {t:.2f}s failed: {str(e).splitlines()[0]}")

    def close(self):
        self.browser.close()
        self.pw.stop()
        self.tmp.cleanup()


def middles(timing, only=None):
    """A moment late in each shot, when most of it is on screen."""
    return [s["start"] + (s["end"] - s["start"]) * .72 for s in timing["shots"] if not only or s["n"] in only]


def moment(timing, key):
    """Seconds into the film, from "12.5", "5:word", "5:word+.3" or "5:word-.1"."""
    m = re.fullmatch(r"(\d+):([^+]+?)([+-]\d*\.?\d+)?", key)
    if not m:
        try:
            return float(key)
        except ValueError:
            skate.die(f"--at {key}: use seconds, or a shot and a word, such as 5:off+.3")
    plain = lambda s: re.sub(r"[\W_]", "", s.lower())
    for s in timing["shots"]:
        if s["n"] == int(m[1]):
            for w in s["words"]:
                if plain(w["s"]).startswith(plain(m[2])):
                    return min(max(w["t0"] + float(m[3] or 0), 0), timing["total"] - .01)
    skate.die(f"--at {key}: shot {m[1]} does not say '{m[2]}'")


def cmd_frames(a):
    Image = need("PIL.Image", "pillow").Image
    ser, ep, d = episode(a.ep)
    st = Stage(ser, ep, d)
    ims = [Image.open(io.BytesIO(st.frame(t)[0])) for t in ([moment(st.timing, k) for k in a.at] if a.at else middles(st.timing))]
    st.close()
    cols, w = min(4, len(ims)), 400 if len(ims) > 2 else 720
    h = w * 16 // 9
    out = Image.new("RGB", (cols * w, -(-len(ims) // cols) * h))
    for i, m in enumerate(ims):
        out.paste(m.convert("RGB").resize((w, h)), (i % cols * w, i // cols * h))
    (d / "renders").mkdir(exist_ok=True)
    path = d / "renders/frames.jpg"
    out.save(path, quality=88)
    print(f"wrote {path}")


def cmd_sheet(a):
    st = Stage(skate.series())
    Path("reference").mkdir(exist_ok=True)
    for name in st.page.evaluate("Object.keys(SHEETS)"):
        Path(f"reference/{name}.png").write_bytes(base64.b64decode(
            st.page.evaluate("([n,s])=>sheet(n,s)", [name, st.style])))
        print(f"wrote reference/{name}.png")
    st.close()


# ---------------------------------------------------------------- film

def encoder(path, poses, scale):
    vf = "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p"
    return subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(poses), "-c:v", "mjpeg", "-i", "-",
         "-vf", vf, "-r", str(FPS), "-c:v", "libx264", "-preset", "medium", "-crf", "18" if scale == 1 else "20",
         "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-video_track_timescale", "30000", str(path)],
        stdin=subprocess.PIPE)


def loudness(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    m = json.loads(re.findall(r"\{[^{}]*\}", r, re.S)[-1])
    return ("loudnorm=I=-14:TP=-1.5:LRA=9:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:"
            "measured_thresh={input_thresh}:offset={target_offset},aresample=48000").format(**m)


def cmd_render(a):
    np, sound = need("numpy", "numpy"), __import__("sound")
    ser, ep, d = episode(a.ep)
    if not shutil.which("ffmpeg"):
        skate.die("ffmpeg is not installed")
    todo = skate.blockers(ser, ep, d)
    if todo and a.scale == 1:
        skate.die("not approved yet: " + "; ".join(todo) + ". Use --scale .5 for a draft")
    st = Stage(ser, ep, d)
    tm, out = st.timing, d / "renders" / ("" if a.scale == 1 else "draft")
    (out / "shots").mkdir(parents=True, exist_ok=True)
    poses = st.page.evaluate("STYLE.poses||15")
    if FPS % poses:
        st.close()
        skate.die(f"style {st.style}: poses is {poses}, which does not divide {FPS}. The cuts would drift from the sound")
    cuts = [round(s["start"] * poses) for s in tm["shots"]] + [round(tm["total"] * poses)]
    # A new style, or anything that moves the cuts, makes the old shots unusable.
    key = {"style": st.style, "cuts": cuts, "poses": poses, "scale": a.scale}
    stamp = out / "cuts.json"
    if a.shots and not (stamp.exists() and skate.load(stamp) == key):
        print("  the timing or style changed, so every shot is redrawn")
        a.shots = None
    began, done = time.time(), []
    for i, s in enumerate(tm["shots"]):
        path, clean = out / f"shots/captioned{s['n']:02}.mp4", out / f"shots/shot{s['n']:02}.mp4"
        if a.shots and s["n"] not in a.shots and path.exists():
            continue
        paths = [path] + ([clean] if a.clean else [])
        tmp = [p.with_suffix(".tmp.mp4") for p in paths]
        # Clips keep their full frame rate. Drawn shots change as often as the style wants.
        rate = FPS if s["n"] in st.clips else poses
        enc = [encoder(p, rate, a.scale) for p in tmp]
        for n in range(cuts[i] * rate // poses, cuts[i + 1] * rate // poses):
            t = min(max((n + .5) / rate, s["start"] + .001), s["end"] - .001)
            for e, jpg in zip(enc, st.frame(t, a.scale, a.clean)):
                e.stdin.write(jpg)
        for e, p, q in zip(enc, tmp, paths):
            e.stdin.close()
            if e.wait():
                skate.die(f"ffmpeg could not write {q}")
            p.replace(q)
        done.append(s["n"])
        print(f"  shot {s['n']} of {len(tm['shots'])}, {time.time() - began:.0f}s", flush=True)
    skate.save(stamp, key)
    cues, bed = st.page.evaluate("[CUES,MUSIC]")
    st.close()
    voice = d / "audio/voice.wav"
    if not (tm.get("measured") and voice.exists()):
        print("  warning  no voice for this script yet, so the film has effects only. Run film.py voice")
    v = read_audio(voice, sound.SR) if tm.get("measured") and voice.exists() else None
    length = cuts[-1] / poses
    mixed, stems = sound.mix(v, cues, bed, length)
    (d / "audio").mkdir(exist_ok=True)
    for name, x in stems.items():
        sound.write_wav(d / f"audio/stem-{name}.wav", x)
    with tempfile.TemporaryDirectory() as w:
        sound.write_wav(f"{w}/mix.wav", mixed * min(1, .98 / (np.abs(mixed).max() + 1e-9)))
        parts = [(out / "shots" / "captioned{:02}.mp4".format(s["n"])).resolve() for s in tm["shots"]]
        Path(f"{w}/list.txt").write_text("".join("file '" + str(x).replace("'", "'\\''") + "'\n" for x in parts))
        final = out / "final.tmp.mp4"
        ffmpeg("-f", "concat", "-safe", 0, "-i", f"{w}/list.txt", "-i", f"{w}/mix.wav", "-map", "0:v", "-map", "1:a",
               "-c:v", "copy", "-af", loudness(f"{w}/mix.wav"), "-c:a", "aac", "-b:a", "192k", "-shortest",
               "-movflags", "+faststart", final)
        final.replace(out / "final.mp4")
    skate.log_render(d, "film", st.style, done, a.scale, time.time() - began)
    skate.build(ser, ep, d)
    print(f"wrote {out}/final.mp4, {length:.1f}s")
    if todo:
        print("  draft only. Not approved yet: " + "; ".join(todo))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True, metavar="COMMAND")

    def add(name, fn, *args):
        q = sub.add_parser(name)
        for flags, kw in args:
            q.add_argument(*flags, **kw)
        q.set_defaults(fn=fn)

    ep = (["ep"], {})
    shots = (["--shots"], {"type": int, "nargs": "+"})
    add("voice", cmd_voice, ep, (["--recordings"], {}))
    add("frames", cmd_frames, ep, (["--at"], {"nargs": "+"}))
    add("sheet", cmd_sheet)
    add("render", cmd_render, ep, shots, (["--scale"], {"type": float, "default": 1, "choices": [1, .5]}),
        (["--clean"], {"action": "store_true"}))
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
