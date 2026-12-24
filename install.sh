#!/bin/sh
# Bootstrap only: get a local checkout, then hand off to the Node installer.
# Everything else (targets, skills, plugins, MCP config) lives in scripts/install.mjs,
# where it is tested. Options are passed through; run with --help to list them.
set -eu

REPO_URL="https://github.com/Matisantillan11/ai-toolbox.git"
CHECKOUT_DIR="${AI_TOOLBOX_HOME_DIR:-$HOME/.ai-toolbox}/repo"

for cmd in git node pnpm; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
        echo "install: '$cmd' is required but not on PATH." >&2
        exit 1
    fi
done

node_major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$node_major" -lt 22 ]; then
    echo "install: Node.js 22.5+ is required (found $(node -v))." >&2
    exit 1
fi

mkdir -p "$(dirname "$CHECKOUT_DIR")"
if [ -d "$CHECKOUT_DIR/.git" ]; then
    echo "Updating AI Toolbox checkout at $CHECKOUT_DIR..."
    git -C "$CHECKOUT_DIR" pull --ff-only || {
        echo "install: could not fast-forward $CHECKOUT_DIR; resolve it or remove it and rerun." >&2
        exit 1
    }
elif [ -e "$CHECKOUT_DIR" ]; then
    echo "install: $CHECKOUT_DIR exists but is not a git checkout." >&2
    exit 1
else
    echo "Downloading AI Toolbox into $CHECKOUT_DIR..."
    git clone --quiet --depth 1 "$REPO_URL" "$CHECKOUT_DIR"
fi

# Under `curl | sh` stdin is the script itself; read the target prompt from the terminal instead.
if [ ! -t 0 ] && [ -r /dev/tty ] && (: </dev/tty) 2>/dev/null; then
    exec node "$CHECKOUT_DIR/scripts/install.mjs" "$@" </dev/tty
fi
exec node "$CHECKOUT_DIR/scripts/install.mjs" "$@"
