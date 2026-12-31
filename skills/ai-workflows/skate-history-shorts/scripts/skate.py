#!/usr/bin/env python3
"""Paperwork for skate history shorts. Standard library only.

  init DIR                      start a series folder
  bible                         write bible.md from series.json
  new SLUG --format F --title T start an episode
  example                       add the finished pool-skating episode to look at
  check EP                      validate script, claims, visuals and pacing
  build EP [--seconds N]        write storyboard, narration, captions, edit sheet, sources
  status                        list episodes and write episodes.csv

Run from the series folder. EP is an episode number (001) or folder name.
film.py records the voice and draws the film.
"""
import argparse
import csv
import json
import math
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urlparse

SKILL = Path(__file__).resolve().parent.parent
FORMATS = ["impossible-attempt", "origin-story", "myth-check",
           "business-twist", "spot-biography", "then-vs-now"]
CLAIM_STATUS = ["verified", "attributed", "disputed", "cut"]
ROUTES = ("animation", "still", "diagram", "controlled-3d", "archive")
HOOK_SECONDS = 3.0
MAX_SHOT_SECONDS = 10.0


def route(shot):
    # "video" meant a clip from a video generator. Those shots are animated here now.
    r = shot.get("route", "animation")
    return "animation" if r == "video" else r


def styles():
    """Style names: the skill's own, plus any in the series folder's styles/."""
    return sorted({p.stem for d in (SKILL / "film/styles", Path("styles")) if d.is_dir() for p in d.glob("*.js")})


def style_of(ser, ep):
    return ep.get("style") or ser.get("style")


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
            E(f"{tag}: invalid route '{route(s)}'; choose {', '.join(ROUTES)}")
        if s.get("route") == "video":
            W(f"{tag}: route 'video' is no longer used. It is treated as 'animation'")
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

    # Real people can be named in the narration, but are never drawn.
    visuals = [(f"shot {s.get('n')}", " ".join(str(s.get(k, "")) for k in ("camera", "action", "setting"))) for s in shots]
    for person in ep.get("real_people", []):
        surname = person.split()[-1] if person.split() else ""
        for where, text in visuals:
            # Surname is case-sensitive, so that "Way" does not match "a long way".
            if person and (re.search(rf"\b{re.escape(person)}\b", text, re.I)
                           or re.search(rf"\b{re.escape(surname)}\b", text)):
                E(f"{where}: the picture description contains the real name '{person}'")

    hook = len(words(first_sentence(shots[0].get("narration", "")))) / wps
    if hook > HOOK_SECONDS:
        W(f"first sentence takes about {hook:.1f}s; aim for 2 and stay under {HOOK_SECONDS:.0f}")
    total = shot_estimates(ser, ep)[-1][1]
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

def build(ser, ep, folder, total=None):
    timing = make_timing(ser, ep, total=total) if total else load_timing(ser, ep, folder)
    save(folder / "timing.json", timing)
    (folder / "captions.srt").write_text(srt(timing), encoding="utf-8")
    (folder / "narration.txt").write_text("\n\n".join(s["narration"] for s in ep["shots"]) + "\n", encoding="utf-8")
    look = style_of(ser, ep)

    md = [f"# {ep['title']}: storyboard", "", f"Style: {look}. {'Timed to the voice.' if timing.get('measured') else 'Estimated timing.'}", ""]
    with open(folder / "edit-sheet.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["shot", "start_s", "length_s", "clip", "route", "narration", "camera", "action"])
        for s, m in zip(ep["shots"], timing["shots"]):
            a, b = m["start"], m["end"]
            clip = f"renders/{look}/shots/shot{s['n']:02}.mp4"
            w.writerow([s["n"], f"{a:.2f}", f"{b - a:.2f}", clip if (folder / clip).exists() else "", route(s),
                        s["narration"], s["camera"], s["action"]])
            md += [f"### Shot {s['n']:02}: {route(s)}, {b - a:.1f}s", f"> {s['narration']}", "", f"- Camera: {s['camera']}",
                   f"- Action: {s['action']}", f"- Setting: {s['setting']}", f"- Sound: {s.get('sound') or 'none'}"]
            md += [f"- Media credit: {s['media_credit']}"] if s.get("media_credit") else []
            md += [""]
    (folder / "storyboard.md").write_text("\n".join(md), encoding="utf-8")

    seen, src = set(), [f"Sources for \"{ep['title']}\"", ""]
    for c in ep["claims"]:
        for x in c.get("sources", []) if c["status"] != "cut" else []:
            if x["url"] not in seen:
                seen.add(x["url"])
                src.append(f"- {x['title']}: {x['url']}")
    (folder / "sources.md").write_text("\n".join(src) + "\n", encoding="utf-8")
    return timing


# ---------------------------------------------------------------- commands

def cmd_init(a):
    root = Path(a.dir)
    if (root / "series.json").exists():
        die(f"{root}/series.json already exists")
    for d in ("episodes", "styles"):
        (root / d).mkdir(parents=True, exist_ok=True)
    shutil.copy(SKILL / "assets/series.template.json", root / "series.json")
    shutil.copy(SKILL / "assets/cast.js", root / "cast.js")
    print(f"created {root}/series.json and {root}/cast.js. Settle the host, style and voice before the first episode")


def cmd_bible(a):
    s = series()
    h = s["host"]
    Path("bible.md").write_text(f"""# {s['name']}: series bible

**Style:** {s['style']} (others: {', '.join(x for x in styles() if x != s['style'])})
**Host:** {h['name']}, {h['description']}
**Narrator:** {s['voice']}
**Length:** {s['runtime_seconds'][0]}-{s['runtime_seconds'][1]} seconds, {s['shots_per_episode'][0]}-{s['shots_per_episode'][1]} shots, 9:16

## Rules
- The host is always drawn by the same code in cast.js, whatever the style.
- Real people can be named, but are never drawn. No logos or borrowed characters.
- Every fact in the narration has a source. When sources conflict, say so or word around it.
- Do not use the same story structure twice in a row.
- Label historical scenes as illustrated reconstructions.
""", encoding="utf-8")
    print("wrote bible.md")


def next_folder(slug):
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
        die("use lowercase letters, digits and hyphens for the short name, e.g. dry-pools")
    nums = [int(d.name.split("-")[0]) for d in episode_dirs() if d.name.split("-")[0].isdigit()]
    folder = Path("episodes") / f"{max(nums, default=0) + 1:03}-{slug}"
    (folder / "media").mkdir(parents=True)
    return folder


SCENES = """// One scene per shot. See references/animation-guide.md in the skill, and its assets/example/scenes.js.
// A shot without a scene shows its brief on a card, so the film can be watched from the start.
// scene(1,(t,g)=>{sky(C.lorange,C.cream);at(540,1300,0,1,()=>dewey({arm:.4}))})
// cue(SH[0].start+.1,'paper',{gain:.4})
"""


def cmd_new(a):
    series()
    folder = next_folder(a.slug)
    save(folder / "episode.json", {
        "id": folder.name, "title": a.title, "format": a.format, "hook_pattern": "", "status": "research",
        "script_approved": False, "style": None, "real_people": [], "show_as": {},
        "claims": [{"id": "c1", "text": "", "status": "", "note": "", "sources": [{"title": "", "url": ""}]}],
        "shots": [{"n": 1, "route": "animation", "narration": "", "claims": [], "camera": "", "action": "",
                   "setting": "", "sound": ""}]})
    (folder / "scenes.js").write_text(SCENES, encoding="utf-8")
    print(f"created {folder}/episode.json and scenes.js")


def cmd_example(a):
    series()
    folder = next_folder("dry-pools")
    for name in ("episode.json", "scenes.js"):
        shutil.copy(SKILL / "assets/example" / name, folder / name)
    ep = load(folder / "episode.json")
    save(folder / "episode.json", {**ep, "id": folder.name})
    print(f"created {folder}. Try: film.py styles {folder.name[:3]}")


def cmd_check(a):
    d = find_episode(a.ep)
    sys.exit(1 if report(series(), load(d / "episode.json"), d) else 0)


def cmd_build(a):
    d, ser = find_episode(a.ep), series()
    ep = load(d / "episode.json")
    if report(ser, ep, d):
        sys.exit("nothing built. Fix the errors first")
    if a.seconds is not None and not (math.isfinite(a.seconds) and a.seconds > 0):
        die("length must be more than zero")
    t = build(ser, ep, d, a.seconds)
    print(f"built files in {d} ({t['total']:.1f}s, {'timed to the voice' if t.get('measured') else 'estimated timing'})")


def cmd_status(a):
    ser, rows = series(), []
    for d in episode_dirs():
        e = load(d / "episode.json")
        done = sorted(p.parent.name for p in d.glob("renders/*/final.mp4"))
        rows.append({"episode": e["id"], "title": e["title"], "format": e["format"], "status": e["status"],
                     "script_approved": "yes" if e.get("script_approved") else "no", "style": style_of(ser, e),
                     "rendered": " ".join(done), "seconds": round(shot_estimates(ser, e)[-1][1]) if e.get("shots") else 0,
                     "sources": len({x["url"] for c in e["claims"] for x in c.get("sources", []) if x.get("url")})})
    if not rows:
        print("no episodes yet")
        return
    with open("episodes.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, rows[0].keys())
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        print(f"{r['episode']:<24} {r['format']:<19} {r['status']:<10} script approved: {r['script_approved']:<4} "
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

    ep = (["ep"], {})
    add("init", cmd_init, (["dir"], {}))
    add("bible", cmd_bible)
    add("new", cmd_new, (["slug"], {}), (["--format"], {"required": True, "choices": FORMATS}),
        (["--title"], {"required": True}))
    add("example", cmd_example)
    add("check", cmd_check, ep)
    add("build", cmd_build, ep, (["--seconds"], {"type": float}))
    add("status", cmd_status)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
