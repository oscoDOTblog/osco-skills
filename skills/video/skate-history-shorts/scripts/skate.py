#!/usr/bin/env python3
"""Paperwork for skate history shorts. Standard library only; never calls an AI provider.

  init DIR [--style S]          start a series folder and set its animation style
  bible                         write bible.md from series.json
  providers                     show who does what, from providers.json
  new SLUG --format F --title T [--style S] [--skater ID ...] [--date YYYY-MM-DD]
                                start an episode in episodes/DATE-SLUG-NUMBER, in the series style unless you name another
  skater ID --name N --era E    add a real skater to the series, to be drawn from their own sheet in cast.js
  example                       add the finished pool-skating episode to look at
  check EP                      validate script, claims, visuals and pacing
  build EP [--audio F | --seconds N]
                                write the visual and render plans, narration, captions, handoffs, edit sheet, sources
  prompt EP N                   print the visual brief for one shot
  sketch EP N [--video]         draw a shot's template as a plain SVG, or a silent clip; needs no browser
  ready EP [N]                  check approvals before production work
  file EP N CLIP                add media made elsewhere as the next take of a shot
  approve EP N TAKE             choose the take that goes into the film
  status                        list episodes and write episodes.csv

Run from the series folder. EP is an episode number (001) or folder name, such as 2027-01-01-the-900-001.
film.py records the voice and makes the film.
"""
import argparse
import csv
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import native_scene  # noqa: E402
import provider_profile  # noqa: E402

SKILL = Path(__file__).resolve().parent.parent
FORMATS = ["impossible-attempt", "origin-story", "myth-check",
           "business-twist", "spot-biography", "then-vs-now"]
CLAIM_STATUS = ["verified", "attributed", "disputed", "cut"]
ROUTES = ("motion-2d", "still", "diagram", "controlled-3d", "archive")
HOOK_SECONDS = 3.0
MAX_SHOT_SECONDS = 12.0
DEFAULT_STYLE = "paper-cutout"
IMAGES, VIDEOS = (".png", ".jpg", ".jpeg", ".webp"), (".mp4", ".mov", ".webm")


def route(shot):
    r = shot.get("route", "motion-2d")
    return "motion-2d" if r == "animation" else r


def styles():
    """Style names: the skill's own, plus any in the series folder's styles/."""
    return sorted({p.stem for d in (SKILL / "film/styles", Path("styles")) if d.is_dir() for p in d.glob("*.js")})


def style_of(ser, ep):
    """The film style. Older series kept a description here, which is the look, not a style name."""
    s = ep.get("style") or ser.get("style") or DEFAULT_STYLE
    return DEFAULT_STYLE if " " in str(s) else s


def look_of(ser):
    s = str(ser.get("style") or "")
    return ser.get("look") or (s if " " in s else "")


def inside(root, name):
    """A path that must stay in its folder."""
    path = Path(str(name or ""))
    if not name or path.is_absolute() or ".." in path.parts or not (root / path).resolve().is_relative_to(root.resolve()):
        raise ValueError(f"unsafe path: {name}")
    return root / path


def ingredient_path(folder, ing):
    # shared_file is relative to the series, file to the episode.
    return inside(Path.cwd(), ing["shared_file"]) if ing.get("shared_file") else inside(folder, ing.get("file"))


def ingredient_map(ep):
    return {i.get("id"): i for i in ep.get("ingredients", [])}


def approved_take(folder, shot):
    """Media made elsewhere that the user chose for this shot, if any."""
    if shot.get("status") == "done" and shot.get("approved_take"):
        return inside(folder, shot["approved_take"])
    return None


def die(msg):
    sys.exit(f"error: {msg}")


def load(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        die(f"{path} not found")
    except json.JSONDecodeError as e:
        die(f"{path} is not valid JSON (line {e.lineno}, column {e.colno}): {e.msg}")


def save(path, data):
    Path(path).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def series():
    if not Path("series.json").exists():
        die("no series.json here. Run from the series folder, or start one with: skate.py init DIR")
    return load("series.json")


DATED = re.compile(r"(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)-(\d{3,})")
NUMBERED = re.compile(r"(\d{3,})-([a-z0-9-]+)")
SKATER_ID = re.compile(r"[a-z0-9]+(-[a-z0-9]+)*")


def episode_number(name):
    """Episodes are named date, topic, number: 2027-01-01-the-900-003. Older ones start with the number: 003-the-900."""
    if m := DATED.fullmatch(name):
        return int(m[3])
    if m := NUMBERED.fullmatch(name):
        return int(m[1])
    return None


def episode_order(path):
    n = episode_number(path.name)
    return (n is None, n or 0, path.name)


def episode_dirs():
    root = Path("episodes")
    return sorted((p for p in root.iterdir() if (p / "episode.json").exists()), key=episode_order) if root.exists() else []


def find_episode(key):
    hits = [d for d in episode_dirs() if d.name == key or (key.isdigit() and episode_number(d.name) == int(key))]
    if len(hits) != 1:
        die(f"{'no' if not hits else 'more than one'} episode matches '{key}'")
    return hits[0]


def words(text):
    return re.findall(r"[^\W_]+(?:['’][^\W_]+)*", text)


def first_sentence(text):
    return re.split(r"(?<=[.!?])\s", text.strip(), maxsplit=1)[0]


def sentence(text):
    text = text.strip()
    return "" if not text else text[0].upper() + text[1:] + ("" if text[-1] in ".!?" else ".")


def brief(ser, *parts):
    """A visual brief for whoever or whatever makes the media."""
    parts = [look_of(ser), f"Palette: {ser['palette']}" if ser.get("palette") else "", *parts]
    return " ".join(sentence(p) for p in parts if p and p.strip())


def shot_prompt(ser, shot):
    return brief(ser, shot.get("camera", ""), shot.get("action", ""), f"Setting: {shot['setting']}" if shot.get("setting") else "")


def image_prompt(ser, ing):
    return brief(ser, ing.get("image_prompt", "").replace("{host}", ser.get("host", {}).get("description", "")), "No text, no logos")


def shot_estimates(ser, ep, total=None):
    """Start and end of each shot, by share of spoken words. Used until there is a voice."""
    counts = [max(1, len(words(s.get("narration", "")))) for s in ep["shots"]]
    total = total or sum(counts) / ser["words_per_second"]
    out, t = [], 0.0
    for c in counts:
        d = total * c / sum(counts)
        out.append((t, t + d))
        t += d
    return out


# ---------------------------------------------------------------- timing

def sentences(text):
    return [s for s in re.split(r"(?<=[.?!])\s+", text.strip()) if s]


def spoken_words(text, show_as):
    """Words as shown on screen, each with a weight for how long it takes to say."""
    marks = []
    for said, shown in show_as.items():
        def keep(m, shown=shown):
            marks.append((m[0], shown))
            return f"\x01{len(marks) - 1}\x02"
        text = re.sub(rf"\b{re.escape(said)}\b", keep, text, flags=re.I)
    out = []
    for w in text.split():
        said = sum(len(marks[int(i)][0]) for i in re.findall(r"\x01(\d+)\x02", w))
        shown = re.sub(r"\x01(\d+)\x02", lambda m: marks[int(m[1])][1], w).replace("'", "’")
        rest = len(re.sub(r"[\W_]", "", re.sub(r"\x01\d+\x02", "", w)))
        out.append((shown, said + rest + 1.6 + (2.5 if w[-1] in ",:" else 0)))
    return out


def caption_chunks(ws, size=17):
    """Group timed words into short captions, without leaving one word alone at the end."""
    out, cur = [], []
    join = lambda w: " ".join(x["s"] for x in w)
    for i, w in enumerate(ws):
        cur.append(w)
        nxt = ws[i + 1:]
        if not nxt:
            break
        if len(join(cur + nxt)) <= 23 and w["s"][-1] not in ",:":
            continue
        too_long = len(join(cur + nxt[:1])) > size and not (len(nxt) == 1 and len(join(cur + nxt)) < 21)
        if (w["s"][-1] in ",:" and len(cur) > 1) or too_long:
            out.append(cur)
            cur = []
    return [{"t0": c[0]["t0"], "t1": c[-1]["t1"], "s": join(c)} for c in out + [cur] if c]


def make_timing(ser, ep, measured=None, total=None):
    """Everything the film and captions need to follow the narration.

    measured is what film.py heard: [{start, end, sents: [(text, start, end)]}] for each shot.
    """
    if measured is None:
        measured = []
        for s, (a, b) in zip(ep["shots"], shot_estimates(ser, ep, total)):
            parts = sentences(s["narration"])
            weights = [sum(w for _, w in spoken_words(p, {})) for p in parts]
            t, sents = a, []
            for p, w in zip(parts, weights):
                d = (b - a) * w / sum(weights)
                sents.append((p, t, t + d))
                t += d
            measured.append({"start": a, "end": b, "sents": sents})
    show_as, shots, caps = ep.get("show_as", {}), [], []
    for s, m in zip(ep["shots"], measured):
        shot = {"n": s["n"], "start": m["start"], "end": m["end"], "sents": [], "words": []}
        for text, a, b in m["sents"]:
            ws, t = spoken_words(text, show_as), a
            total_w = sum(w for _, w in ws)
            timed = []
            for shown, w in ws:
                d = (b - a) * w / total_w
                timed.append({"s": shown, "t0": round(t, 3), "t1": round(t + d, 3)})
                t += d
            shot["sents"].append({"text": text, "start": round(a, 3), "end": round(b, 3)})
            shot["words"] += timed
            caps += [{"n": s["n"], **c} for c in caption_chunks(timed)]
        shots.append(shot)
    for i, c in enumerate(caps):  # hold each caption until the next, but never across a cut
        nxt = caps[i + 1]["t0"] if i + 1 < len(caps) else 1e9
        end = shots[[s["n"] for s in shots].index(c["n"])]["end"]
        c["t1"] = round(min(nxt if nxt - c["t1"] < .45 else c["t1"] + .25, end), 3)
    return {"total": shots[-1]["end"], "narration": [s["narration"] for s in ep["shots"]],
            "shots": shots, "captions": caps}


def load_timing(ser, ep, folder):
    """The measured timing if it still matches the script, otherwise an estimate."""
    path = folder / "timing.json"
    if path.exists():
        t = load(path)
        if t.get("measured") and t["narration"] == [s["narration"] for s in ep["shots"]]:
            fresh = make_timing(ser, ep, [{"start": s["start"], "end": s["end"], "sents":
                                           [(x["text"], x["start"], x["end"]) for x in s["sents"]]} for s in t["shots"]])
            return {**fresh, "measured": True}
        if t.get("measured"):
            print("  warning  the narration changed after the voice was made. Run film.py voice again")
    return make_timing(ser, ep)


def srt(timing):
    def stamp(t):
        ms = max(0, round(t * 1000))
        return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"
    return "\n".join(f"{i}\n{stamp(c['t0'])} --> {stamp(c['t1'])}\n{c['s']}\n"
                     for i, c in enumerate(timing["captions"], 1))


# ---------------------------------------------------------------- check

def check(ser, ep, folder):
    errors, warnings = [], []
    E, W = errors.append, warnings.append

    if ep.get("format") not in FORMATS:
        E(f"format '{ep.get('format')}' is not one of: {', '.join(FORMATS)}")
    if not ep.get("hook_pattern"):
        W("hook_pattern is empty, so repeated hooks cannot be spotted")

    claims = {}
    for c in ep.get("claims", []):
        cid = c.get("id")
        if cid in claims:
            E(f"claim id '{cid}' is used twice")
        claims[cid] = c
        st, srcs = c.get("status"), c.get("sources", [])
        sites = {urlparse(s.get("url", "")).netloc.removeprefix("www.") for s in srcs} - {""}
        if st not in CLAIM_STATUS:
            E(f"claim {cid}: status '{st}' is not one of: {', '.join(CLAIM_STATUS)}")
        elif st != "cut" and not sites:
            E(f"claim {cid}: no source link")
        elif st == "verified" and len(sites) < 2:
            E(f"claim {cid}: 'verified' needs two independent sites, found {len(sites)}. Add one or use 'attributed'")
        elif st == "disputed" and not c.get("note"):
            E(f"claim {cid}: 'disputed' needs a note saying what conflicts")
    if not claims:
        E("no claims. List each fact that the script states, with sources")

    if style_of(ser, ep) not in styles():
        E(f"style '{str(style_of(ser, ep))[:40]}' is not one of: {', '.join(styles())}")
    if " " in str(ser.get("style") or ""):
        W(f"series.json style is a description, so the film uses {DEFAULT_STYLE}. Move the text to 'look' and set a style name")
    ings = ingredient_map(ep)
    if len(ings) != len(ep.get("ingredients", [])):
        E("ingredient ids must be unique")
    for i in ep.get("ingredients", []):
        if not i.get("image_prompt"):
            E(f"ingredient '{i.get('id')}' needs an image_prompt")
        try:
            ingredient_path(folder, i)
        except ValueError as exc:
            E(f"ingredient '{i.get('id')}': {exc}")

    shots = ep.get("shots", [])
    if not shots:
        E("no shots yet")
        return errors, warnings, 0.0
    lo, hi = ser["shots_per_episode"]
    if not lo <= len(shots) <= hi:
        W(f"{len(shots)} shots; the series aims for {lo}-{hi}")
    if [s.get("n") for s in shots] != list(range(1, len(shots) + 1)):
        E("shot numbers must run 1, 2, 3 with no gaps")

    wps, used = ser["words_per_second"], set()
    for s, (a, b) in zip(shots, shot_estimates(ser, ep)):
        tag = f"shot {s.get('n')}"
        if route(s) not in ROUTES:
            E(f"{tag}: invalid route '{route(s)}'. Plan it again as one of: {', '.join(ROUTES)}")
        if s.get("scene") is not None:
            try:
                native_scene.validate_scene(s["scene"])
            except ValueError as exc:
                E(f"{tag}: {exc}")
        for i in s.get("ingredients", []):
            if i not in ings:
                E(f"{tag}: ingredient '{i}' is not defined")
        if s.get("status") == "done":
            try:
                take = approved_take(folder, s)
                if not take:
                    W(f"{tag}: marked done without an approved take")
                elif s["approved_take"] not in s.get("takes", []) or not take.is_file():
                    E(f"{tag}: approved take is missing")
                elif take.with_suffix(".json").exists() and load(take.with_suffix(".json")).get("route") != route(s):
                    E(f"{tag}: approved take belongs to a different route. Clear it and review the replacement")
            except ValueError as exc:
                E(f"{tag}: {exc}")
        if route(s) == "archive" and not s.get("media_credit"):
            E(f"{tag}: archive needs media_credit: who owns it and the permission or license")
        for field in ("narration", "camera", "action", "setting"):
            if not str(s.get(field, "")).strip():
                E(f"{tag}: {field} is empty")
        for c in s.get("claims", []):
            used.add(c)
            if c not in claims:
                E(f"{tag}: claim '{c}' is not defined")
            elif claims[c].get("status") == "cut":
                E(f"{tag}: uses claim '{c}', which was cut")
            elif claims[c].get("status") in ("attributed", "disputed"):
                W(f"{tag}: claim '{c}' is {claims[c]['status']}. Confirm that the line "
                  f"{'names the source' if claims[c]['status'] == 'attributed' else 'says accounts differ'}")
        if not s.get("claims") and re.search(r"\d|\b(first|only|most|never|ever|invented)\b", s.get("narration", ""), re.I) \
                and not s.get("narration", "").split(".")[0].strip().endswith("?") \
                and "?" not in first_sentence(s.get("narration", "")):
            W(f"{tag}: sounds like a factual statement but lists no claim")
        if b - a > MAX_SHOT_SECONDS:
            E(f"{tag}: narration runs {b - a:.1f}s; keep it under {MAX_SHOT_SECONDS:.0f}. Split the shot or trim the line")

    for cid, c in claims.items():
        if cid not in used and c.get("status") != "cut":
            W(f"claim {cid} is not used by any shot")

    # Real skaters are drawn from their own approved sheet, in place of the host. Anyone else real is named, never drawn.
    roster, drawn = ser.get("skaters", {}), set()
    for sid in ep.get("skaters", []):
        sk = roster.get(sid)
        if not sk:
            E(f"skater '{sid}' is not in series.json. Add them with: skate.py skater {sid} --name NAME --era ERA")
            continue
        name = str(sk.get("name", "")).strip()
        if not name:
            E(f"skater '{sid}': name is empty in series.json")
            continue
        drawn.add(name)
        if name not in ep.get("real_people", []):
            E(f"skater '{sid}': add '{name}' to real_people")
        if not str(sk.get("description", "")).strip():
            E(f"skater '{sid}': describe how they are drawn in series.json, from their look in that era")
        if not any(x.get("url") for x in sk.get("sources", [])):
            W(f"skater '{sid}': no source for their look. Link the photos or footage the sheet is based on")
    host = str(ser.get("host", {}).get("name", ""))
    visuals = [(f"shot {s.get('n')}", " ".join(str(s.get(k, "")) for k in ("camera", "action", "setting"))) for s in shots]
    if drawn and host and any(re.search(rf"\b{re.escape(host)}\b", text) for _, text in visuals):
        W(f"this story is about real skaters, so their sheets replace the host. {host} appears in a shot")
    visuals += [(f"ingredient '{i.get('id')}'", str(i.get("image_prompt", ""))) for i in ep.get("ingredients", [])]
    for person in ep.get("real_people", []):
        surname = person.split()[-1] if person.split() else ""
        for where, text in visuals:
            if person in drawn and where.startswith("shot"):
                continue
            # Surname is case-sensitive, so that "Way" does not match "a long way".
            if person and (re.search(rf"\b{re.escape(person)}\b", text, re.I)
                           or re.search(rf"\b{re.escape(surname)}\b", text)):
                E(f"{where}: the picture description contains the real name '{person}'. "
                  + ("Generated art never shows real people. Draw them in scenes.js" if person in drawn else
                     "Give them a skater sheet and list it under skaters, or keep them out of the picture"))

    hook = len(words(first_sentence(shots[0].get("narration", "")))) / wps
    if hook > HOOK_SECONDS:
        W(f"first sentence takes about {hook:.1f}s; aim for 2 and stay under {HOOK_SECONDS:.0f}")
    total = shot_estimates(ser, ep)[-1][1]
    lo, hi = ser["runtime_seconds"]
    if not lo <= total <= hi:
        W(f"runtime is about {total:.0f}s; the series aims for {lo}-{hi}s")

    earlier = [load(d / "episode.json") for d in episode_dirs() if episode_order(d) < episode_order(folder)]
    if earlier:
        prev = earlier[-1]
        if prev.get("format") == ep.get("format"):
            W(f"same format as the previous episode ({prev['id']}). Repeated storylines risk monetization")
        if ep.get("hook_pattern") and prev.get("hook_pattern") == ep["hook_pattern"]:
            W(f"same hook pattern as the previous episode ({prev['id']})")
        mine = {w.lower() for s in shots for w in words(s.get("narration", ""))}
        for old in earlier:
            theirs = {w.lower() for s in old.get("shots", []) for w in words(s.get("narration", ""))}
            if mine and theirs and len(mine & theirs) / len(mine | theirs) > 0.5:
                W(f"narration shares most of its words with {old['id']}")
    return errors, warnings, total


def report(ser, ep, folder):
    errors, warnings, total = check(ser, ep, folder)
    n = sum(len(words(s.get("narration", ""))) for s in ep.get("shots", []))
    print(f"{ep['id']}: {len(ep.get('shots', []))} shots, {n} words, about {total:.0f}s")
    for e in errors:
        print(f"  ERROR    {e}")
    for w in warnings:
        print(f"  warning  {w}")
    print("  ready to build" if not errors else f"  {len(errors)} error(s) to fix")
    return errors


# ---------------------------------------------------------------- build

def plan_signature(ser, ep):
    """Changes when the plan does. Providers are left out on purpose: they never affect the picture."""
    keep = {"look": look_of(ser), "palette": ser.get("palette"), "native_palette": ser.get("native_palette"),
            "shots": [{k: s.get(k) for k in ("n", "narration", "scene", "ingredients")} | {"route": route(s)} for s in ep["shots"]]}
    return hashlib.sha256(json.dumps(keep, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def renderer(folder, shot):
    """What draws this shot, in the order film.py chooses."""
    if approved_take(folder, shot):
        return "approved take"
    code = folder / "scenes.js"
    drawn = re.sub(r"^\s*//.*$", "", code.read_text(encoding="utf-8"), flags=re.M) if code.exists() else ""
    if re.search(rf"\bscene\(\s*{shot['n']}\s*,", drawn):
        return "scenes.js"
    return "template" if shot.get("scene") else "not drawn yet"


def profile():
    try:
        return provider_profile.read_profile(Path.cwd(), SKILL / "assets/providers.template.json")
    except ValueError as exc:
        die(str(exc))


def build(ser, ep, folder, total=None):
    selected = profile()
    timing = make_timing(ser, ep, total=total) if total else load_timing(ser, ep, folder)
    save(folder / "timing.json", timing)
    (folder / "captions.srt").write_text(srt(timing), encoding="utf-8")
    (folder / "narration.txt").write_text("\n\n".join(s["narration"] for s in ep["shots"]) + "\n", encoding="utf-8")
    look, ings = style_of(ser, ep), ingredient_map(ep)
    where = lambda i: str(ingredient_path(folder, ings[i]).resolve().relative_to(Path.cwd().resolve()))

    if ings:
        md = [f"# {ep['title']}: original art to make", "", "Paths are relative to the series folder. Reuse approved files and make only what is missing.", ""]
        for i in ings.values():
            md += [f"### {i['id']} ({i.get('kind', 'reference')})", f"Save as `{where(i['id'])}`. {'Approved.' if i.get('approved') else 'Not approved yet.'}",
                   "", image_prompt(ser, i), ""]
        (folder / "asset-briefs.md").write_text("\n".join(md), encoding="utf-8")

    md = [f"# {ep['title']}: visual plan", "", f"Style: {look}. {'Timed to the voice.' if timing.get('measured') else 'Estimated timing.'}", ""]
    plan = []
    with open(folder / "edit-sheet.csv", "w", newline="", encoding="utf-8") as f, \
            open(folder / "render-queue.csv", "w", newline="", encoding="utf-8") as g:
        edit, queue = csv.writer(f), csv.writer(g)
        edit.writerow(["shot", "start_s", "length_s", "clip", "status", "route", "narration", "camera", "action"])
        queue.writerow(["shot", "route", "made_by", "status", "references", "length_s", "visual_brief"])
        for s, m in zip(ep["shots"], timing["shots"]):
            a, b, by = m["start"], m["end"], renderer(folder, s)
            refs = [where(i) for i in s.get("ingredients", [])]
            drawn = f"renders/shots/shot{s['n']:02}.mp4"
            clip = s["approved_take"] if by == "approved take" else drawn if (folder / drawn).exists() else ""
            edit.writerow([s["n"], f"{a:.2f}", f"{b - a:.2f}", clip, s.get("status", "todo"), route(s),
                           s["narration"], s["camera"], s["action"]])
            queue.writerow([s["n"], route(s), by, s.get("status", "todo"), "; ".join(refs), f"{b - a:.3f}", shot_prompt(ser, s)])
            plan.append({"shot": s["n"], "route": route(s), "start": a, "end": b, "made_by": by, "scene": s.get("scene"), "references": refs})
            md += [f"### Shot {s['n']:02}: {route(s)}, {b - a:.1f}s", f"> {s['narration']}", "", f"- Made by: {by}", f"- Camera: {s['camera']}",
                   f"- Action: {s['action']}", f"- Setting: {s['setting']}", f"- Sound: {s.get('sound') or 'none'}"]
            md += [f"- References: {', '.join(refs)}"] if refs else []
            md += [f"- Media credit: {s['media_credit']}"] if s.get("media_credit") else []
            md += [""]
    (folder / "visual-plan.md").write_text("\n".join(md), encoding="utf-8")
    save(folder / "render-plan.json", {"episode": ep["id"], "signature": plan_signature(ser, ep), "duration": timing["total"], "shots": plan})
    save(folder / "provider-handoffs.json", provider_profile.handoff_plan(selected, ep["id"]))

    seen, src = set(), [f"Sources for \"{ep['title']}\"", ""]
    for c in ep["claims"]:
        for x in c.get("sources", []) if c["status"] != "cut" else []:
            if x["url"] not in seen:
                seen.add(x["url"])
                src.append(f"- {x['title']}: {x['url']}")
    (folder / "sources.md").write_text("\n".join(src) + "\n", encoding="utf-8")
    return timing


# ---------------------------------------------------------------- commands

def known_style(name):
    if name and name not in styles():
        die(f"no style '{name}'. Choose from: {', '.join(styles())}")


def cmd_init(a):
    root = Path(a.dir)
    known_style(a.style)
    if (root / "series.json").exists():
        die(f"{root}/series.json already exists")
    for d in ("episodes", "styles"):
        (root / d).mkdir(parents=True, exist_ok=True)
    save(root / "series.json", {**load(SKILL / "assets/series.template.json"), "style": a.style or DEFAULT_STYLE})
    shutil.copy(SKILL / "assets/cast.js", root / "cast.js")
    (root / "shared-ingredients").mkdir(exist_ok=True)
    if not (root / "providers.json").exists():
        shutil.copy(SKILL / "assets/providers.template.json", root / "providers.json")
    if not (root / "provider-usage.csv").exists():
        (root / "provider-usage.csv").write_text(",".join(USAGE) + "\n", encoding="utf-8")
    print(f"created {root}/series.json and {root}/cast.js. The style is {a.style or DEFAULT_STYLE}. Settle the host and voice before the first episode")


def cmd_bible(a):
    s = series()
    h = s["host"]
    skaters = "".join(f"- **{k}:** {v.get('name')}, {v.get('era')}. {v.get('description') or 'Not described yet'}. "
                      f"{'Approved' if v.get('approved') else 'Not approved yet'}\n" for k, v in s.get("skaters", {}).items()) or "None yet.\n"
    Path("bible.md").write_text(f"""# {s['name']}: series bible

**Style:** {style_of(s, {})}
**Look:** {look_of(s)}
**Palette:** {s.get('palette', '')}
**Host:** {h['name']}, {h['description']}
**Narrator:** {s['voice']}
**Length:** {s['runtime_seconds'][0]}-{s['runtime_seconds'][1]} seconds, {s['shots_per_episode'][0]}-{s['shots_per_episode'][1]} shots, 9:16
**Episodes:** episodes/DATE-TOPIC-NUMBER, such as episodes/2027-01-01-the-900-003

## Real skaters
{skaters}
## Rules
- The host and every real skater are always drawn by the same code in cast.js, whatever the style.
- A story about real skaters shows them, drawn from their approved sheets, instead of the host.
- Real skaters are stylized, never realistic, never given invented words, and never made with generated art.
- Reuse approved, numbered references. Save a changed one under a new number and approve it again.
- Other real people can be named, but are never drawn. No logos or borrowed characters.
- Every fact in the narration has a source. When sources conflict, say so or word around it.
- Do not use the same story structure twice in a row.
- Label historical scenes as illustrated reconstructions.
""", encoding="utf-8")
    print("wrote bible.md")


def next_folder(slug, date=None):
    """episodes/DATE-TOPIC-NUMBER: the day it was started, its short name, and the next number in the series."""
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
        die("use lowercase letters, digits and hyphens for the short name, e.g. dry-pools")
    try:
        date = datetime.strptime(date, "%Y-%m-%d").date() if date else datetime.now().date()
    except ValueError:
        die("give the date as YYYY-MM-DD, e.g. 2027-01-01")
    nums = [n for d in episode_dirs() if (n := episode_number(d.name)) is not None]
    folder = Path("episodes") / f"{date.isoformat()}-{slug}-{max(nums, default=0) + 1:03}"
    (folder / "media").mkdir(parents=True)
    return folder


SCENES = """// One scene per shot. See references/animation-guide.md in the skill, and its assets/example/scenes.js.
// A shot without a scene here uses its template from episode.json, or shows its brief on a card.
// scene(1,(t,g)=>{sky(C.lorange,C.cream);at(540,1300,0,1,()=>dewey({arm:.4}))})
// cue(SH[0].start+.1,'paper',{gain:.4})
"""


def cmd_new(a):
    roster = series().get("skaters", {})
    known_style(a.style)
    skaters = list(dict.fromkeys(a.skater))
    for sid in skaters:
        if sid not in roster:
            die(f"no skater '{sid}' in series.json. Add them first: skate.py skater {sid} --name NAME --era ERA")
    folder = next_folder(a.slug, a.date)
    save(folder / "episode.json", {
        "id": folder.name, "title": a.title, "format": a.format, "hook_pattern": "", "status": "research",
        "script_approved": False, "style": a.style, "batch_id": "",
        "real_people": list(dict.fromkeys(roster[s]["name"] for s in skaters)), "skaters": skaters, "show_as": {},
        "claims": [{"id": "c1", "text": "", "status": "", "note": "", "sources": [{"title": "", "url": ""}]}],
        "ingredients": [],
        "shots": [{"n": 1, "route": "motion-2d", "narration": "", "claims": [], "camera": "", "action": "",
                   "setting": "", "sound": "", "scene": {"template": "title", "title": a.title[:72]}}]})
    (folder / "scenes.js").write_text(SCENES, encoding="utf-8")
    print(f"created {folder}/episode.json and scenes.js")
    waiting = [s for s in skaters if not roster[s].get("approved")]
    if waiting:
        print(f"draw and approve these skater sheets before the scenes: {', '.join(waiting)}. See references/real-skaters.md")


def cmd_skater(a):
    """A real skater in this series, drawn from their own sheet instead of the host."""
    ser = series()
    if not SKATER_ID.fullmatch(a.id):
        die("name the skater with lowercase letters, digits and hyphens, with the era, e.g. tony-hawk-1999")
    roster = ser.setdefault("skaters", {})
    if a.id in roster:
        die(f"skater '{a.id}' is already in series.json. Edit it there")
    roster[a.id] = {"name": a.name, "era": a.era, "description": "", "stance": "", "sources": [{"title": "", "url": ""}],
                    "approved": False}
    save("series.json", ser)
    print(f"added {a.id} to series.json. Describe their look in that era with sources, draw them in cast.js with "
          f"SHEETS['{a.id}'], run film.py sheet, and show reference/{a.id}.png to the user. See references/real-skaters.md")


def cmd_example(a):
    series()
    folder = next_folder("dry-pools")
    for name in ("episode.json", "scenes.js"):
        shutil.copy(SKILL / "assets/example" / name, folder / name)
    ep = load(folder / "episode.json")
    save(folder / "episode.json", {**ep, "id": folder.name})
    print(f"created {folder}. Try: film.py frames {episode_number(folder.name):03}")


def cmd_check(a):
    d = find_episode(a.ep)
    sys.exit(1 if report(series(), load(d / "episode.json"), d) else 0)


def audio_seconds(path):
    if not Path(path).is_file():
        die(f"{path} not found")
    if not shutil.which("ffprobe"):
        die("ffprobe is not installed. Pass the length instead: --seconds 51.2")
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        die(f"could not read the length of {path}")


def cmd_build(a):
    d, ser = find_episode(a.ep), series()
    ep = load(d / "episode.json")
    if report(ser, ep, d):
        sys.exit("nothing built. Fix the errors first")
    total = audio_seconds(a.audio) if a.audio else a.seconds
    if total is not None and not (math.isfinite(total) and total > 0):
        die("length must be more than zero")
    t = build(ser, ep, d, total)
    print(f"built files in {d} ({t['total']:.1f}s, {'timed to the voice' if t.get('measured') else 'estimated timing'})")


def cmd_providers(a):
    print(json.dumps(provider_profile.handoff_plan(profile(), None), indent=2))


def get_shot(ep, n):
    for s in ep["shots"]:
        if s["n"] == n:
            return s
    die(f"no shot {n}")


def cmd_prompt(a):
    print(shot_prompt(series(), get_shot(load(find_episode(a.ep) / "episode.json"), a.n)))


def blockers(ser, ep, folder, only=None):
    """What still needs the user's approval before production work."""
    out = [] if ser.get("approved") else ["the series look (approved in series.json)"]
    out += [] if ep.get("script_approved") else ["the script (script_approved in episode.json)"]
    for sid in ep.get("skaters", []):
        if not ser.get("skaters", {}).get(sid, {}).get("approved") or not Path(f"reference/{sid}.png").is_file():
            out.append(f"skater sheet '{sid}' (run film.py sheet, then approved in series.json)")
    ings = ingredient_map(ep)
    for i in dict.fromkeys(i for s in ep["shots"] if only in (None, s["n"]) for i in s.get("ingredients", [])):
        if not ings[i].get("approved") or not ingredient_path(folder, ings[i]).is_file():
            out.append(f"reference '{i}' (the file must exist and be marked approved)")
    return out


def cmd_ready(a):
    d, ser = find_episode(a.ep), series()
    ep = load(d / "episode.json")
    if report(ser, ep, d):
        die("fix the errors first")
    if a.n is not None:
        get_shot(ep, a.n)
    todo = blockers(ser, ep, d, a.n)
    if todo:
        die("not approved yet: " + "; ".join(todo))
    print("ready for production")


USAGE = ("episode", "role", "provider", "model", "asset_or_claim", "input_reference", "output_file", "rights_or_provenance",
         "review_status", "elapsed_seconds", "usage_amount", "usage_unit", "notes")


def log_row(path, row):
    """Append to a CSV, with a header the first time."""
    new = not path.exists()
    with open(path, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, row.keys())
        if new:
            w.writeheader()
        w.writerow(row)


def log_render(folder, renderer, style, shots, scale, seconds):
    log_row(folder / "render-log.csv", {"when": datetime.now().isoformat(timespec="seconds"), "renderer": renderer, "style": style,
                                        "shots": " ".join(map(str, shots)), "scale": scale, "render_seconds": round(seconds, 1)})


def log_usage(episode, role, provider, model="", asset="", source="", output="", rights="", review="needs review", seconds="", amount="", unit="", notes=""):
    """provider-usage.csv: who or what made each asset, and what it used."""
    log_row(Path("provider-usage.csv"), dict(zip(USAGE, (
        episode, role, provider, model, asset, source, output, rights, review, seconds, amount, unit, notes))))


def cmd_sketch(a):
    d, ser = find_episode(a.ep), series()
    ep = load(d / "episode.json")
    shot = get_shot(ep, a.n)
    if not shot.get("scene"):
        die("this shot has no scene template. See references/animation-guide.md")
    try:
        native_scene.validate_scene(shot["scene"])
        if not a.video:
            path = d / f"shot{a.n:02}-sketch.svg"
            path.write_text(native_scene.frame_svg(shot["scene"], ser, .65, a.width), encoding="utf-8")
            print(f"wrote {path}")
            return
        m, path, began = load_timing(ser, ep, d)["shots"][a.n - 1], d / f"shot{a.n:02}-sketch.mp4", time.monotonic()
        native_scene.render_video(shot["scene"], ser, m["end"] - m["start"], a.fps, a.width, path)
        log_render(d, "svg sketch", "", [a.n], a.width / 1080, time.monotonic() - began)
        print(f"wrote {path}, silent. To use it in the film, file and approve it")
    except (ValueError, RuntimeError, subprocess.CalledProcessError) as e:
        die(str(e))


def cmd_file(a):
    d, src = find_episode(a.ep), Path(a.clip).expanduser()
    if not src.is_file():
        die(f"{src} not found")
    if src.suffix.lower() not in IMAGES + VIDEOS:
        die("use an image or video file")
    ep = load(d / "episode.json")
    shot = get_shot(ep, a.n)
    (d / "clips").mkdir(exist_ok=True)
    take = 1 + max((int(m[1]) for p in (d / "clips").iterdir() if (m := re.match(rf"shot{a.n:02}_take(\d+)\.", p.name))), default=0)
    name = f"shot{a.n:02}_take{take}"
    target = f"clips/{name}{src.suffix.lower()}"
    text = Path(a.prompt_file).read_text(encoding="utf-8") if a.prompt_file else shot_prompt(series(), shot)
    shutil.copy2(src, d / target)
    (d / f"clips/{name}.txt").write_text(text + "\n", encoding="utf-8")
    save(d / f"clips/{name}.json", {"route": route(shot), "file": target})
    shot.setdefault("takes", []).append(target)
    if shot.get("status") != "done":
        shot["status"] = "review"
    save(d / "episode.json", ep)
    print(f"filed {target}. Look at it, then run approve {a.ep} {a.n} {len(shot['takes'])}")


def cmd_approve(a):
    d = find_episode(a.ep)
    ep = load(d / "episode.json")
    shot = get_shot(ep, a.n)
    if a.take == 0:
        shot.pop("approved_take", None)
        shot["status"] = "todo"
        save(d / "episode.json", ep)
        print(f"shot {a.n} goes back to being drawn")
        return
    takes = shot.get("takes", [])
    if not 1 <= a.take <= len(takes):
        die(f"shot {a.n} has {len(takes)} take(s). Count from 1, or use 0 to go back to drawing it")
    try:
        path = inside(d, takes[a.take - 1])
    except ValueError as e:
        die(str(e))
    if not path.is_file():
        die(f"{path} is missing")
    if path.with_suffix(".json").exists() and load(path.with_suffix(".json")).get("route") != route(shot):
        die("that take was made for a different route")
    shot["approved_take"], shot["status"] = takes[a.take - 1], "done"
    save(d / "episode.json", ep)
    print(f"approved {takes[a.take - 1]}. It replaces the drawn shot in the film")


def cmd_status(a):
    ser, rows = series(), []
    for d in episode_dirs():
        e = load(d / "episode.json")
        done = [name for name, p in (("full", "renders/final.mp4"), ("draft", "renders/draft/final.mp4")) if (d / p).exists()]
        rows.append({"episode": e["id"], "title": e["title"], "format": e["format"], "status": e["status"],
                     "script_approved": "yes" if e.get("script_approved") else "no", "style": style_of(ser, e),
                     "rendered": " ".join(done), "approved_takes": sum(bool(approved_take(d, s)) for s in e.get("shots", [])),
                     "render_seconds": round(sum(float(x["render_seconds"]) for x in csv.DictReader(open(d / "render-log.csv", encoding="utf-8")))) if (d / "render-log.csv").exists() else 0,
                     "batch_id": e.get("batch_id", ""), "seconds": round(shot_estimates(ser, e)[-1][1]) if e.get("shots") else 0,
                     "sources": len({x["url"] for c in e["claims"] for x in c.get("sources", []) if x.get("url")})})
    if not rows:
        print("no episodes yet")
        return
    with open("episodes.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, rows[0].keys())
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        print(f"{r['episode']:<36} {r['format']:<19} {r['status']:<10} script approved: {r['script_approved']:<4} "
              f"~{r['seconds']}s  rendered: {r['rendered'] or 'none'}")
    print("wrote episodes.csv")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True, metavar="COMMAND")

    def add(name, fn, *args):
        q = sub.add_parser(name)
        for flags, kw in args:
            q.add_argument(*flags, **kw)
        q.set_defaults(fn=fn)
        return q

    ep, n = (["ep"], {}), (["n"], {"type": int})
    style = (["--style"], {"help": "one of: " + ", ".join(styles())})
    add("init", cmd_init, (["dir"], {}), style)
    add("bible", cmd_bible)
    add("new", cmd_new, (["slug"], {}), (["--format"], {"required": True, "choices": FORMATS}),
        (["--title"], {"required": True}), style,
        (["--skater"], {"action": "append", "default": [], "help": "a real skater drawn in this episode, from series.json"}),
        (["--date"], {"help": "the date in the folder name, YYYY-MM-DD. Defaults to today"}))
    add("skater", cmd_skater, (["id"], {}), (["--name"], {"required": True}), (["--era"], {"required": True}))
    add("example", cmd_example)
    add("check", cmd_check, ep)
    q = add("build", cmd_build, ep).add_mutually_exclusive_group()
    q.add_argument("--audio")
    q.add_argument("--seconds", type=float)
    add("providers", cmd_providers)
    add("prompt", cmd_prompt, ep, n)
    add("sketch", cmd_sketch, ep, n, (["--video"], {"action": "store_true"}), (["--fps"], {"type": int, "default": 30}),
        (["--width"], {"type": int, "default": 1080}))
    add("ready", cmd_ready, ep, (["n"], {"type": int, "nargs": "?"}))
    add("file", cmd_file, ep, n, (["clip"], {}), (["--prompt-file"], {}))
    add("approve", cmd_approve, ep, n, (["take"], {"type": int}))
    add("status", cmd_status)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
