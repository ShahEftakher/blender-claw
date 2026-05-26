// Allowlist validator for Python scripts sent to Blender.
//
// Why: anything reaching `bpy` from a chat interface is effectively arbitrary
// code execution on the host. We can't sandbox Python from outside, but we
// can refuse to ship scripts that import dangerous namespaces or call
// well-known escape hatches.
//
// The check is intentionally strict — false positives are fine here. If a
// legitimate script trips it, add the file to ALLOWED_SCRIPT_NAMES below
// after a human review.

import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

const ALLOWED_SCRIPT_NAMES = new Set([
  'ping_blender.py',
  'render_test_cube.py',
  'render_with_preset.py',
  'render_presets.py',
]);

// Modules the script is allowed to `import` or `from ... import`.
const ALLOWED_IMPORTS = new Set([
  'bpy', 'bmesh', 'mathutils',
  'json', 'math', 'time', 'os', 'os.path', 'pathlib', 'sys',
  'typing', 'dataclasses',
]);

// Substrings that, if present anywhere in the file, fail the check.
const FORBIDDEN_PATTERNS = [
  'os.system',
  'os.popen',
  'subprocess',
  '__import__',
  'eval(',
  'exec(',
  'compile(',
  'pty.spawn',
  'socket.',
  'urllib',
  'requests.',
  'shutil.rmtree',
];

const IMPORT_LINE = /^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/gm;

export async function validatePythonScript(absPath) {
  const name = basename(absPath);
  if (!ALLOWED_SCRIPT_NAMES.has(name)) {
    throw new Error(`Script ${name} is not in the allowlist.`);
  }

  const src = await readFile(absPath, 'utf8');

  for (const bad of FORBIDDEN_PATTERNS) {
    if (src.includes(bad)) {
      throw new Error(`Script ${name} contains forbidden pattern: ${bad}`);
    }
  }

  for (const m of src.matchAll(IMPORT_LINE)) {
    const mod = (m[1] || m[2] || '').split('.')[0];
    if (!ALLOWED_IMPORTS.has(mod) && !ALLOWED_IMPORTS.has(m[1] || m[2])) {
      throw new Error(`Script ${name} imports disallowed module: ${m[1] || m[2]}`);
    }
  }
}
