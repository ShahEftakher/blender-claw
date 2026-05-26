#!/usr/bin/env bash
# verify-prereqs.sh
# Run from project root: bash scripts/verify-prereqs.sh
#
# Reports PASS/FAIL for every prerequisite. Exit code is the count of failures.

set -u

failures=0

red()    { printf '\033[31m%s\033[0m' "$*"; }
green()  { printf '\033[32m%s\033[0m' "$*"; }
yellow() { printf '\033[33m%s\033[0m' "$*"; }

check() {
    local name="$1" cmd="$2" args="${3:---version}" min="${4:-}"
    printf '%-20s' "$name"

    if ! command -v "$cmd" >/dev/null 2>&1; then
        red "FAIL"; printf "  (%s not on PATH)\n" "$cmd"
        failures=$((failures+1))
        return
    fi

    local out version
    out="$($cmd $args 2>&1 | head -n 1)"
    version="$(printf '%s' "$out" | grep -oE '[0-9]+\.[0-9]+(\.[0-9]+)?' | head -n 1)"

    if [[ -z "$version" ]]; then
        yellow "WARN"; printf "  (got '%s', could not parse)\n" "$out"
        return
    fi

    if [[ -n "$min" ]]; then
        if printf '%s\n%s\n' "$min" "$version" | sort -V | head -n 1 | grep -qx "$min"; then
            : # version >= min
        else
            red "FAIL"; printf "  found %s, need >= %s\n" "$version" "$min"
            failures=$((failures+1))
            return
        fi
    fi

    green "PASS"; printf "  (%s)\n" "$version"
}

echo "Verifying prerequisites for openclaw + blender-claw"
printf -- '-%.0s' {1..60}; echo

check 'Node.js'  node    --version  22.0.0
check 'npm'      npm     --version  10.0.0
check 'Python'   python3 --version  3.10.0
check 'uvx'      uvx     --version
check 'FFmpeg'   ffmpeg  -version
check 'Git'      git     --version

# Blender — best effort
printf '%-20s' 'Blender'
if command -v blender >/dev/null 2>&1; then
    green "PASS"; printf "  (%s)\n" "$(blender --version 2>&1 | head -n 1)"
else
    yellow "WARN"; echo "  (blender not on PATH; install from blender.org)"
fi

# GPU
printf '%-20s' 'GPU'
if command -v nvidia-smi >/dev/null 2>&1; then
    green "PASS"; printf "  (%s)\n" "$(nvidia-smi --query-gpu=name --format=csv,noheader | head -n 1)"
elif [[ "$(uname -s)" == "Darwin" ]]; then
    green "PASS"; echo "  (Apple Silicon assumed; verify in Blender preferences)"
else
    yellow "INFO"; echo "  (nvidia-smi not found; OK on AMD/Apple)"
fi

# .env
printf '%-20s' '.env file'
if [[ -f .env ]]; then
    green "PASS"; echo "  (.env exists)"
else
    red "FAIL"; echo "  (copy .env.example to .env and fill it in)"
    failures=$((failures+1))
fi

# Disk space
printf '%-20s' 'Disk space'
free_gb=$(df -k . | awk 'NR==2 {printf "%d", $4 / 1024 / 1024}')
if [[ "$free_gb" -lt 20 ]]; then
    yellow "WARN"; printf "  (%s GB free; recommend >= 20)\n" "$free_gb"
else
    green "PASS"; printf "  (%s GB free)\n" "$free_gb"
fi

printf -- '-%.0s' {1..60}; echo
if [[ "$failures" -gt 0 ]]; then
    red "$failures hard failure(s). Resolve before continuing."; echo
    exit "$failures"
fi
green "All hard requirements met."; echo
exit 0
