"""Reusable render presets — quality tiers the bot can reference by name.

Use as: from render_presets import apply_preset; apply_preset(scene, "preview")
"""

PRESETS = {
    "preview": {
        "engine": "BLENDER_EEVEE_NEXT",
        "samples": 16,
        "resolution": (640, 360),
        "denoise": False,
    },
    "draft": {
        "engine": "CYCLES",
        "samples": 32,
        "resolution": (1280, 720),
        "denoise": True,
    },
    "final": {
        "engine": "CYCLES",
        "samples": 256,
        "resolution": (1920, 1080),
        "denoise": True,
    },
    "hero": {
        "engine": "CYCLES",
        "samples": 1024,
        "resolution": (3840, 2160),
        "denoise": True,
    },
}


def apply_preset(scene, name: str) -> dict:
    """Mutate `scene` to match the named preset. Returns the preset dict used."""
    if name not in PRESETS:
        raise ValueError(
            f"Unknown preset {name!r}. Known: {sorted(PRESETS)}"
        )
    p = PRESETS[name]
    scene.render.engine = p["engine"]
    if p["engine"] == "CYCLES":
        scene.cycles.samples = p["samples"]
        scene.cycles.use_denoising = p["denoise"]
    else:
        scene.eevee.taa_render_samples = p["samples"]
    w, h = p["resolution"]
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    return p
