#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
cd "$REPO_DIR"

CONFIG_FILE="$REPO_DIR/deploy_config.sh"
if [[ ! -f "$CONFIG_FILE" ]]; then
  printf 'Missing %s. Restore the local deployment config before deploying.\n' "$CONFIG_FILE" >&2
  exit 1
fi

# The config contains machine-specific paths and is intentionally git-ignored.
source "$CONFIG_FILE"
: "${LOCAL_PATH:?LOCAL_PATH must be set in deploy_config.sh}"
: "${REMOTE_PATH:?REMOTE_PATH must be set in deploy_config.sh}"

SSH_KEY="${DEPLOY_SSH_KEY:-$HOME/.ssh/hetzner_server}"
DEPLOY_TARGET="simxn@46.225.71.191:${REMOTE_PATH%/}"
SSH_COMMAND="ssh -i $SSH_KEY"

for command_name in zola rsync ssh; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    printf 'Required command not found: %s\n' "$command_name" >&2
    exit 1
  fi
done

if [[ ! -f "$SSH_KEY" ]]; then
  printf 'SSH key not found: %s\n' "$SSH_KEY" >&2
  exit 1
fi

printf 'Building the site with Zola...\n'
zola build

# Keep server audio out of the delete pass. Audio is synced separately below,
# and Git LFS pointer files are skipped.
printf 'Syncing site files to %s...\n' "$DEPLOY_TARGET"
rsync -rlvz --delete --no-perms --omit-dir-times \
  --exclude='/live/*.mp3' \
  --filter='P /live/*.mp3' \
  -e "$SSH_COMMAND" \
  "${LOCAL_PATH%/}/" "$DEPLOY_TARGET/"

shopt -s nullglob
audio_files=("${LOCAL_PATH%/}"/live/*.mp3)
checked=0
for audio_file in "${audio_files[@]}"; do
  # Git LFS placeholders start with this line; never publish one as audio.
  if head -c 100 "$audio_file" | grep -q '^version https://git-lfs.github.com/spec/v1'; then
    printf 'Skipping LFS pointer: %s\n' "$audio_file"
    continue
  fi

  printf 'Checking audio: %s\n' "${audio_file##*/}"
  rsync -rlvc --no-perms --omit-dir-times \
    -e "$SSH_COMMAND" \
    "$audio_file" "${DEPLOY_TARGET}/live/"
  checked=$((checked + 1))
done

printf 'Deployment complete; checked %d audio file(s). Unchanged files were skipped.\n' "$checked"
