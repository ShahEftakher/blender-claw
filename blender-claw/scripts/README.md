# Blender Python Scripts

Reusable snippets the agent composes rather than regenerates each call. Every
script must:

1. Be importable AND runnable as a top-level script (use `if __name__ == "__main__":`).
2. Accept its inputs via a small JSON-shaped `params` dict so the bridge can
   pass arguments without string interpolation.
3. Return a JSON-serializable dict via `print(json.dumps(result))` on the
   final line — the bridge captures stdout and ships it back to the bot.
4. Never import `os.system`, `subprocess`, or anything outside the `bpy`,
   `bmesh`, `mathutils`, `json`, `os.path`, `pathlib`, `math`, `time` namespaces.
   The bot's safety validator rejects scripts that do.
