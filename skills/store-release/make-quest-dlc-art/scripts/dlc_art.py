#!/usr/bin/env python3
"""Build and check the Meta Quest store image set for an add-on (DLC).

  dlc_art.py lockup --logo app-logo.png --name "Pack Name" --font Font.ttf --out lockup.png
  dlc_art.py build dlc.json --out store/        one recipe -> all eight PNGs and a review sheet
  dlc_art.py check store/                       check finished PNGs from any tool

Needs Python 3.9+ and Pillow 10.4+.
"""
import argparse
import json
import sys
from pathlib import Path

try:
    from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont, ImageOps
except ImportError:
    sys.exit("Pillow is missing. Install it with: python3 -m pip install Pillow")

# Boxes are [left, top, right, bottom] as fractions of the canvas. The logo is fitted
# and centered in its box. The focal art is fitted and stands on the bottom of its box,
# which may run past the edge. None leaves that layer out.
ASSETS = {
    "cover-landscape": dict(size=(2560, 1440), focal=[.22, .06, .78, 1.0], logo=[.20, .46, .80, .79]),
    "cover-square": dict(size=(1440, 1440), focal=[.10, .06, .90, 1.0], logo=[.11, .50, .89, .79]),
    "cover-portrait": dict(size=(1008, 1440), focal=[-.10, .06, 1.10, 1.0], logo=[.11, .54, .89, .79]),
    "cover-mini-landscape": dict(size=(1080, 360), focal=[.08, .04, .38, 1.0], logo=[.40, .21, .89, .79]),
    "hero": dict(size=(3000, 900), focal=[.06, .04, .30, 1.0], logo=[.30, .21, .70, .79]),
    "trailer-cover": dict(size=(2560, 1440), focal=[.22, .06, .78, 1.0], logo=[.20, .46, .80, .79]),
    "icon": dict(size=(512, 512), focal=[.07, .07, .93, 1.0], logo=None),
}
LOGO_MIN, LOGO_MAX = (360, 360), (9000, 1440)
NAMES = ["logo", "icon", *[n for n in ASSETS if n != "icon"]]
# Working guide, not Meta's template. See references/store-specs.md.
SAFE_X, SAFE_Y = .10, .20
LAYER_KEYS = {"background", "focus", "focal", "focalBox", "logo", "logoBox", "shade", "shadeColor"}


class ArtError(Exception):
    pass


def load(path):
    try:
        with Image.open(path) as im:
            return ImageOps.exif_transpose(im).convert("RGBA")
    except FileNotFoundError:
        raise ArtError(f"File not found: {path}") from None
    except OSError as err:
        raise ArtError(f"Can't read {path}: {err}") from None


def trimmed(path):
    """Load a cutout and crop away its empty margin."""
    im = load(path)
    alpha = im.getchannel("A")
    if alpha.getextrema()[0] == 255:
        raise ArtError(f"{path} has no transparency. Use a cutout with a transparent background.")
    box = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
    if not box:
        raise ArtError(f"{path} is empty")
    return im.crop(box)


def cover(im, size, focus):
    """Fill size with im, cropping around focus."""
    (w, h), (tw, th) = im.size, size
    scale = max(tw / w, th / h)
    cw, ch = tw / scale, th / scale
    left = min(max(focus[0] * w - cw / 2, 0), w - cw)
    top = min(max(focus[1] * h - ch / 2, 0), h - ch)
    out = im.resize(size, Image.Resampling.LANCZOS, box=(left, top, left + cw, top + ch))
    return out, scale


def contain(im, box, size, bottom=False):
    """Fit im in a fractional box. Returns the resized image, its position and the scale."""
    x0, y0, x1, y1 = box[0] * size[0], box[1] * size[1], box[2] * size[0], box[3] * size[1]
    scale = min((x1 - x0) / im.width, (y1 - y0) / im.height)
    fitted = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.Resampling.LANCZOS)
    x = round(x0 + (x1 - x0 - fitted.width) / 2)
    y = round(y1 - fitted.height) if bottom else round(y0 + (y1 - y0 - fitted.height) / 2)
    return fitted, (x, y), scale


def paste(canvas, layer, pos):
    full = Image.new("RGBA", canvas.size)
    full.paste(layer, pos)
    return Image.alpha_composite(canvas, full)


def shade_behind(canvas, logo, pos, strength, color):
    """Soft shadow in the shape of the logo, so it separates from busy art."""
    small = (max(1, canvas.width // 4), max(1, canvas.height // 4))
    mask = Image.new("L", canvas.size)
    mask.paste(logo.getchannel("A"), pos)
    mask = mask.resize(small, Image.Resampling.BOX)
    spread = max(1, min(small) // 40)
    mask = mask.filter(ImageFilter.MaxFilter(spread * 2 + 1)).filter(ImageFilter.GaussianBlur(spread * 2))
    mask = mask.resize(canvas.size, Image.Resampling.BICUBIC).point(lambda a: int(a * strength))
    tint = Image.new("RGBA", canvas.size, color)
    tint.putalpha(mask)
    return Image.alpha_composite(canvas, tint)


def is_box(v):
    return (isinstance(v, list) and len(v) == 4 and all(type(n) in (int, float) for n in v)
            and v[0] < v[2] and v[1] < v[3])


def read_recipe(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise ArtError(f"File not found: {path}") from None
    except json.JSONDecodeError as err:
        raise ArtError(f"{path} isn't valid JSON: {err}") from None
    if not isinstance(data, dict):
        raise ArtError("The recipe must be a JSON object")
    overrides = data.pop("assets", {})
    if not isinstance(overrides, dict) or set(overrides) - set(ASSETS):
        raise ArtError(f"assets may only contain: {', '.join(ASSETS)}")
    if not data.get("background") or not data.get("logo"):
        raise ArtError("The recipe needs a background and a logo")
    for where, layer in [("recipe", data), *overrides.items()]:
        if not isinstance(layer, dict):
            raise ArtError(f"{where} must be an object")
        # Boxes belong to one image, because each shape needs its own layout.
        unknown = set(layer) - (LAYER_KEYS - {"focalBox", "logoBox"} if where == "recipe" else LAYER_KEYS)
        if unknown:
            raise ArtError(f"{where}: these keys don't work here: {', '.join(sorted(unknown))}")
        for key in ("focalBox", "logoBox"):
            if layer.get(key) is not None and not is_box(layer[key]):
                raise ArtError(f"{where}: {key} must be [left, top, right, bottom] as fractions")
        focus = layer.get("focus", [.5, .5])
        if not (isinstance(focus, list) and len(focus) == 2 and all(type(n) in (int, float) and 0 <= n <= 1 for n in focus)):
            raise ArtError(f"{where}: focus must be [x, y] from 0 to 1")
        shade = layer.get("shade", 0)
        if type(shade) not in (int, float) or not 0 <= shade <= 1:
            raise ArtError(f"{where}: shade must be from 0 to 1")
        try:
            ImageColor.getrgb(layer.get("shadeColor", "#000000"))
        except (ValueError, AttributeError):
            raise ArtError(f"{where}: shadeColor must be a color such as #000000") from None
    return data, overrides


def compose(name, recipe, override, root, cache, notes):
    spec, cfg = ASSETS[name], {**recipe, **override}
    size = spec["size"]

    def get(path, loader):
        key = (path, loader.__name__)
        if key not in cache:
            cache[key] = loader(root / path)
        return cache[key]

    canvas, scale = cover(get(cfg["background"], load), size, cfg.get("focus", [.5, .5]))
    canvas = Image.alpha_composite(Image.new("RGBA", size, "black"), canvas)
    if scale > 1.01:
        notes.append(f"{name}: background enlarged {scale:.2f}x, so it may look soft")

    focal_box = override.get("focalBox", spec["focal"])
    if cfg.get("focal") and focal_box:
        art, pos, scale = contain(get(cfg["focal"], trimmed), focal_box, size, bottom=True)
        canvas = paste(canvas, art, pos)
        if scale > 1.01:
            notes.append(f"{name}: focal art enlarged {scale:.2f}x, so it may look soft")

    logo_box = override.get("logoBox", spec["logo"])
    if cfg.get("logo") and logo_box:
        logo, pos, scale = contain(get(cfg["logo"], trimmed), logo_box, size)
        if cfg.get("shade"):
            canvas = shade_behind(canvas, logo, pos, cfg["shade"], cfg.get("shadeColor", "#000000"))
        canvas = paste(canvas, logo, pos)
        if scale > 1.01:
            notes.append(f"{name}: logo enlarged {scale:.2f}x, so it may look soft")
        w, h = size
        if (pos[0] < SAFE_X * w - 1 or pos[0] + logo.width > (1 - SAFE_X) * w + 1
                or pos[1] < SAFE_Y * h - 1 or pos[1] + logo.height > (1 - SAFE_Y) * h + 1):
            notes.append(f"{name}: logo reaches past the safe guide")
        if name == "hero" and (abs(pos[0] + logo.width / 2 - w / 2) > w * .01
                               or abs(pos[1] + logo.height / 2 - h / 2) > h * .01):
            notes.append("hero: Meta recommends centering the title both ways")
    return canvas.convert("RGB")


def export_logo(path, notes):
    logo = trimmed(path)
    if logo.width > LOGO_MAX[0] or logo.height > LOGO_MAX[1]:
        logo.thumbnail(LOGO_MAX, Image.Resampling.LANCZOS)
    size = tuple(max(a, b) for a, b in zip(logo.size, LOGO_MIN))
    if size != logo.size:
        notes.append(f"logo: {logo.width}x{logo.height} artwork padded to {size[0]}x{size[1]} to reach the minimum")
        out = Image.new("RGBA", size)
        out.paste(logo, ((size[0] - logo.width) // 2, (size[1] - logo.height) // 2))
        logo = out
    return logo


def sheet(folder, out):
    """Every image with the safe guide, then small sizes, then the logo on three backgrounds."""
    W, gap, label = 1800, 24, 26
    font = ImageFont.load_default(18)
    page = Image.new("RGB", (W, 4000), "#202226")
    draw = ImageDraw.Draw(page)

    def cell(im, x, y, text):
        draw.text((x, y), text, fill="#d8dade", font=font)
        page.paste(im, (x, y + label))

    def row(items, y):
        x, tall = gap, 0
        for im, text in items:
            if x + im.width > W - gap:
                x, y, tall = gap, y + tall + label + gap, 0
            cell(im, x, y, text)
            x += max(im.width, int(draw.textlength(text, font=font))) + gap
            tall = max(tall, im.height)
        return y + tall + label + gap

    found = {}
    for name in ASSETS:
        path = folder / f"{name}.png"
        if path.is_file():
            found[name] = load(path).convert("RGB")
    big = []
    for name, im in found.items():
        height = {"hero": 300, "cover-mini-landscape": 240, "icon": 240}.get(name, 360)
        view = im.resize((round(im.width * height / im.height), height), Image.Resampling.LANCZOS)
        if name != "icon":
            w, h = view.size
            ImageDraw.Draw(view).rectangle((SAFE_X * w, SAFE_Y * h, (1 - SAFE_X) * w, (1 - SAFE_Y) * h), outline="#ff3df2", width=2)
        big.append((view, f"{name}  {im.width}x{im.height}"))
    y = row(big, gap)
    small = []
    for name, im in found.items():
        height = {"hero": 72, "cover-mini-landscape": 56, "icon": 64}.get(name, 100)
        small.append((im.resize((round(im.width * height / im.height), height), Image.Resampling.LANCZOS), f"{height}px"))
    y = row(small, y)
    logo_path = folder / "logo.png"
    if logo_path.is_file():
        logo, tiles = load(logo_path), []
        for color, text in (("#ffffff", "logo on white"), ("#808080", "on gray"), ("#101114", "on black")):
            tile = Image.new("RGBA", (560, 200), color)
            fitted, pos, _ = contain(logo, [.06, .1, .94, .9], tile.size)
            tiles.append((paste(tile, fitted, pos).convert("RGB"), text))
        y = row(tiles, y)
    page.crop((0, 0, W, y)).save(out, quality=88)


def check(folder, names):
    failures = 0

    def report(ok, name, text):
        nonlocal failures
        failures += not ok
        print(f"{'ok  ' if ok else 'FAIL'}  {name}: {text}")

    for name in names:
        path = folder / f"{name}.png"
        if not path.is_file():
            report(False, name, "missing")
            continue
        try:
            with Image.open(path) as im:
                im.load()
        except (OSError, SyntaxError) as err:
            report(False, name, f"can't be read ({err})")
            continue
        (w, h), problems = im.size, []
        if im.format != "PNG":
            problems.append(f"is {im.format}, not PNG")
        if name == "logo":
            if w < LOGO_MIN[0] or h < LOGO_MIN[1] or w > LOGO_MAX[0] or h > LOGO_MAX[1]:
                problems.append(f"is {w}x{h}, outside {LOGO_MIN[0]}x{LOGO_MIN[1]} to {LOGO_MAX[0]}x{LOGO_MAX[1]}")
            if im.mode != "RGBA":
                problems.append(f"is {im.mode}, but needs an alpha channel (32-bit PNG)")
            else:
                alpha = im.getchannel("A")
                if alpha.getextrema()[0] > 0 or not alpha.getbbox():
                    problems.append("needs a transparent background and visible artwork")
        else:
            if (w, h) != ASSETS[name]["size"]:
                problems.append(f"is {w}x{h}, not {ASSETS[name]['size'][0]}x{ASSETS[name]['size'][1]}")
            if im.mode != "RGB" or "transparency" in im.info:
                problems.append(f"is {im.mode}, but must be 24-bit RGB with no transparency")
        report(not problems, name, "; ".join(problems) or f"{w}x{h} {'32' if name == 'logo' else '24'}-bit PNG")
    return failures


def lockup(args):
    logo = trimmed(args.logo)
    if not args.name.strip():
        raise ArtError("--name is empty")
    # The pack name stays clearly smaller than the app title above it.
    max_w, max_h = logo.width * args.width, logo.height * .4
    size = max(8, int(max_h))
    try:
        font = ImageFont.truetype(str(args.font), size)
        l, t, r, b = font.getbbox(args.name)
        size = max(8, int(size * min(max_w / (r - l), max_h / (b - t))))
        font = ImageFont.truetype(str(args.font), size)
    except OSError:
        raise ArtError(f"Can't load the font {args.font}") from None
    stroke = round(size * .06) if args.outline else 0
    l, t, r, b = font.getbbox(args.name, stroke_width=stroke)
    gap = round(logo.height * args.gap)
    out = Image.new("RGBA", (max(logo.width, r - l), logo.height + gap + b - t))
    out.paste(logo, ((out.width - logo.width) // 2, 0))
    ImageDraw.Draw(out).text(((out.width - (r - l)) // 2 - l, logo.height + gap - t), args.name, font=font,
                             fill=args.color, stroke_width=stroke, stroke_fill=args.outline)
    save_new([args.out], args.force)
    out.save(args.out)
    print(f"Wrote {args.out} ({out.width}x{out.height}). Check the spelling and every accented letter by eye.")


def save_new(paths, force):
    taken = [str(p) for p in paths if p.exists()]
    if taken and not force:
        raise ArtError("Already there: " + ", ".join(taken) + "\nPass --force to replace, or choose another --out.")
    for p in paths:
        p.parent.mkdir(parents=True, exist_ok=True)


def pick(only):
    names = [n.strip() for n in only.split(",") if n.strip()] if only else NAMES
    bad = [n for n in names if n not in NAMES]
    if bad or not names:
        raise ArtError(f"Unknown name: {', '.join(bad) or '(none)'}. Choose from: {', '.join(NAMES)}")
    return names


def build(args):
    recipe, overrides = read_recipe(args.recipe)
    root, names, notes, cache = args.recipe.resolve().parent, pick(args.only), [], {}
    # Compose everything first, so a bad recipe never leaves a half-written set.
    images = {n: export_logo(root / recipe["logo"], notes) if n == "logo"
              else compose(n, recipe, overrides.get(n, {}), root, cache, notes) for n in names}
    save_new([args.out / f"{n}.png" for n in names], args.force)
    for name, im in images.items():
        im.save(args.out / f"{name}.png")
    review = args.out / "review-sheet.jpg"
    sheet(args.out, review)
    failures = check(args.out, names)
    for note in notes:
        print(f"note  {note}")
    print(f"Look at {review} before uploading. Don't upload it.")
    return failures


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("lockup", help="put the pack name under the app logo")
    p.add_argument("--logo", type=Path, required=True)
    p.add_argument("--name", required=True)
    p.add_argument("--font", type=Path, required=True)
    p.add_argument("--color", default="#ffffff")
    p.add_argument("--outline", help="outline color for the pack name")
    p.add_argument("--width", type=float, default=.8, help="widest the name may be, as a share of the logo (default .8)")
    p.add_argument("--gap", type=float, default=.08, help="space above the name, as a share of logo height (default .08)")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--force", action="store_true")
    p = sub.add_parser("build", help="make the image set from a recipe")
    p.add_argument("recipe", type=Path)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--only", help="comma-separated names")
    p.add_argument("--force", action="store_true")
    p = sub.add_parser("check", help="check finished PNGs")
    p.add_argument("folder", type=Path)
    p.add_argument("--only", help="comma-separated names")
    p.add_argument("--sheet", type=Path, help="also write a review sheet here (.jpg)")
    args = parser.parse_args()
    try:
        if args.command == "lockup":
            if not 0 < args.width <= 1 or args.gap < 0:
                raise ArtError("--width must be over 0 and at most 1, and --gap can't be negative")
            for color in filter(None, (args.color, args.outline)):
                try:
                    ImageColor.getrgb(color)
                except ValueError:
                    raise ArtError(f"Unknown color: {color}") from None
            lockup(args)
            failures = 0
        elif args.command == "build":
            failures = build(args)
        else:
            failures = check(args.folder, pick(args.only))
            if args.sheet:
                sheet(args.folder, args.sheet)
    except (ArtError, OSError) as err:
        print(err, file=sys.stderr)
        return 2
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
