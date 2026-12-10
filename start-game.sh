#!/usr/bin/env sh
set -eu

PROJECT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
FRONTEND_DIR="$PROJECT_DIR/frontend"

if ! command -v node >/dev/null 2>&1; then
	printf '%s\n' 'Node.js is required. Install Node.js, then run this launcher again.' >&2
	exit 1
fi

if ! command -v yarn >/dev/null 2>&1; then
	printf '%s\n' 'Yarn is required. Enable it with Corepack or install Yarn, then run this launcher again.' >&2
	exit 1
fi

cd "$FRONTEND_DIR"
if [ ! -d node_modules ]; then
	yarn install --frozen-lockfile
fi

exec yarn web