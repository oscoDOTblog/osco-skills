"""Deterministic SVG scene library for skate shorts; optional FFmpeg video export."""
import html
import math
import pathlib
import re
import shutil
import subprocess
import tempfile
import textwrap

TEMPLATES = ("title", "timeline", "comparison", "board-profile", "pool-profile")
PALETTE = {"paper": "#F2E7D1", "ink": "#22282A", "accent": "#B83D2E", "secondary": "#276E70"}


def validate_scene(scene):
    if not isinstance(scene, dict) or scene.get("template") not in TEMPLATES:
        raise ValueError("scene.template must be one of: " + ", ".join(TEMPLATES))
    if not isinstance(scene.get("title"), str) or not scene["title"].strip() or len(scene["title"]) > 72:
        raise ValueError("scene.title must contain 1–72 characters")
    for key in ("subtitle", "left", "right"):
        if key in scene and (not isinstance(scene[key], str) or len(scene[key]) > 64):
            raise ValueError(f"scene.{key} must be text of at most 64 characters")
    if scene["template"] == "comparison" and not all(scene.get(k) and len(scene[k]) <= 32 for k in ("left", "right")):
        raise ValueError("comparison needs left and right labels of at most 32 characters")
    if scene["template"] == "timeline":
        items = scene.get("items")
        if not isinstance(items, list) or not 2 <= len(items) <= 4:
            raise ValueError("timeline needs 2–4 items")
        for item in items:
            if not isinstance(item, dict) or any(not isinstance(item.get(k), str) or not item[k].strip() or len(item[k]) > (24 if k == "label" else 48) for k in ("label", "detail")):
                raise ValueError("timeline items need short label and detail strings")
    return scene


def colors(ser):
    palette = {**PALETTE, **ser.get("native_palette", {})}
    for k in PALETTE:
        if not isinstance(palette[k], str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", palette[k]):
            raise ValueError(f"native_palette.{k} must be a six-digit hex color")
    return palette


def esc(x):
    return html.escape(str(x), quote=True)


def lines(text, width):
    return textwrap.wrap(text, width=width, break_long_words=True, break_on_hyphens=False) or [""]


def txt(text, x, y, size, fill, width=24, bold=False):
    result = []
    for i, line in enumerate(lines(text, width)):
        result.append(f'<text x="{x}" y="{y + i * size * 1.18:.1f}" font-family="DejaVu Sans, sans-serif" font-size="{size}" fill="{fill}" font-weight="{700 if bold else 400}">{esc(line)}</text>')
    return "".join(result)


def easing(t):
    t = max(0, min(1, t))
    return t*t*(3-2*t)


def board(x, y, scale, ink, accent):
    # Schematic deck/trucks/wheels, not a simulation of a specific board or trick.
    return f'<g transform="translate({x} {y}) scale({scale})"><path d="M0 -16 Q15 0 45 0 H315 Q345 0 360 -16" fill="none" stroke="{ink}" stroke-width="12" stroke-linecap="round"/><path d="M62 5 L80 29 H110 L128 5 M232 5 L250 29 H280 L298 5" fill="none" stroke="{ink}" stroke-width="7"/><circle cx="95" cy="35" r="24" fill="{accent}" stroke="{ink}" stroke-width="5"/><circle cx="265" cy="35" r="24" fill="{accent}" stroke="{ink}" stroke-width="5"/></g>'


def frame_svg(scene, ser, progress, width=1080):
    """Same inputs produce identical frames. Fixed 540x960 composition at any output size."""
    validate_scene(scene)
    if width < 2 or width % 2 or width % 9:
        raise ValueError("width must be an even multiple of 9 (e.g. 270, 540, 1080)")
    p = colors(ser)
    ink, paper, red, teal = (p[k] for k in ("ink", "paper", "accent", "secondary"))
    q = easing(progress * 2.5)
    yoff = 30 * (1 - q)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{width*16//9}" viewBox="0 0 540 960">',
           f'<rect width="540" height="960" fill="{paper}"/>',
           f'<rect x="30" y="45" width="480" height="870" rx="4" fill="none" stroke="{ink}" stroke-width="2"/>',
           f'<rect x="54" y="75" width="{420*q:.1f}" height="7" fill="{red}"/>',
           f'<g transform="translate(0 {yoff:.1f})" opacity="{q:.3f}">',
           txt(scene["title"], 54, 142, 33, ink, width=18, bold=True), '</g>']
    kind = scene["template"]
    if kind == "title":
        out += [f'<g transform="rotate({-8+8*q:.2f} 270 490)">', board(91, 505, 1, ink, red), '</g>',
                f'<path d="M54 635 H486" stroke="{teal}" stroke-width="5" stroke-dasharray="14 10"/>']
    elif kind == "comparison":
        for n, (key, color) in enumerate((("left", red), ("right", teal))):
            x = 168 + n*204
            out += [f'<circle cx="{x}" cy="445" r="{72*q:.1f}" fill="{color}" stroke="{ink}" stroke-width="4"/>',
                    f'<circle cx="{x}" cy="445" r="{17*q:.1f}" fill="{paper}" stroke="{ink}" stroke-width="3"/>',
                    txt(scene[key], x-82, 566, 19, ink, width=12, bold=True)]
        out.append(f'<path d="M270 340 V640" stroke="{ink}" stroke-width="2" stroke-dasharray="6 8"/>')
    elif kind == "timeline":
        out.append(f'<path d="M83 345 V{345+320*q:.1f}" stroke="{teal}" stroke-width="6"/>')
        for n,item in enumerate(scene["items"]):
            y=350+n*102
            opacity=easing(progress*3-n*.4)
            out += [f'<g opacity="{opacity:.3f}"><circle cx="83" cy="{y-8}" r="12" fill="{red}" stroke="{paper}" stroke-width="3"/>',
                    txt(item["label"], 114, y, 24, ink, width=24, bold=True),
                    txt(item["detail"], 114, y+34, 18, ink, width=29), '</g>']
    elif kind == "board-profile":
        x=72+20*q
        out += [board(x, 470, 1, ink, teal),
                f'<path d="M54 555 H486" stroke="{ink}" stroke-width="2"/>',
                f'<path d="M168 530 V610 H75 M360 530 V610 H456" fill="none" stroke="{red}" stroke-width="2"/>',
                txt("Wheels / trucks", 68, 646, 25, ink, width=25, bold=True)]
    else:
        # A schematic cross section; no assertion about dimensions or actual historical pool geometry.
        out += [f'<path d="M65 346 H110 C135 346 120 610 270 615 C420 610 405 346 430 346 H475 L475 660 H65 Z" fill="{teal}" opacity=".28"/>',
                f'<path d="M65 346 H110 C135 346 120 610 270 615 C420 610 405 346 430 346 H475" fill="none" stroke="{ink}" stroke-width="7"/>',
                f'<path d="M154 478 Q184 610 270 615" fill="none" stroke="{red}" stroke-width="5" stroke-dasharray="8 7" opacity="{q:.3f}"/>']
    if scene.get("subtitle"):
        out.append(txt(scene["subtitle"], 54, 772, 23, ink, width=27))
    out += [f'<rect x="54" y="878" width="{432*max(0,min(1,progress)):.1f}" height="5" rx="2" fill="{teal}"/>','</svg>']
    return "".join(out)


def render_video(scene, ser, seconds, fps, width, output):
    """Stream an explicit frame sequence through FFmpeg's SVG decoder, no network calls."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("Install FFmpeg with librsvg support to export video; SVG preview needs no dependency.")
    codecs = subprocess.run(["ffmpeg","-hide_banner","-decoders"], capture_output=True, text=True, check=True)
    if "librsvg" not in codecs.stdout:
        raise RuntimeError("FFmpeg needs the librsvg decoder (check ffmpeg -decoders); SVG preview remains available.")
    if not math.isfinite(seconds) or seconds <= 0 or not 1 <= fps <= 60:
        raise ValueError("positive finite duration and 1–60 fps required")
    frames = max(1, round(seconds * fps))
    output = pathlib.Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="skate-svg-") as temp:
        root = pathlib.Path(temp)
        for n in range(frames):
            progress = n/max(1, frames-1)
            (root/f"frame{n:06d}.svg").write_text(frame_svg(scene,ser,progress,width),encoding="utf-8")
        staged = root/"render.mp4"
        subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-framerate",str(fps),
                        "-i",str(root/"frame%06d.svg"),"-an","-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart",str(staged)],check=True)
        shutil.copy2(staged, output)
    return frames
