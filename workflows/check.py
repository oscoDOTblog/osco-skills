"""Check workflow IDs, catalog dependencies and rendered guide text. Run with Python 3.9+."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
skills = {p.parent.name for p in (root / "skills").rglob("SKILL.md")}
names = set()
for path in sorted((root / "workflows").glob("*/workflow.json")):
    doc = json.loads(path.read_text(encoding="utf-8"))
    guide = path.with_name("WORKFLOW.md").read_text(encoding="utf-8")
    if doc["id"] != path.parent.name or not guide.startswith("# " + doc["title"] + "\n"):
        raise ValueError(f"Workflow identity mismatch in {path}")
    if not doc["steps"]:
        raise ValueError(f"No steps in {path}")
    ordered = []
    for step in doc["steps"]:
        if not step["skills"] or set(step["skills"]) - skills:
            raise ValueError(f"Check skill names in {path} / {step['title']}")
        ordered.extend(step["skills"])
        # A check is one text, or a list with one rule per line.
        rules = step["acceptance"]
        check = "**Check** — " + rules if isinstance(rules, str) else "**Check**\n\n" + "".join(f"- {r}\n" for r in rules)
        for phrase in ("## " + step["title"] + "\n", check):
            _, match, guide = guide.partition(phrase)
            if not match:
                raise ValueError(f"Guide is missing or reorders {phrase!r} in {path}")
    if "--skill " + " ".join(dict.fromkeys(ordered)) + "\n" not in guide:
        raise ValueError(f"Update the install command for {path}")
    names.add(doc["id"])
guides = {p.parent.name for p in (root / "workflows").glob("*/WORKFLOW.md")}
if not names or names != guides:
    raise ValueError("Each workflow needs a guide and manifest")
print(f"Checked {len(names)} workflows against {len(skills)} skill folders")
