#!/usr/bin/env python3
"""Cut a Meta Quest store trailer from emulator clips, headset recordings and stills.

  trailer.py plan trailer.json                      what's ready and what's still to record
  trailer.py build trailer.json --out draft.mp4 --draft    missing shots become labelled cards
  trailer.py build trailer.json --out trailer.mp4   the finished cut, needs every shot
  trailer.py check trailer.mp4                      check any finished trailer

Needs Python 3.9+, ffmpeg with ffprobe, and Pillow 10.4+ for draft cards.
"""
import argparse
import json
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path

STILLS = {".png", ".jpg", ".jpeg", ".webp"}
MIN_SECONDS, MAX_SECONDS = 30, 120
CLIP_KEYS = {"name", "file", "start", "seconds", "focus", "volume", "record"}


class TrailerError(Exception):
    pass


def run(cmd):
    try:
        done = subprocess.run(cmd, capture_output=True, text=True)
    except FileNotFoundError:
        raise TrailerError(f"{cmd[0]} is missing. Install ffmpeg first.") from None
    if done.returncode:
        raise TrailerError(f"{cmd[0]} failed:\n{done.stderr.strip()[-1500:]}")
    return done.stdout


def probe(path):
    data = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)]))
    streams = data.get("streams", [])
    video = next((s for s in streams if s["codec_type"] == "video"), None)
    audio = next((s for s in streams if s["codec_type"] == "audio"), None)
    if not video:
        raise TrailerError(f"{path} has no video")
    w, h = video["width"], video["height"]
    turn = next((d["rotation"] for d in video.get("side_data_list", []) if "rotation" in d), 0)
    if round(turn) % 180:
        w, h = h, w
    return dict(video=video, audio=audio, w=w, h=h, format=data["format"]["format_name"],
                brand=data["format"].get("tags", {}).get("major_brand", "").strip(),
                seconds=float(data["format"].get("duration") or 0))


def number(value, low, high):
    return type(value) in (int, float) and low <= value <= high


def read_plan(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise TrailerError(f"File not found: {path}") from None
    except json.JSONDecodeError as err:
        raise TrailerError(f"{path} isn't valid JSON: {err}") from None
    if not isinstance(data, dict) or not isinstance(data.get("clips"), list) or not data["clips"]:
        raise TrailerError("The plan needs a list of clips")
    extra = set(data) - {"size", "fps", "fadeIn", "fadeOut", "music", "clips"}
    if extra:
        raise TrailerError(f"Unknown key: {', '.join(sorted(extra))}")
    plan = {"size": [2560, 1440], "fps": 30, "fadeIn": .3, "fadeOut": 1, "music": None, **data}
    if plan["size"] not in ([1920, 1080], [2560, 1440]):
        raise TrailerError("size must be [1920, 1080] or [2560, 1440]")
    if plan["fps"] not in (24, 25, 30, 50, 60):
        raise TrailerError("fps must be 24, 25, 30, 50 or 60")
    for key in ("fadeIn", "fadeOut"):
        if not number(plan[key], 0, 5):
            raise TrailerError(f"{key} must be from 0 to 5 seconds")
    root, names = path.resolve().parent, set()
    for i, clip in enumerate(plan["clips"], 1):
        if not isinstance(clip, dict):
            raise TrailerError(f"clip {i} must be an object")
        where = f"clip {i} ({clip.get('name', 'no name')})"
        extra = set(clip) - CLIP_KEYS
        if extra:
            raise TrailerError(f"{where}: unknown key {', '.join(sorted(extra))}")
        if not clip.get("name") or not clip.get("file"):
            raise TrailerError(f"{where}: needs a name and a file")
        if clip["name"] in names:
            raise TrailerError(f"{where}: name is used twice")
        names.add(clip["name"])
        if not number(clip.get("seconds"), .2, MAX_SECONDS):
            raise TrailerError(f"{where}: seconds must be from 0.2 to {MAX_SECONDS}")
        if not number(clip.setdefault("start", 0), 0, 36000):
            raise TrailerError(f"{where}: start must be 0 or more")
        if not number(clip.setdefault("volume", 1), 0, 4):
            raise TrailerError(f"{where}: volume must be from 0 to 4")
        focus = clip.setdefault("focus", [.5, .5])
        if not (isinstance(focus, list) and len(focus) == 2 and all(number(n, 0, 1) for n in focus)):
            raise TrailerError(f"{where}: focus must be [x, y] from 0 to 1")
        clip["path"] = root / clip["file"]
        clip["still"] = clip["path"].suffix.lower() in STILLS
        clip["missing"] = not clip["path"].is_file()
    if plan["music"]:
        music = plan["music"]
        if not isinstance(music, dict) or set(music) - {"file", "start", "volume"} or not music.get("file"):
            raise TrailerError("music needs a file, and may have start and volume")
        if not number(music.setdefault("start", 0), 0, 36000) or not number(music.setdefault("volume", .6), 0, 4):
            raise TrailerError("music start must be 0 or more, and volume from 0 to 4")
        music["path"] = root / music["file"]
        if not music["path"].is_file():
            raise TrailerError(f"File not found: {music['path']}")
    plan["seconds"] = sum(c["seconds"] for c in plan["clips"])
    return plan


def show_plan(plan):
    at = 0
    for clip in plan["clips"]:
        state = "ready" if not clip["missing"] else "RECORD" if clip.get("record") else "MISSING"
        print(f"{at:6.1f}s  {clip['seconds']:>5.1f}s  {state:<8} {clip['name']}  ({clip['file']})")
        if clip["missing"] and clip.get("record"):
            print(textwrap.indent(textwrap.fill(clip["record"], 88), " " * 26))
        at += clip["seconds"]
    missing = sum(c["missing"] for c in plan["clips"])
    print(f"Total {at:.1f}s, {missing} of {len(plan['clips'])} clips still to come")
    if not MIN_SECONDS <= at <= MAX_SECONDS:
        print(f"note  The store asks for {MIN_SECONDS} seconds to 2 minutes")
    if not plan["music"]:
        print("note  No music is set")
    return 0


def card(clip, size, path):
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        raise TrailerError("Draft cards need Pillow: python3 -m pip install Pillow") from None
    im = Image.new("RGB", size, "#16181d")
    draw, unit = ImageDraw.Draw(im), size[1] / 1080
    x, y = 140 * unit, 330 * unit
    draw.rectangle((0, 0, size[0], 18 * unit), fill="#ff5a3c")
    note = textwrap.fill(clip.get("record") or f"Waiting for {clip['file']}", 56)
    for text, height, color in ((f"STILL TO RECORD  ·  {clip['seconds']:g}s", 42, "#ff5a3c"), (clip["name"], 92, "#ffffff"), (note, 48, "#c9ced8")):
        font = ImageFont.load_default(height * unit)
        draw.multiline_text((x, y), text, font=font, fill=color, spacing=14 * unit)
        y = draw.multiline_textbbox((x, y), text, font=font, spacing=14 * unit)[3] + 34 * unit
    im.save(path)


def build(plan, out, draft, force):
    if out.suffix.lower() != ".mp4":
        raise TrailerError("--out must end in .mp4")
    if out.exists() and not force:
        raise TrailerError(f"Already there: {out}\nPass --force to replace, or choose another name.")
    missing = [c["name"] for c in plan["clips"] if c["missing"]]
    if missing and not draft:
        raise TrailerError(f"Still to come: {', '.join(missing)}\nUse --draft for a rough cut with cards in their place.")
    (full_w, full_h), fps, notes = plan["size"], plan["fps"], []
    # Drafts are for timing, so a smaller picture saves most of the wait.
    w, h = (1280, 720) if draft else (full_w, full_h)
    with tempfile.TemporaryDirectory() as tmp:
        inputs, graph, joins = [], [], ""
        for i, clip in enumerate(plan["clips"]):
            path, still, sec = clip["path"], clip["still"], clip["seconds"]
            if clip["missing"]:
                path, still = Path(tmp) / f"{i}.png", True
                card(clip, (w, h), path)
            info = probe(path)
            if still:
                inputs += ["-loop", "1", "-framerate", str(fps), "-t", str(sec), "-i", str(path)]
            else:
                if clip["start"] + sec > info["seconds"] + .05:
                    raise TrailerError(f"{clip['name']}: needs {clip['start'] + sec:.1f}s of footage, but {path.name} is {info['seconds']:.1f}s long")
                inputs += ["-ss", str(clip["start"]), "-t", str(sec), "-i", str(path)]
            scale = max(full_w / info["w"], full_h / info["h"])
            if scale > 1.01 and not clip["missing"]:
                notes.append(f"{clip['name']}: enlarged {scale:.2f}x, so it may look soft")
            if info["w"] / info["h"] > 1.95 and not still:
                notes.append(f"{clip['name']}: very wide footage. If it shows both eyes side by side, record a single eye instead")
            fx, fy = clip["focus"]
            # Every source ends up the same size, rate, color and exact length.
            graph.append(
                f"[{i}:v:0]fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos:out_color_matrix=bt709:out_range=tv,"
                f"crop={w}:{h}:'min(max({fx}*iw-ow/2,0),iw-ow)':'min(max({fy}*ih-oh/2,0),ih-oh)',setsar=1,format=yuv420p,"
                f"tpad=stop_mode=clone:stop_duration=1,trim=duration={sec},setpts=PTS-STARTPTS[v{i}]")
            if info["audio"] and not still:
                graph.append(
                    f"[{i}:a:0]aformat=sample_rates=48000:channel_layouts=stereo:sample_fmts=fltp,volume={clip['volume']},apad,atrim=duration={sec},"
                    f"asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={max(0, sec - .02):.3f}:d=0.02[a{i}]")
            else:
                graph.append(f"anullsrc=r=48000:cl=stereo,aformat=sample_fmts=fltp,atrim=duration={sec}[a{i}]")
            joins += f"[v{i}][a{i}]"
        total, n = plan["seconds"], len(plan["clips"])
        graph.append(f"{joins}concat=n={n}:v=1:a=1[cv][ca]")
        fades = []
        if plan["fadeIn"]:
            fades.append(f"fade=t=in:d={plan['fadeIn']}")
        if plan["fadeOut"]:
            fades.append(f"fade=t=out:st={max(0, total - plan['fadeOut']):.3f}:d={plan['fadeOut']}")
        graph.append(f"[cv]{','.join(fades) or 'null'}[outv]")
        mix, music = "[ca]", plan["music"]
        if music:
            length = probe_audio(music["path"])
            if music["start"] + total > length + .05:
                raise TrailerError(f"music: the trailer needs {music['start'] + total:.1f}s, but {music['path'].name} is {length:.1f}s long")
            inputs += ["-ss", str(music["start"]), "-t", str(total), "-i", str(music["path"])]
            graph.append(f"[{n}:a:0]aformat=sample_rates=48000:channel_layouts=stereo:sample_fmts=fltp,volume={music['volume']}[music]")
            graph.append("[ca][music]amix=inputs=2:duration=first:normalize=0[mixed]")
            mix = "[mixed]"
        sound = music or any(not c["missing"] and not c["still"] and probe(c["path"])["audio"] for c in plan["clips"])
        if not sound:
            notes.append("The trailer is silent. Add music or footage with sound")
        level = "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000," if sound else ""
        fade = f",afade=t=out:st={max(0, total - plan['fadeOut']):.3f}:d={plan['fadeOut']}" if plan["fadeOut"] else ""
        graph.append(f"{mix}{level}atrim=duration={total}{fade}[outa]")
        out.parent.mkdir(parents=True, exist_ok=True)
        partial = Path(tmp) / "trailer.mp4"
        run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(graph), "-map", "[outv]", "-map", "[outa]",
             "-c:v", "libx264", "-preset", "veryfast" if draft else "slow", "-crf", "24" if draft else "16", "-pix_fmt", "yuv420p", "-r", str(fps),
             "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
             "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(partial)])
        out.write_bytes(partial.read_bytes())
        sheet = out.with_name(out.stem + "-review.jpg")
        rows = (n + 3) // 4
        starts = [sum(c["seconds"] for c in plan["clips"][:i]) + plan["clips"][i]["seconds"] / 2 for i in range(n)]
        picks = "+".join(f"eq(n,{min(int(s * fps), int(total * fps) - 1)})" for s in starts)
        run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-vf", f"select='{picks}',scale=480:-2,tile=4x{rows}", "-frames:v", "1", "-update", "1", str(sheet)])
    for note in notes:
        print(f"note  {note}")
    print(f"Wrote {out} and {sheet.name}, one frame per clip")
    if draft:
        print("This is a draft. Don't upload it.")
        return 0
    return check(out)


def probe_audio(path):
    data = json.loads(run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type:format=duration", "-of", "json", str(path)]))
    if not data.get("streams"):
        raise TrailerError(f"{path} has no audio")
    return float(data["format"]["duration"])


def check(path):
    if not path.is_file():
        raise TrailerError(f"File not found: {path}")
    info, bad = probe(path), 0
    video, audio = info["video"], info["audio"]
    w, h = info["w"], info["h"]
    for ok, text in (
        ("mp4" in info["format"] and info["brand"] != "qt", f"container {'MOV' if info['brand'] == 'qt' else 'MP4' if 'mp4' in info['format'] else info['format']}, needs MP4"),
        (video["codec_name"] == "h264" and video.get("pix_fmt") in ("yuv420p", "yuvj420p"), f"video {video['codec_name']} {video.get('pix_fmt')}, needs H.264 yuv420p"),
        (bool(audio) and audio["codec_name"] == "aac", f"audio {audio['codec_name'] if audio else 'none'}, needs AAC"),
        (abs(w * 9 - h * 16) <= 16 and 1080 <= h <= 1440, f"size {w}x{h}, needs 16:9 from 1920x1080 to 2560x1440"),
        (MIN_SECONDS - .05 <= info["seconds"] <= MAX_SECONDS + .05, f"length {info['seconds']:.1f}s, needs {MIN_SECONDS}s to {MAX_SECONDS}s"),
    ):
        bad += not ok
        print(f"ok    {text.split(', needs')[0]}" if ok else f"FAIL  {text}")
    return 1 if bad else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("plan", help="list what's ready and what's still to record")
    p.add_argument("plan", type=Path)
    p = sub.add_parser("build", help="cut the trailer")
    p.add_argument("plan", type=Path)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--draft", action="store_true", help="fill missing clips with labelled cards")
    p.add_argument("--force", action="store_true", help="replace an existing file")
    p = sub.add_parser("check", help="check a finished trailer")
    p.add_argument("video", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "check":
            return check(args.video)
        plan = read_plan(args.plan)
        return show_plan(plan) if args.command == "plan" else build(plan, args.out, args.draft, args.force)
    except (TrailerError, OSError) as err:
        print(err, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
