"""Provider routing is separate from the episode and deterministic renderer.

Configuration describes handoffs only; this module never invokes a provider or
stores a credential. Explicit provider choices are not automatic fallbacks.
"""
import json
from pathlib import Path

ROLES = {
    "research": ("topic brief and series bible", "episode.json claims and source ledger", "open and inspect sources"),
    "fact_check": ("proposed claims and source ledger", "corrected claim wording and verdicts", "independent evidence; producer approval"),
    "scripting": ("verified claims and series bible", "episode.json narration, beats and visual intent", "script approval"),
    "illustration": ("asset-briefs.md and approved references", "versioned original PNG/SVG or user-supplied assets", "visual, provenance and rights review"),
    "narration": ("narration.txt and approved voice direction", "one recording per shot: 01.wav, 02.wav and so on", "authorized voice and transcript review"),
    "sound": ("approved shot timing and sound brief", "cues in scenes.js, or separate original or rights-cleared WAV stems", "rights and listening review"),
    "animation_authoring": ("render-plan.json, visual-plan.md and reference assets", "scenes.js, a scene template, or takes to file", "mechanical and visual review"),
    "quality_review": ("approved claims, selected media, captions and final candidate", "QC notes and approve/reject decision", "human final approval"),
}
MODES = ("host", "manual", "local")


def read_profile(root, template):
    path = Path(root) / "providers.json"
    try:
        profile = json.loads((path if path.exists() else Path(template)).read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ValueError(f"invalid provider profile: {exc}") from exc
    if not isinstance(profile, dict) or set(profile) != {"schema_version", "roles"} or type(profile["schema_version"]) is not int or profile["schema_version"] != 1:
        raise ValueError("providers.json needs schema_version 1 and roles only")
    roles = profile["roles"]
    if not isinstance(roles, dict) or set(roles) != set(ROLES):
        raise ValueError("provider profile must declare these roles: " + ", ".join(ROLES))
    for role, selection in roles.items():
        if not isinstance(selection, dict) or set(selection) != {"mode", "provider", "model"}:
            raise ValueError(f"{role}: expected mode, provider and model (no credentials)")
        if selection["mode"] not in MODES:
            raise ValueError(f"{role}: mode must be one of {', '.join(MODES)}")
        for k in ("provider", "model"):
            value = selection[k]
            if value is not None and (not isinstance(value, str) or not value.strip() or len(value) > 120 or "\n" in value or "\r" in value):
                raise ValueError(f"{role}.{k}: use null or a short descriptive label")
    return profile


def handoff_plan(profile, episode_id):
    return {
        "schema_version": 1,
        "episode": episode_id,
        "execution": "handoff_only",
        "roles": [
            {"role": role, "selection": profile["roles"][role],
             "input": contract[0], "output": contract[1], "approval": contract[2]}
            for role, contract in ROLES.items()
        ],
        "note": "No provider is invoked by this file. Use the selected capability if available; stop on a missing explicit choice. Local rendering does not depend on this profile.",
    }
