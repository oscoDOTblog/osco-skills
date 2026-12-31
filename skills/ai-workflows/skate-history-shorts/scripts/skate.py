#!/usr/bin/env python3
"""Paperwork for skate history shorts. Standard library only.

  init DIR                      start a series folder
  bible                         write bible.md from series.json
  new SLUG --format F --title T start an episode
  check EP                      validate script, claims, prompts and pacing
  build EP [--audio F | --seconds N]
                                write prompts, narration, captions, edit sheet, sources
  prompt EP N                   print the prompt for one shot
  file EP N CLIP                copy a downloaded clip in as the next take
  status                        list episodes and write episodes.csv
  ready EP N --next-credits C   preflight one Flow generation (no external call)
  attempt EP N --credits C ...  log actual Flow attempts, including failures
  budget EP                     show planned and spent credits
  approve EP N TAKE             select one reviewed, filed take

Run from the series folder. EP is an episode number (001) or folder name.
"""
import argparse
import csv
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

SKILL = Path(__file__).resolve().parent.parent
FORMATS = ["impossible-attempt", "origin-story", "myth-check",
           "business-twist", "spot-biography", "then-vs-now"]
CLAIM_STATUS = ["verified", "attributed", "disputed", "cut"]
MAX_INGREDIENTS = 3
HOOK_SECONDS = 3.0
ROUTES = ("video", "still", "diagram", "controlled-3d", "archive")
DEFAULT_PRODUCTION = {"max_attempts": 2, "hero_shots": 3, "episode_credit_cap": None,
                      "batch_credit_cap": None, "credits_per_attempt": None}


def route(shot):
    # Old manifests retain their all-video behavior.
    return shot.get("route", "video")


def production(ser):
    return {**DEFAULT_PRODUCTION, **ser.get("production", {})}


def valid_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value >= 0


def ingredient_path(folder, ing):
    # Both paths are explicit: shared_file is series-relative, file episode-relative.
    shared = ing.get("shared_file")
    root, name = (Path.cwd(), shared) if shared else (folder, ing.get("file", ""))
    path = Path(name)
    if not name or path.is_absolute() or ".." in path.parts:
        raise ValueError(f"unsafe ingredient path: {name}")
    target = (root / path).resolve()
    if not target.is_relative_to(root.resolve()):
        raise ValueError(f"ingredient path escapes its root: {name}")
    return target


def ingredient_label(folder, ing):
    path = ingredient_path(folder, ing)
    return str(path.relative_to(Path.cwd().resolve()))


def attempt_rows(shot):
    return shot.get("attempts", [])


def video_attempts(shot):
    return sum(a.get("kind", "video") in ("video", "extend") for a in attempt_rows(shot))


def cost(episode):
    return sum(a["credits"] for s in episode.get("shots", []) for a in attempt_rows(s))


def cap(ser, ep):
    return ep.get("credit_cap", production(ser)["episode_credit_cap"])


def budget_info(ser, ep):
    config = production(ser)
    video = [s for s in ep.get("shots", []) if route(s) == "video"]
    known = [s.get("credits_per_attempt", config["credits_per_attempt"]) for s in video]
    max_attempts = config["max_attempts"]
    # Estimate remaining first attempts separately from maximum remaining attempts.
    remaining = [max(0, max_attempts - video_attempts(s)) if not (s.get("status") == "done" and s.get("approved_take")) else 0 for s in video]
    first = [1 if r and not video_attempts(s) else 0 for s, r in zip(video, remaining)]
    return {"video_shots": len(video), "attempts": sum(len(attempt_rows(s)) for s in ep.get("shots", [])),
            "actual_credits": cost(ep), "episode_cap": cap(ser, ep),
            "planned_first_attempt_credits": sum(n * c for n, c in zip(first, known)) if all(valid_number(c) for c in known) else None,
            "remaining_attempt_ceiling_credits": sum(n * c for n, c in zip(remaining, known)) if all(valid_number(c) for c in known) else None}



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


def episode_dirs():
    root = Path("episodes")
    return sorted(p for p in root.iterdir() if (p / "episode.json").exists()) if root.exists() else []


def find_episode(key):
    hits = [d for d in episode_dirs() if d.name == key or d.name.split("-")[0] == key.zfill(3)]
    if len(hits) != 1:
        die(f"{'no' if not hits else 'more than one'} episode matches '{key}'")
    return hits[0]


def words(text):
    return re.findall(r"[^\W_]+(?:['’][^\W_]+)*", text)


def first_sentence(text):
    return re.split(r"(?<=[.!?])\s", text.strip(), maxsplit=1)[0]


def ingredient_map(ep):
    return {i.get("id"): i for i in ep.get("ingredients", [])}


def sentence(text):
    text = text.strip()
    if not text:
        return ""
    text = text[0].upper() + text[1:]
    return text if text[-1] in ".!?" else text + "."


def shot_prompt(ser, ep, shot):
    host = ser.get("host", {})
    parts = [ser["style"], f"Palette: {ser['palette']}", shot.get("camera", ""), shot.get("action", ""),
             f"Setting: {shot['setting']}" if shot.get("setting") else ""]
    if host.get("ingredient_id") in shot.get("ingredients", []):
        parts.append(f"The host is {host['description']}")
    if shot.get("sound"):
        parts.append(f"Sound effects: {shot['sound']}")
    parts.append(ser.get("always_end_prompts_with", ""))
    return " ".join(sentence(p) for p in parts if p.strip())


def image_prompt(ser, ing):
    text = ing.get("image_prompt", "").replace("{host}", ser.get("host", {}).get("description", ""))
    return " ".join(sentence(p) for p in [ser["style"], f"Palette: {ser['palette']}", text, "No text, no logos"])


def timings(ser, ep, total=None):
    """Start and end of each shot, by share of spoken words."""
    counts = [max(1, len(words(s.get("narration", "")))) for s in ep["shots"]]
    total = total or sum(counts) / ser["words_per_second"]
    out, t = [], 0.0
    for c in counts:
        d = total * c / sum(counts)
        out.append((t, t + d))
        t += d
    return out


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

    config = production(ser)
    for key in ("credits_per_attempt", "episode_credit_cap", "batch_credit_cap"):
        if config[key] is not None and not valid_number(config[key]):
            E(f"production.{key} must be nonnegative or null")
    if not isinstance(config["max_attempts"], int) or isinstance(config["max_attempts"], bool) or config["max_attempts"] < 1:
        E("production.max_attempts must be a positive integer")
    if not isinstance(config["hero_shots"], int) or isinstance(config["hero_shots"], bool) or config["hero_shots"] < 0:
        E("production.hero_shots must be a nonnegative integer")
    if cap(ser, ep) is not None and not valid_number(cap(ser, ep)):
        E("episode credit cap must be nonnegative or null")
    ings = ingredient_map(ep)
    if len(ings) != len(ep.get("ingredients", [])):
        E("ingredient IDs must be unique")
    for i in ep.get("ingredients", []):
        if not i.get("image_prompt") or not i.get("file"):
            E(f"ingredient '{i.get('id')}' needs an image_prompt and a file")
        try:
            ingredient_path(folder, i)
        except (ValueError, TypeError) as exc:
            E(str(exc))

    shots = ep.get("shots", [])
    if not shots:
        E("no shots yet")
        return errors, warnings, 0.0
    lo, hi = ser["shots_per_episode"]
    if not lo <= len(shots) <= hi:
        W(f"{len(shots)} shots; the series aims for {lo}-{hi}")
    if [s.get("n") for s in shots] != list(range(1, len(shots) + 1)):
        E("shot numbers must run 1, 2, 3 with no gaps")

    n_video = sum(route(s) == "video" for s in shots)
    if isinstance(config["hero_shots"], int) and n_video > config["hero_shots"]:
        W(f"{n_video} video shots; the hybrid target is {config['hero_shots']}. Consider stills or diagrams.")
    wps, used = ser["words_per_second"], set()
    for s, (a, b) in zip(shots, timings(ser, ep)):
        tag = f"shot {s.get('n')}"
        if route(s) not in ROUTES:
            E(f"{tag}: invalid route '{route(s)}'; choose {', '.join(ROUTES)}")
        if s.get("credits_per_attempt") is not None and not valid_number(s["credits_per_attempt"]):
            E(f"{tag}: credits_per_attempt must be nonnegative or null")
        if any(not isinstance(a, dict) or not valid_number(a.get("credits")) for a in attempt_rows(s)):
            E(f"{tag}: attempt records must have nonnegative credits")
        if s.get("status") == "done":
            take = s.get("approved_take")
            if not take:
                W(f"{tag}: legacy done status; approve a specific take before export")
            else:
                path = Path(take)
                if take not in s.get("takes", []) or path.is_absolute() or ".." in path.parts or not (folder / path).is_file():
                    E(f"{tag}: approved take is missing or invalid")
                else:
                    metadata = (folder / path).with_suffix(".json")
                    if metadata.exists() and load(metadata).get("route") != route(s):
                        E(f"{tag}: approved take belongs to a different route; clear it and review the replacement")
        for field in ("narration", "camera", "action", "setting"):
            if not str(s.get(field, "")).strip():
                E(f"{tag}: {field} is empty")
        for i in s.get("ingredients", []):
            if i not in ings:
                E(f"{tag}: ingredient '{i}' is not defined")
        if route(s) == "video" and len(s.get("ingredients", [])) > MAX_INGREDIENTS:
            E(f"{tag}: {len(s['ingredients'])} ingredients; Flow takes up to {MAX_INGREDIENTS}")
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
        clip = s.get("clip_seconds", 8)
        if route(s) == "video" and (not valid_number(clip) or clip <= 0):
            E(f"{tag}: clip_seconds must be positive")
        elif route(s) == "video" and b - a > clip:
            E(f"{tag}: narration runs {b - a:.1f}s but the clip is {clip}s. Split the shot or trim the line")

    for cid, c in claims.items():
        if cid not in used and c.get("status") != "cut":
            W(f"claim {cid} is not used by any shot")

    # Names of real people must stay out of anything sent to the image or video model.
    prompts = [(f"shot {s.get('n')}", shot_prompt(ser, ep, s)) for s in shots]
    prompts += [(f"ingredient '{i.get('id')}'", image_prompt(ser, i)) for i in ep.get("ingredients", [])]
    for person in ep.get("real_people", []):
        surname = person.split()[-1] if person.split() else ""
        for where, text in prompts:
            # Surname is case-sensitive, so that "Way" does not match "a long way".
            if person and (re.search(rf"\b{re.escape(person)}\b", text, re.I)
                           or re.search(rf"\b{re.escape(surname)}\b", text)):
                E(f"{where}: prompt contains the real name '{person}'")

    hook = len(words(first_sentence(shots[0].get("narration", "")))) / wps
    if hook > HOOK_SECONDS:
        W(f"first sentence takes about {hook:.1f}s; aim for 2 and stay under {HOOK_SECONDS:.0f}")
    total = timings(ser, ep)[-1][1]
    lo, hi = ser["runtime_seconds"]
    if not lo <= total <= hi:
        W(f"runtime is about {total:.0f}s; the series aims for {lo}-{hi}s")

    earlier = [load(d / "episode.json") for d in episode_dirs() if d.name < folder.name]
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

def stamp(t):
    ms = max(0, round(t * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def caption_chunks(text, size=5):
    """Short caption lines that break at punctuation where they can."""
    chunks, cur = [], []
    for tok in text.split():
        cur.append(tok)
        if len(cur) >= size or tok[-1] in ".?!:" or (tok[-1] == "," and len(cur) >= 3):
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)
    merged = []
    for c in chunks:  # avoid a lone word flashing past, unless it is its own sentence
        if merged and len(c) == 1 and merged[-1][-1][-1] not in ".?!:":
            merged[-1] += c
        else:
            merged.append(c)
    return [" ".join(c) for c in merged]


def captions(ep, times):
    out, k = [], 1
    for s, (a, b) in zip(ep["shots"], times):
        chunks = caption_chunks(s["narration"])
        counts = [max(1, len(words(c))) for c in chunks]
        t = a
        for text, c in zip(chunks, counts):
            d = (b - a) * c / sum(counts)
            out.append(f"{k}\n{stamp(t)} --> {stamp(t + d)}\n{text}\n")
            t, k = t + d, k + 1
    return "\n".join(out)


def audio_seconds(path):
    if not Path(path).exists():
        die(f"{path} not found")
    if not shutil.which("ffprobe"):
        die("ffprobe is not installed. Pass the length instead: --seconds 51.2")
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                        "default=nw=1:nk=1", str(path)], capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        die(f"could not read the length of {path}")


def build(ser, ep, folder, total=None):
    times = timings(ser, ep, total)
    ings = ingredient_map(ep)

    md = [f"# {ep['title']}: Flow prompts", "",
          f"Portrait {ser['aspect_ratio']}. Make missing reference images first; attach approved files in Flow.", "",
          "Paths are relative to the series root. Do not regenerate a locked shared asset.", "", "## Reference images", ""]
    for i in ep.get("ingredients", []):
        label = ingredient_label(folder, i)
        md += [f"### {i['id']} ({i.get('kind', 'reference')})", f"Use or save as `{label}`", "",
               "Reuse if it exists; get approval before generating shots.", "", "```text", image_prompt(ser, i), "```", ""]
    md += ["## Video shots only", ""]
    visual = [f"# {ep['title']}: all visual routes", ""]
    with open(folder / "flow-queue.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["shot", "status", "reference_files", "generate_seconds", "cut_seconds", "attempts", "prompt"])
        for sh, (a, b) in zip(ep["shots"], times):
            refs = [ingredient_label(folder, ings[i]) for i in sh.get("ingredients", [])]
            attach = ", ".join(f"`{r}`" for r in refs) or "none"
            prompt = shot_prompt(ser, ep, sh)
            r = route(sh)
            visual += [f"### Shot {sh['n']:02} — {r}", f"> {sh['narration']}", "",
                       f"- References: {attach}", f"- Timeline: {a:.1f}s – {b:.1f}s", f"- Visual brief: {prompt}", ""]
            if r == "video":
                md += [f"### Shot {sh['n']:02}", f"> {sh['narration']}", "",
                       f"- Attach: {attach}", f"- Generate {sh.get('clip_seconds', 8)}s if supported; trim to {b - a:.1f}s",
                       "- Run ready before spending credits; skip an approved take.", "",
                       "```text", prompt, "```", ""]
                w.writerow([sh["n"], sh.get("status", "todo"), "; ".join(refs), sh.get("clip_seconds", 8),
                            f"{b-a:.1f}", video_attempts(sh), prompt])
            elif r == "still":
                visual += ["Generate one still image, then animate framing in the editor; do not request video.", ""]
            elif r in ("diagram", "controlled-3d"):
                visual += ["Build a deterministic, evidence-checked visual; add readable labels in the editor.", ""]
            else:
                visual += ["Use only rights-cleared archival material and record its provenance.", ""]
    (folder / "flow-prompts.md").write_text("\n".join(md), encoding="utf-8")
    (folder / "visual-plan.md").write_text("\n".join(visual), encoding="utf-8")

    (folder / "narration.txt").write_text(
        "\n\n".join(s["narration"] for s in ep["shots"]) + "\n", encoding="utf-8")
    (folder / "captions.srt").write_text(captions(ep, times), encoding="utf-8")

    with open(folder / "edit-sheet.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["shot", "start_s", "cut_length_s", "clip", "status", "route", "narration", "camera", "action"])
        for s, (a, b) in zip(ep["shots"], times):
            clip = s.get("approved_take", "") if s.get("status") == "done" else ""
            w.writerow([s["n"], f"{a:.1f}", f"{b - a:.1f}", clip, s.get("status", "todo"), route(s),
                        s["narration"], s["camera"], s["action"]])

    seen, src = set(), [f"Sources for \"{ep['title']}\"", ""]
    for c in ep["claims"]:
        for x in c.get("sources", []) if c["status"] != "cut" else []:
            if x["url"] not in seen:
                seen.add(x["url"])
                src.append(f"- {x['title']}: {x['url']}")
    (folder / "sources.md").write_text("\n".join(src) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- commands

def cmd_init(a):
    root = Path(a.dir)
    if (root / "series.json").exists():
        die(f"{root}/series.json already exists")
    (root / "episodes").mkdir(parents=True, exist_ok=True)
    (root / "shared-ingredients").mkdir(exist_ok=True)
    shutil.copy(SKILL / "assets/series.template.json", root / "series.json")
    print(f"created {root}/series.json. Set the host, style and voice before the first episode")


def cmd_bible(a):
    s = series()
    h = s["host"]
    Path("bible.md").write_text(f"""# {s['name']}: series bible

**Style:** {s['style']}
**Palette:** {s['palette']}
**Host:** {h['name']}, {h['description']}
**Narrator:** {s['voice']}
**Length:** {s['runtime_seconds'][0]}-{s['runtime_seconds'][1]} seconds, {s['shots_per_episode'][0]}-{s['shots_per_episode'][1]} shots, {s['aspect_ratio']}

## Rules
- Repeat the host description word for word in every prompt that shows the host.
- Reuse the approved, versioned host sheet; revise to a new path and approve it before use.
- Prefer three hero video shots and use stills, diagrams or controlled 3D for the rest.
- No real person's name or likeness in image or video prompts. No logos or borrowed characters.
- Every fact in the narration has a source. When sources conflict, say so or word around it.
- Do not use the same story structure twice in a row.
- End prompts with: {s['always_end_prompts_with']}
""", encoding="utf-8")
    print("wrote bible.md")


def cmd_new(a):
    ser = series()
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", a.slug):
        die("use lowercase letters, digits and hyphens for the short name, e.g. dry-pools")
    nums = [int(d.name.split("-")[0]) for d in episode_dirs() if d.name.split("-")[0].isdigit()]
    eid = f"{max(nums, default=0) + 1:03}-{a.slug}"
    folder = Path("episodes") / eid
    for sub in ("ingredients", "clips"):
        (folder / sub).mkdir(parents=True)
    host = ser["host"]["ingredient_id"]
    save(folder / "episode.json", {
        "id": eid, "title": a.title, "format": a.format, "hook_pattern": "", "status": "research",
        "script_approved": False, "batch_id": "", "real_people": [],
        "claims": [{"id": "c1", "text": "", "status": "", "note": "", "sources": [{"title": "", "url": ""}]}],
        "ingredients": [{"id": host, "kind": "character", "file": f"ingredients/{host}.png",
                         "shared_file": f"shared-ingredients/{host}_v1.png", "approved": False,
                         "image_prompt": "Full-body reference of {host}, standing, three-quarter view, "
                                         "plain cream background, even light"}],
        "shots": [{"n": 1, "narration": "", "claims": [], "ingredients": [host], "route": "video", "clip_seconds": 8,
                   "camera": "", "action": "", "setting": "", "sound": "", "status": "todo", "takes": []}]})
    print(f"created {folder}/episode.json")


def cmd_check(a):
    d = find_episode(a.ep)
    sys.exit(1 if report(series(), load(d / "episode.json"), d) else 0)


def cmd_build(a):
    d, ser = find_episode(a.ep), series()
    ep = load(d / "episode.json")
    if report(ser, ep, d):
        sys.exit("nothing built. Fix the errors first")
    total = audio_seconds(a.audio) if a.audio else a.seconds
    if total is not None and (not valid_number(total) or total <= 0):
        die("length must be more than zero")
    build(ser, ep, d, total)
    print(f"built files in {d} ({'timed to ' + format(total, '.1f') + 's of audio' if total else 'estimated timing'})")
    if total:
        for s, (x, y) in zip(ep["shots"], timings(ser, ep, total)):
            if route(s) == "video" and y - x > s.get("clip_seconds", 8):
                print(f"  warning  shot {s['n']} needs {y - x:.1f}s but its clip is {s.get('clip_seconds', 8)}s")


def get_shot(ep, n):
    for s in ep["shots"]:
        if s["n"] == n:
            return s
    die(f"no shot {n}")


def cmd_prompt(a):
    ep = load(find_episode(a.ep) / "episode.json")
    print(shot_prompt(series(), ep, get_shot(ep, a.n)))


def cmd_file(a):
    d, src = find_episode(a.ep), Path(a.clip).expanduser()
    if not src.is_file():
        die(f"{src} not found")
    ep = load(d / "episode.json")
    shot = get_shot(ep, a.n)
    if src.suffix.lower() not in (".mp4", ".mov", ".webm", ".png", ".jpg", ".jpeg", ".webp"):
        die("use an image or video file")
    (d / "clips").mkdir(exist_ok=True)
    take = 1 + max((int(m[1]) for p in (d / "clips").iterdir()
                    if (m := re.match(rf"shot{a.n:02}_take(\d+)\.", p.name))), default=0)
    name = f"shot{a.n:02}_take{take}"
    target = f"clips/{name}{src.suffix.lower()}"
    prompt = Path(a.prompt_file).read_text(encoding="utf-8") if a.prompt_file else shot_prompt(series(), ep, shot)
    shutil.copy2(src, d / target)
    (d / "clips" / f"{name}.txt").write_text(prompt + "\n", encoding="utf-8")
    save(d / "clips" / f"{name}.json", {"route": route(shot), "file": target})
    shot.setdefault("takes", []).append(target)
    if shot.get("status") != "done":
        shot["status"] = "review"
    save(d / "episode.json", ep)
    print(f"filed {target}; review it, then run approve {a.ep} {a.n} {len(shot['takes'])}")


def cmd_approve(a):
    d = find_episode(a.ep)
    ep = load(d / "episode.json")
    shot = get_shot(ep, a.n)
    takes = shot.get("takes", [])
    if not 1 <= a.take <= len(takes):
        die("take number is the 1-based index in the shot's takes list")
    selected = takes[a.take - 1]
    path = Path(selected)
    if path.is_absolute() or ".." in path.parts or not (d / path).is_file():
        die("selected take does not exist in the episode")
    metadata = (d / path).with_suffix(".json")
    if metadata.exists() and load(metadata).get("route") != route(shot):
        die("selected take belongs to a different production route")
    shot["approved_take"] = selected
    shot["status"] = "done"
    save(d / "episode.json", ep)
    print(f"approved {selected}; rebuild the edit sheet")


def cmd_budget(a):
    ep = load(find_episode(a.ep) / "episode.json")
    print(json.dumps(budget_info(series(), ep), indent=2))


def cmd_ready(a):
    d, ser = find_episode(a.ep), series()
    ep = load(d / "episode.json")
    shot = get_shot(ep, a.n)
    if report(ser, ep, d):
        die("fix manifest errors first")
    if not ser.get("approved") or not ep.get("script_approved"):
        die("approve the series bible and script before spending credits")
    if route(shot) != "video":
        die("this is not a video shot; follow visual-plan.md")
    if shot.get("status") == "done" and shot.get("approved_take"):
        die("shot already approved; skip it")
    if not valid_number(a.next_credits):
        die("next credits must be a finite nonnegative amount")
    config = production(ser)
    if video_attempts(shot) >= config["max_attempts"]:
        die("attempt limit reached; use a still/diagram/controlled-3d fallback or get producer approval to change the limit")
    ingredients = ingredient_map(ep)
    for i in shot.get("ingredients", []):
        ing = ingredients[i]
        if not ing.get("approved") or not ingredient_path(d, ing).is_file():
            die(f"ingredient {i} must be approved and exist")
    ceiling = cap(ser, ep)
    if ceiling is not None and cost(ep) + a.next_credits > ceiling:
        die("next attempt would exceed episode credit cap")
    batch = ep.get("batch_id")
    batch_cap = config["batch_credit_cap"]
    if batch_cap is not None:
        if not batch:
            die("set batch_id before spending against a batch cap")
        batch_cost = sum(cost(other) for other in (load(p / "episode.json") for p in episode_dirs())
                         if other.get("batch_id") == batch)
        if batch_cost + a.next_credits > batch_cap:
            die("next attempt would exceed batch credit cap")
    print("preflight passed; manually generate one shot using the current Flow quote, then log the actual attempt")


def cmd_attempt(a):
    d = find_episode(a.ep)
    ep = load(d / "episode.json")
    shot = get_shot(ep, a.n)
    if not valid_number(a.credits) or not valid_number(a.seconds):
        die("credits and seconds must be finite and nonnegative")
    # Always log actual charges, even if they exceed the planning cap.
    shot.setdefault("attempts", []).append({"kind": a.kind, "model": a.model, "resolution": a.resolution,
        "seconds": a.seconds, "credits": a.credits, "outcome": a.outcome, "note": a.note})
    save(d / "episode.json", ep)
    print(json.dumps(budget_info(series(), ep), indent=2))


def cmd_status(a):
    ser, rows = series(), []
    for d in episode_dirs():
        e = load(d / "episode.json")
        shots = e.get("shots", [])
        rows.append({"episode": e["id"], "title": e["title"], "format": e["format"], "status": e["status"],
                     "clips": f"{sum(s.get('status') == 'done' and bool(s.get('approved_take')) for s in shots)} of {len(shots)}",
                     "seconds": round(timings(ser, e)[-1][1]) if shots else 0,
                     "video_shots": sum(route(s) == "video" for s in shots),
                     "actual_credits": cost(e), "batch_id": e.get("batch_id", ""),
                     "sources": len({x["url"] for c in e["claims"] for x in c.get("sources", []) if x.get("url")})})
    if not rows:
        print("no episodes yet")
        return
    with open("episodes.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, rows[0].keys())
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        print(f"{r['episode']:<28} {r['format']:<20} {r['status']:<10} clips {r['clips']:<8} ~{r['seconds']}s")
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
    add("init", cmd_init, (["dir"], {}))
    add("bible", cmd_bible)
    add("new", cmd_new, (["slug"], {}), (["--format"], {"required": True, "choices": FORMATS}),
        (["--title"], {"required": True}))
    add("check", cmd_check, ep)
    q = add("build", cmd_build, ep)
    g = q.add_mutually_exclusive_group()
    g.add_argument("--audio")
    g.add_argument("--seconds", type=float)
    add("prompt", cmd_prompt, ep, n)
    add("file", cmd_file, ep, n, (["clip"], {}), (["--prompt-file"], {}))
    add("approve", cmd_approve, ep, n, (["take"], {"type": int}))
    add("budget", cmd_budget, ep)
    add("ready", cmd_ready, ep, n, (["--next-credits"], {"required": True, "type": float}))
    add("attempt", cmd_attempt, ep, n,
        (["--credits"], {"required": True, "type": float}),
        (["--kind"], {"choices": ["video", "extend", "image", "reference", "upscale"], "default": "video"}),
        (["--model"], {"required": True}),
        (["--resolution"], {"required": True}),
        (["--seconds"], {"required": True, "type": float}),
        (["--outcome"], {"required": True, "choices": ["usable", "rejected", "error"]}),
        (["--note"], {"default": ""}))
    add("status", cmd_status)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
