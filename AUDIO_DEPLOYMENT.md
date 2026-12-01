# Audio deployment

MP3 files live on the Hetzner website server and are excluded from Git and Git LFS.
Keep each audio file beside its live-session page, for example
`content/live/episode-022.mp3`. Point that page's `audio_url` at
`https://nilsmango.ch/live/episode-022.mp3` as usual.

After adding the page and audio, commit the page and push to `origin/master`.
The repository's pre-push hook builds the site, syncs the site files, and uploads
real MP3 files from the build. It skips Git LFS pointer placeholders and preserves
the MP3 files already on the server. `./deploy_mango.sh` runs the same deployment
manually.

Run `./install_git_hooks.sh` once in each clone to enable the repository-managed
hooks. The deployment config remains local in `deploy_config.sh`; the SSH key
defaults to `~/.ssh/hetzner_server` and can be overridden with `DEPLOY_SSH_KEY`.

Keep a separate backup of original audio files. MP3s are deliberately not committed,
so GitHub cannot serve as their source archive.
