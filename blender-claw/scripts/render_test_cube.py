"""Smoke-test render: clear the scene, drop a cube, render to PNG.

Inputs (read from the BLENDER_CLAW_PARAMS env var as JSON, or defaults):
    width, height: int   - output dimensions, default 256x256
    samples:       int   - Cycles samples, default 32
    output:        str   - absolute output path, default
                            <BLENDER_CLAW_ROOT>/renders/test_cube.png

Returns JSON: {"ok": bool, "path": str, "duration_s": float}
"""

import json
import os
import time
from pathlib import Path

import bpy


def _params() -> dict:
    raw = os.environ.get("BLENDER_CLAW_PARAMS", "{}")
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {}


def _resolve_output(params: dict) -> Path:
    if params.get("output"):
        return Path(params["output"])
    root = os.environ.get("BLENDER_CLAW_ROOT")
    if not root:
        # Fall back to two-up from this file: scripts/ -> blender-claw/ -> renders/
        root = str(Path(__file__).resolve().parent.parent)
    return Path(root) / "renders" / "test_cube.png"


def _reset_scene() -> None:
    # Keep Blender lightweight: nuke everything, start from a blank slate.
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _build_cube_scene() -> None:
    bpy.ops.mesh.primitive_cube_add(size=2, location=(0, 0, 0))

    bpy.ops.object.light_add(type="AREA", location=(4, -4, 6))
    light = bpy.context.active_object
    light.data.energy = 1000
    light.data.size = 5

    bpy.ops.object.camera_add(location=(7, -7, 5), rotation=(1.1, 0, 0.785))
    bpy.context.scene.camera = bpy.context.active_object


def _configure_render(params: dict, output: Path) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(params.get("samples", 32))
    scene.render.resolution_x = int(params.get("width", 256))
    scene.render.resolution_y = int(params.get("height", 256))
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = str(output)

    # Prefer GPU when available.
    cprefs = bpy.context.preferences.addons.get("cycles")
    if cprefs is not None:
        cprefs = cprefs.preferences
        for backend in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                cprefs.compute_device_type = backend
            except TypeError:
                continue
            cprefs.get_devices()
            if any(d.use for d in cprefs.devices):
                scene.cycles.device = "GPU"
                break


def main() -> dict:
    params = _params()
    output = _resolve_output(params)
    output.parent.mkdir(parents=True, exist_ok=True)

    _reset_scene()
    _build_cube_scene()
    _configure_render(params, output)

    started = time.perf_counter()
    bpy.ops.render.render(write_still=True)
    duration = time.perf_counter() - started

    return {
        "ok": output.exists(),
        "path": str(output),
        "duration_s": round(duration, 3),
        "samples": bpy.context.scene.cycles.samples,
        "size": [
            bpy.context.scene.render.resolution_x,
            bpy.context.scene.render.resolution_y,
        ],
    }


if __name__ == "__main__":
    try:
        print(json.dumps(main()))
    except Exception as exc:  # pragma: no cover
        print(json.dumps({"ok": False, "error": repr(exc)}))
