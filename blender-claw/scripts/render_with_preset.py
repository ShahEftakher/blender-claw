"""Render the active scene using a named preset from render_presets.py.

Inputs (BLENDER_CLAW_PARAMS env var, JSON):
    preset:  str  -- one of preview/draft/final/hero  (required)
    output:  str  -- output path; default <BLENDER_CLAW_ROOT>/renders/<preset>_<frame>.png
    project: str  -- optional .blend file to open before rendering. Must live
                     under BLENDER_CLAW_ROOT (the bridge enforces this too).

Returns JSON: {"ok": bool, "path": str, "duration_s": float, "preset": str}
"""

import json
import os
import sys
import time
from pathlib import Path

import bpy

# render_presets.py lives next to this file; make sure Blender can import it.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_presets import apply_preset, PRESETS  # noqa: E402


def _params() -> dict:
    raw = os.environ.get("BLENDER_CLAW_PARAMS", "{}")
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {}


def _root() -> Path:
    root = os.environ.get("BLENDER_CLAW_ROOT")
    if root:
        return Path(root)
    return Path(__file__).resolve().parent.parent


def _resolve_output(params: dict, preset: str) -> Path:
    if params.get("output"):
        return Path(params["output"])
    frame = bpy.context.scene.frame_current
    return _root() / "renders" / f"{preset}_{frame:04d}.png"


def _maybe_open_project(params: dict) -> None:
    project = params.get("project")
    if not project:
        return
    project_path = Path(project).resolve()
    root = _root().resolve()
    # Belt-and-braces: refuse to open files outside the safe zone.
    if root not in project_path.parents and project_path != root:
        raise RuntimeError(f"Project {project_path} is outside {root}")
    bpy.ops.wm.open_mainfile(filepath=str(project_path))


def main() -> dict:
    params = _params()
    preset = params.get("preset")
    if preset not in PRESETS:
        raise ValueError(f"preset must be one of {sorted(PRESETS)}; got {preset!r}")

    _maybe_open_project(params)

    scene = bpy.context.scene
    if scene.camera is None:
        raise RuntimeError("Scene has no active camera; set one before rendering.")

    apply_preset(scene, preset)

    output = _resolve_output(params, preset)
    output.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(output)
    scene.render.image_settings.file_format = "PNG"

    started = time.perf_counter()
    bpy.ops.render.render(write_still=True)
    duration = time.perf_counter() - started

    return {
        "ok": output.exists(),
        "path": str(output),
        "duration_s": round(duration, 3),
        "preset": preset,
        "size": [scene.render.resolution_x, scene.render.resolution_y],
    }


if __name__ == "__main__":
    try:
        print(json.dumps(main()))
    except Exception as exc:  # pragma: no cover
        print(json.dumps({"ok": False, "error": repr(exc)}))
