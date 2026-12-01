#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
git -C "$REPO_DIR" config --local core.hooksPath .githooks
printf 'Git hooks enabled from %s/.githooks\n' "$REPO_DIR"
