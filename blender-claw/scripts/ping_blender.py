"""Health probe. Returns Blender version and the active GPU device, if any.

Run from the bridge as: ping_blender.py
Returns JSON: {"ok": bool, "blender_version": str, "device": str, "engine": str}
"""

import json

import bpy


def main() -> dict:
    prefs = bpy.context.preferences
    cycles_prefs = prefs.addons.get("cycles")
    device = "CPU"
    if cycles_prefs is not None:
        cprefs = cycles_prefs.preferences
        # compute_device_type is one of NONE, CUDA, OPTIX, HIP, METAL, ONEAPI
        device = getattr(cprefs, "compute_device_type", "NONE") or "CPU"

    scene = bpy.context.scene
    return {
        "ok": True,
        "blender_version": bpy.app.version_string,
        "device": device,
        "engine": scene.render.engine,
        "frame": scene.frame_current,
    }


if __name__ == "__main__":
    try:
        print(json.dumps(main()))
    except Exception as exc:  # pragma: no cover - reported back via bridge
        print(json.dumps({"ok": False, "error": repr(exc)}))
