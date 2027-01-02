#!/usr/bin/env python3
"""Plan, make and log Google images and clips for a vertical short. Python 3.9+, nothing to install.

  start DIR [--like OTHER]       write DIR/flow.json, from its episode.json if there is one. --like takes the look,
                                 settings and approved references from another short, such as part 1
  plan DIR [DIR ...]             what each item costs in Flow and by API, and what is left of the limits
  prompts DIR                    write DIR/flow-prompts.md, to paste into Flow by hand
  add DIR ITEM FILE --credits N  save something downloaded from Flow and log its credits
  miss DIR ITEM --credits N      log a Flow attempt that was not worth saving
  make DIR ITEM                  show the API request and its price. Sends nothing
  make DIR ITEM --spend          send it, save the result and log the price
  fetch DIR                      download API clips that were paid for but not saved
  approve DIR REFERENCE VERSION  choose the version of a reference image that shots may use

ITEM is a reference's id, or a shot number. The API key is read from GEMINI_API_KEY and never saved.
"""
import argparse
import base64
import json
import math
import mimetypes
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime
from pathlib import Path

API = "https://generativelanguage.googleapis.com/v1beta"
IMAGES, VIDEOS = (".png", ".jpg", ".jpeg", ".webp"), (".mp4", ".mov", ".webm")
MAKE = ("video", "image", "skip")
ROUTE_MAKES = {"motion-2d": "video", "animation": "video", "still": "image"}  # every other route stays as it is
ONE_INK = ("zine", "zine-ditto", "zine-cutpaste", "zine-riso")  # these styles print in their own inks, not the series palette
SKATE = Path(__file__).resolve().parents[2] / "skate-history-shorts"  # installed next to this skill, if at all
KEEP_OUT = "No text, captions, logos or watermarks. No speech and no music."
OLD_PRICES = 30  # days


def die(msg):
    sys.exit(f"error: {msg}")


def load(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        die(f"{path} not found")
    except json.JSONDecodeError as e:
        die(f"{path} is not valid JSON (line {e.lineno}): {e.msg}")


def save(path, data):
    """Replace the file in one step, so that a crash cannot leave half a spending log."""
    tmp = Path(f"{path}.tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def inside(d, name):
    path = Path(str(name or ""))
    if not name or path.is_absolute() or not (d / path).resolve().is_relative_to(d.resolve()):
        die(f"'{name}' must be a file inside {d}")
    return d / path


def sentence(text):
    text = str(text or "").strip()
    return "" if not text else text[0].upper() + text[1:] + ("" if text[-1] in ".!?" else ".")


# ---------------------------------------------------------------- the plan

def read(d):
    """flow.json, checked."""
    p = load(d / "flow.json")
    ids = [r.get("id") for r in p["references"]]
    if len(set(ids)) != len(ids) or not all(re.fullmatch(r"(?!shot\d+$)[a-z][a-z0-9-]*", str(i)) for i in ids):
        die("each reference needs its own id, in lowercase letters, digits and hyphens, and not like shot3")
    numbers = [s.get("n") for s in p["shots"]]
    if len(set(numbers)) != len(numbers) or not all(type(n) is int and n > 0 for n in numbers):
        die("each shot needs its own whole number, n")
    for s in p["shots"]:
        if s.get("make") not in MAKE:
            die(f"shot {s['n']}: make must be one of {', '.join(MAKE)}")
        for r in [*s.get("references", []), *([s["first_frame"]] if s.get("first_frame") else [])]:
            if r not in ids:
                die(f"shot {s['n']}: reference '{r}' is not defined")
        if s.get("first_frame") and s.get("references"):
            die(f"shot {s['n']}: use first_frame or references, not both")
    for name in ("credits", "usd", "attempts"):
        v = p["limits"].get(name)
        if v is not None and (type(v) not in (int, float) or not math.isfinite(v) or v < 0):
            die(f"limits.{name} must be a number, or null")
    return p


def item(p, key):
    """A reference or a shot, with the name that its files start with."""
    for r in p["references"]:
        if r["id"] == key:
            return r, key
    for s in p["shots"]:
        if str(s["n"]) == str(key).lstrip("0"):
            if s["make"] == "skip":
                die(f"shot {s['n']} is set to skip. Change make in flow.json to image or video first")
            return s, f"shot{s['n']:02}"
    die(f"no reference or shot '{key}' in flow.json")


def is_video(it):
    return it.get("make") == "video"


def shot_length(d, it):
    """Seconds the shot is on screen. Follows the recorded voice unless flow.json sets it."""
    if it.get("seconds"):
        return float(it["seconds"])
    if (d / "timing.json").exists():
        for s in load(d / "timing.json")["shots"]:
            if s["n"] == it["n"]:
                return s["end"] - s["start"]
    die(f"shot {it['n']} has no length. Build the episode first, or set seconds in flow.json")


def clip_seconds(p, d, it):
    """Whole seconds to ask for. A shot that follows the voice gets a little extra to trim."""
    need = shot_length(d, it) + (0 if it.get("seconds") else .25)
    lo, hi = p["video"]["seconds"]
    if need > hi:
        die(f"shot {it['n']} runs {need:.1f}s, and the model stops at {hi}s. Split the shot")
    return min(hi, max(lo, math.ceil(need)))


def prompt(p, d, it, api=False):
    video, refs = is_video(it), it.get("references", [])
    parts = [p.get("look"), it.get("prompt")]
    if "n" not in it:
        return " ".join(sentence(x) for x in [*parts, "No text, logos or watermarks"] if x)
    if api and video and it.get("first_frame"):
        parts.insert(0, "Start from <FIRST_FRAME> and keep its drawing style")
    for i, r in enumerate(refs):
        name = next(x for x in p["references"] if x["id"] == r).get("name") or r
        tag = (f"<IMAGE_REF_{i}>" if video else f"reference image {i + 1}") if api else f"the attached {r} image"
        parts.append(f"{name} must match {tag}")
    parts += ["One continuous shot, no cuts" if video else "", KEEP_OUT if video else "No text, captions, logos or watermarks"]
    return " ".join(sentence(x) for x in parts if x)


def flow_credits(p, d, it):
    """Flow's price for one attempt, or None when flow.json has no price for it."""
    if not is_video(it):
        return p["flow_credits"]["image"]
    n, rate = clip_seconds(p, d, it), p["flow_credits"]["per_second"].get(p["video"]["resolution"])
    return None if rate is None else rate * min(n, 10) + 2 * rate * max(0, n - 10)


def api_price(p, d, it):
    if is_video(it):
        rate = p["usd"]["video_per_second"].get(p["video"]["resolution"])
        return None if rate is None else round(rate * clip_seconds(p, d, it), 4)
    return p["usd"]["image"].get(p["image"]["size"])


# ---------------------------------------------------------------- the log

def ledger(d):
    return load(d / "flow-spend.json") if (d / "flow-spend.json").exists() else []


def spent(rows, unit):
    return sum(r["amount"] for r in rows if r["unit"] == unit)


def attempts(rows, name):
    return sum(r["item"] == name for r in rows)


def row(name, unit, amount, model, text, **more):
    return {"when": datetime.now().isoformat(timespec="seconds"), "item": name, "unit": unit, "amount": amount,
            "model": model, "file": None, "result": "", "prompt": text, **more}


def room(p, rows, name, unit, price):
    """Why one more attempt is not allowed, or nothing."""
    cap, tries = p["limits"].get(unit), p["limits"].get("attempts")
    if cap is None:
        return f"set limits.{unit} in flow.json first"
    if price is None:
        return "flow.json has no price for this model setting"
    if spent(rows, unit) + price > cap + 1e-9:
        return f"this needs {price:g} {unit}, and {max(0, cap - spent(rows, unit)):g} of {cap:g} is left"
    if tries is not None and attempts(rows, name) >= tries:
        return f"{name} has had {tries:g} attempts. Draw it, change the shot, or raise limits.attempts"


def next_path(d, name, suffix):
    (d / "flow").mkdir(exist_ok=True)
    used = [int(m[1]) for f in (d / "flow").iterdir() if (m := re.fullmatch(rf"{re.escape(name)}_v(\d+)\..+", f.name))]
    return d / "flow" / f"{name}_v{max(used, default=0) + 1}{suffix}"


def keep(d, name, suffix, text, source):
    """Save a new version with the prompt that made it. Never overwrites one."""
    path = next_path(d, name, suffix)
    if isinstance(source, bytes):
        path.write_bytes(source)
    else:
        shutil.copy2(source, path)
    path.with_suffix(".txt").write_text(text + "\n", encoding="utf-8")
    return path


def what_next(d, it, path):
    print(f"saved {path}. Look at it with the user")
    if "n" not in it:
        print(f"to use it: clips.py approve {d} {it['id']} {path.stem.rpartition('_v')[2]}")
    elif (d / "episode.json").exists():
        # Episode folders start with their number (003-the-900); dated ones end with it (2027-01-01-the-900-003).
        m = re.fullmatch(r"\d{4}-\d{2}-\d{2}-.+-(\d{3,})", d.name) or re.match(r"(\d{3,})-", d.name)
        print(f"to use it: skate.py file {m[1] if m else d.name} {it['n']} {path} --prompt-file {path.with_suffix('.txt')}, then skate.py approve")


# ---------------------------------------------------------------- the API

class Lost(ValueError):
    """Google says the clip will never be ready."""


class SameHost(urllib.request.HTTPRedirectHandler):
    """Downloads may redirect. The key must not follow them to another server."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new and urllib.parse.urlsplit(newurl).netloc != urllib.parse.urlsplit(req.full_url).netloc:
            new.remove_header("X-goog-api-key")
        return new


def call(path, body=None, raw=False, timeout=600):
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        die("GEMINI_API_KEY is not set. Create a key at https://aistudio.google.com/apikey and set it in your own terminal")
    req = urllib.request.Request(API + path, None if body is None else json.dumps(body).encode(),
                                 {"x-goog-api-key": key, "Content-Type": "application/json"})
    with urllib.request.build_opener(SameHost).open(req, timeout=timeout) as r:
        data = r.read()
    return data if raw else json.loads(data)


def reason(e):
    if isinstance(e, urllib.error.HTTPError):
        text = e.read().decode("utf-8", "replace")
        try:
            text = json.loads(text)["error"]["message"]
        except (ValueError, KeyError, TypeError):
            pass
        return f"HTTP {e.code}: {text[:400]}"
    return str(e) or type(e).__name__


def approved_reference(p, d, rid):
    r = next(x for x in p["references"] if x["id"] == rid)
    if not r.get("approved"):
        die(f"reference '{rid}' is not approved yet")
    path = inside(d, r["approved"])
    if not path.is_file() or path.suffix.lower() not in IMAGES:
        die(f"reference '{rid}': {path} is missing or is not an image")
    return path


def request(p, d, it):
    video = is_video(it)
    pictures = [approved_reference(p, d, r) for r in ([it["first_frame"]] if it.get("first_frame") else it.get("references", []))]
    limit = p["video" if video else "image"]["max_references"]
    if len(pictures) > limit:
        die(f"{len(pictures)} references, and the model takes {limit}")
    parts = [{"type": "image", "mime_type": mimetypes.guess_type(x.name)[0] or "image/png",
              "data": base64.b64encode(x.read_bytes()).decode()} for x in pictures]
    parts.append({"type": "text", "text": prompt(p, d, it, api=True)})
    if not video:
        return {"model": p["image"]["model"], "input": parts, "response_format": {
            "type": "image", "aspect_ratio": it.get("aspect_ratio", "9:16"), "image_size": p["image"]["size"]}}
    task = "image_to_video" if it.get("first_frame") else "reference_to_video" if pictures else "text_to_video"
    return {"model": p["video"]["model"], "input": parts, "generation_config": {"video_config": {"task": task}},
            "response_format": {"type": "video", "aspect_ratio": "9:16", "resolution": p["video"]["resolution"],
                                "duration": f"{clip_seconds(p, d, it)}s", "delivery": "uri"}}


def output(reply, kind):
    """The last image or video in a reply, or None when Google returned only words."""
    found = [c for s in reply.get("steps", []) if s.get("type") == "model_output"
             for c in s.get("content", []) if c.get("type") == kind and (c.get("data") or kind == "video" and c.get("uri"))]
    return found[-1] if found else None


def download(uri, wait=600):
    m = re.search(r"/files/([A-Za-z0-9_-]+)", uri)
    if not m:
        raise ValueError(f"unexpected file address {uri}")
    until = time.monotonic() + wait
    while (state := call(f"/files/{m[1]}", timeout=60).get("state")) != "ACTIVE":
        if state == "FAILED":
            raise Lost("Google could not finish the clip")
        if time.monotonic() > until:
            raise ValueError("the clip is not ready yet")
        time.sleep(5)
    return call(f"/files/{m[1]}:download?alt=media", raw=True)


# ---------------------------------------------------------------- commands

def style_look(root, ser, ep):
    """The film's style in words, so that generated shots resemble the drawn ones."""
    look, palette = ser.get("look"), f"Palette: {ser['palette']}" if ser.get("palette") else ""
    style = ep.get("style") or ser.get("style") or "paper-cutout"
    if style != "paper-cutout" and " " not in style:
        first = next((f.read_text(encoding="utf-8").splitlines()[0] for f in (root / f"styles/{style}.js", SKATE / f"film/styles/{style}.js")
                      if f.is_file()), "")
        template = SKATE / "assets/series.template.json"
        # A new series starts with a look that describes paper cutout, whatever its style.
        if template.is_file() and look == load(template)["look"]:
            look = ""
        if first.startswith("//"):
            look = " ".join(sentence(x) for x in (first.lstrip("/ "), look) if x)
        else:
            print(f"  warning  no description of the style '{style}' was found. Write it in look in flow.json")
        if style in ONE_INK:
            palette = ""
    return " ".join(sentence(x) for x in (look, palette) if x)


def borrow(d, p, other):
    """Use another short's look, settings and approved references, so that parts match and art is paid for once."""
    q = read(other)
    for k in ("look", "limits", "video", "image", "prices_checked", "flow_credits", "usd"):
        p[k] = q[k]
    p["references"] = q["references"]
    for r in p["references"]:
        if r.get("approved"):
            src = inside(other, r["approved"])
            if not src.is_file():
                die(f"{src} is missing")
            text = src.with_suffix(".txt")
            r["approved"] = str(keep(d, r["id"], src.suffix, text.read_text(encoding="utf-8").strip() if text.is_file() else "", src).relative_to(d))


def cmd_start(a):
    d = a.dir
    if (d / "flow.json").exists():
        die(f"{d}/flow.json exists already. Edit it, or move it away")
    p = load(Path(__file__).resolve().parents[1] / "assets/flow.template.json")
    if (d / "episode.json").exists():
        ep, ser = load(d / "episode.json"), load(d.resolve().parents[1] / "series.json")
        root = d.resolve().parents[1]
        host = ser.get("host", {})
        who = re.compile("|".join([r"\bhost\b", *([rf"\b{re.escape(host['name'])}\b"] if host.get("name") else [])]), re.I)
        p["title"] = ep["title"]
        if not a.like:
            p["look"] = style_look(root, ser, ep)
        if ep.get("skaters"):
            p["references"] = []
        else:
            p["references"][0].update(name=f"The host ({host['name']})" if host.get("name") else "The host", prompt="Character sheet of one figure, front, side and back, full body, "
                                      f"plain background, even light: {host.get('description', '')}")
        real = [x for person in ep.get("real_people", []) if person.split() for x in (person, person.split()[-1])]
        has_real = lambda text: any(re.search(rf"\b{re.escape(x)}\b", text) for x in real)
        p["shots"] = [{"n": s["n"],
                       "make": "skip" if ep.get("skaters") and has_real(f"{s.get('camera')} {s.get('action')} {s.get('setting')}") else ROUTE_MAKES.get(s.get("route", "motion-2d"), "skip"),
                       "seconds": None,
                       "prompt": " ".join(sentence(x) for x in (s.get("camera"), s.get("action"),
                                                                f"Setting: {s['setting']}" if s.get("setting") else "") if x),
                       "references": ["host"] if not ep.get("skaters") and who.search(f"{s.get('camera')} {s.get('action')}") else [],
                       "first_frame": None} for s in ep["shots"]]
    d.mkdir(parents=True, exist_ok=True)
    if a.like:
        borrow(d, p, a.like)
        ids = {r["id"] for r in p["references"]}
        for s in p["shots"]:
            s["references"] = [r for r in s["references"] if r in ids]
    save(d / "flow.json", p)
    print(f"look: {p['look'] or 'empty. Describe it in flow.json'}")
    print(f"wrote {d}/flow.json. Set the limits, and set make to skip for every shot that should be drawn instead")


def cmd_plan(a):
    total = {"credits": 0, "usd": 0}
    for d in a.dirs:
        if len(a.dirs) > 1:
            print(f"== {d}")
        for unit, n in plan(d).items():
            total[unit] += n
        print()
    if len(a.dirs) > 1:
        print(f"all {len(a.dirs)}: {total['credits']:g} credits by hand, or ${total['usd']:.2f} by API")


def plan(d):
    p = read(d)
    rows, totals = ledger(d), {"credits": 0, "usd": 0}
    print(f"{'item':<12}{'makes':<8}{'length':<8}{'Flow credits':<14}{'API price':<11}{'attempts'}")
    for it in [*p["references"], *(s for s in p["shots"] if s["make"] != "skip")]:
        name = it["id"] if "id" in it else f"shot{it['n']:02}"
        credits, usd = flow_credits(p, d, it), api_price(p, d, it)
        if not it.get("approved"):
            totals["credits"] += credits or 0
            totals["usd"] += usd or 0
        print(f"{name:<12}{'video' if is_video(it) else 'image':<8}{f'{clip_seconds(p, d, it)}s' if is_video(it) else '-':<8}"
              f"{'see Flow' if credits is None else f'{credits:g}':<14}{'unknown' if usd is None else f'${usd:.3f}':<11}{attempts(rows, name)}")
    print(f"\none attempt at everything: {totals['credits']:g} credits by hand, or ${totals['usd']:.2f} by API")
    for unit in totals:
        cap = p["limits"].get(unit)
        print(f"{unit}: {spent(rows, unit):g} spent of {'no limit set' if cap is None else f'{cap:g}'}")
    if old_prices(p):
        print(old_prices(p))
    return totals


def old_prices(p):
    try:
        age = (date.today() - date.fromisoformat(p["prices_checked"])).days
    except (KeyError, TypeError, ValueError):
        return "prices_checked in flow.json needs a date, such as 2026-12-31"
    return f"the prices in flow.json are {age} days old. Check them, then update prices_checked" if age > OLD_PRICES else None


def cmd_prompts(a):
    d, p = a.dir, read(a.dir)
    rows = ledger(d)
    md = [f"# {p['title']}: paste into Flow", "", "Portrait 9:16, one result at a time. Check the credits that Flow shows before each generation.", ""]
    refs = {r["id"]: r for r in p["references"]}
    for it in [*p["references"], *(s for s in p["shots"] if s["make"] != "skip")]:
        name = it["id"] if "id" in it else f"shot{it['n']:02}"
        if it.get("approved"):
            continue
        credits, attach = flow_credits(p, d, it), [it["first_frame"]] if it.get("first_frame") else it.get("references", [])
        md += [f"## {name}", "", f"- Make: {f'video, {clip_seconds(p, d, it)} seconds, ' + p['video']['resolution'] if is_video(it) else 'image'}",
               f"- Credits: {'see Flow' if credits is None else f'about {credits:g}'}, attempt {attempts(rows, name) + 1}"]
        if attach:
            files = ", ".join(f"`{refs[r]['approved']}`" if refs[r].get("approved") else f"{r} (not approved yet, so make it first)" for r in attach)
            md += [f"- {'Start frame' if it.get('first_frame') else 'Ingredients'}: {files}"]
        md += ["", "```text", prompt(p, d, it), "```", ""]
    (d / "flow-prompts.md").write_text("\n".join(md), encoding="utf-8")
    cap = p["limits"].get("credits")
    print(f"wrote {d}/flow-prompts.md. {spent(rows, 'credits'):g} credits spent of {'no limit set' if cap is None else f'{cap:g}'}")


def over(p, rows):
    cap = p["limits"].get("credits")
    if cap is not None and spent(rows, "credits") > cap:
        print(f"  warning  {spent(rows, 'credits'):g} credits spent, over the limit of {cap:g}. Stop and ask the user")


def cmd_add(a):
    d, p, src = a.dir, read(a.dir), Path(a.file).expanduser()
    it, name = item(p, a.item)
    if not src.is_file() or src.suffix.lower() not in (VIDEOS if is_video(it) else IMAGES):
        die(f"{src} is missing, or is not {'a video' if is_video(it) else 'an image'}")
    text = prompt(p, d, it)
    path = keep(d, name, src.suffix.lower(), text, src)
    rows = ledger(d) + [row(name, "credits", a.credits, a.model, text, file=str(path.relative_to(d)), result="saved")]
    save(d / "flow-spend.json", rows)
    what_next(d, it, path)
    over(p, rows)


def cmd_miss(a):
    d, p = a.dir, read(a.dir)
    it, name = item(p, a.item)
    rows = ledger(d) + [row(name, "credits", a.credits, a.model, prompt(p, d, it), result="rejected: " + (a.note or "no note"))]
    save(d / "flow-spend.json", rows)
    print(f"logged {a.credits:g} credits for {name}, attempt {attempts(rows, name)}")
    over(p, rows)


def script_problem(p, d, it):
    """An episode's script is approved first, and its real people are never generated. Real skaters are drawn in code."""
    if not (d / "episode.json").exists():
        return None
    ep, text = load(d / "episode.json"), f"{p.get('look')} {it.get('prompt')}"
    if "n" in it and not ep.get("script_approved"):
        return "the script is not approved yet (script_approved in episode.json)"
    for person in ep.get("real_people", []):
        if person.split() and any(re.search(rf"\b{re.escape(x)}\b", text) for x in (person, person.split()[-1])):
            return f"the prompt names the real person '{person}'"


def cmd_make(a):
    d, p = a.dir, read(a.dir)
    it, name = item(p, a.item)
    rows, body, price, kind = ledger(d), request(p, d, it), api_price(p, d, it), "video" if is_video(it) else "image"
    text = body["input"][-1]["text"]
    stop = script_problem(p, d, it) or room(p, rows, name, "usd", price) or old_prices(p)
    print(f"{name}: {kind} from {body['model']}, about {'unknown' if price is None else f'${price:.3f}'}. "
          f"${spent(rows, 'usd'):.2f} spent so far")
    if not a.spend:
        shown = {**body, "input": [x if x["type"] == "text" else {**x, "data": "(image)"} for x in body["input"]]}
        print(json.dumps(shown, indent=2, ensure_ascii=False))
        print(f"cannot be sent yet: {stop}" if stop else "nothing was sent. Once the user agrees to the price, add --spend")
        return
    if stop:
        die(stop)
    if not os.environ.get("GEMINI_API_KEY", "").strip():
        call("")  # says how to set it
    # Logged before it is sent, so an attempt that breaks off still counts. Only a refused request is free.
    entry = row(name, "usd", price, body["model"], text, result="sent")
    rows.append(entry)
    save(d / "flow-spend.json", rows)
    try:
        reply = call("/interactions", body)
    except urllib.error.HTTPError as e:
        if 400 <= e.code < 500 and e.code != 408:
            entry["amount"] = 0
        entry["result"] = reason(e)
    except (OSError, ValueError) as e:
        entry["result"] = f"no answer, may have been charged: {reason(e)}"
    else:
        entry["interaction"] = reply.get("id")
        out = output(reply, kind)
        if not out:
            words = " ".join(c.get("text", "") for s in reply.get("steps", []) for c in s.get("content", []) or [] if c.get("type") == "text")
            entry["result"] = f"no {kind} came back ({reply.get('status')}). {words[:300]}".strip()
        elif out.get("uri"):
            entry.update(uri=out["uri"], result="made, not downloaded yet")
        else:
            suffix = {"image/jpeg": ".jpg", "image/webp": ".webp", "image/png": ".png"}.get(out.get("mime_type"), ".png") if kind == "image" else ".mp4"
            path = keep(d, name, suffix, text, base64.b64decode(out["data"]))
            entry.update(file=str(path.relative_to(d)), result="saved")
            save(d / "flow-spend.json", rows)
            return what_next(d, it, path)
    save(d / "flow-spend.json", rows)
    if entry.get("uri"):
        return cmd_fetch(a)
    die(f"{name}: {entry['result']}. It was not sent again. Logged ${entry['amount']:g}")


def cmd_fetch(a):
    d, p = a.dir, read(a.dir)
    rows, failed = ledger(d), []
    waiting = [r for r in rows if r.get("uri") and not r["file"]]
    for r in waiting:
        try:
            data = download(r["uri"])
        except Lost as e:
            r.update(uri=None, result=str(e))
            failed.append(f"{r['item']}: {e}. Check the charge in Google AI Studio")
        except (OSError, ValueError) as e:
            why = reason(e)
            r["result"] = f"made, not downloaded: {why}"
            failed.append(f"{r['item']}: {why}. It is paid for, so run fetch again instead of making it again")
        else:
            path = keep(d, r["item"], ".mp4", r["prompt"], data)
            r.update(file=str(path.relative_to(d)), result="saved")
            what_next(d, item(p, r["item"].removeprefix("shot"))[0], path)
        save(d / "flow-spend.json", rows)
    if failed:
        die("; ".join(failed))
    if not waiting:
        print("nothing is waiting")


def cmd_approve(a):
    d, p = a.dir, read(a.dir)
    it, name = item(p, a.item)
    if "n" in it:
        die("only references are approved here. Approve a shot in the edit, or with skate.py")
    hits = [f for f in (d / "flow").glob(f"{name}_v{a.version}.*") if f.suffix.lower() in IMAGES]
    if not hits:
        die(f"{d}/flow has no version {a.version} of {name}")
    it["approved"] = str(hits[0].relative_to(d))
    save(d / "flow.json", p)
    print(f"{name} is now {it['approved']}")


def amount(text):
    n = float(text)
    if not math.isfinite(n) or n < 0:
        raise argparse.ArgumentTypeError("must be zero or more")
    return n


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    cmds = {}
    for name, fn in (("start", cmd_start), ("plan", cmd_plan), ("prompts", cmd_prompts), ("add", cmd_add), ("miss", cmd_miss),
                     ("make", cmd_make), ("fetch", cmd_fetch), ("approve", cmd_approve)):
        cmds[name] = c = sub.add_parser(name)
        c.set_defaults(fn=fn)
        c.add_argument(*(["dirs"] if name == "plan" else ["dir"]), type=Path, **({"nargs": "+", "metavar": "DIR"} if name == "plan" else {}))
        if name in ("add", "miss", "make", "approve"):
            c.add_argument("item")
        if name in ("add", "miss"):
            c.add_argument("--credits", type=amount, required=True, help="what Flow charged, 0 if nothing")
            c.add_argument("--model", default="Google Flow")
    cmds["start"].add_argument("--like", type=Path, metavar="OTHER")
    cmds["add"].add_argument("file")
    cmds["miss"].add_argument("--note")
    cmds["make"].add_argument("--spend", action="store_true", help="send it and pay for it")
    cmds["approve"].add_argument("version", type=int)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
