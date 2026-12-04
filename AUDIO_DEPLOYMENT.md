# Audio deployment

Keep each source MP3 beside its live-session page, for example
`content/live/episode-022.mp3`. These source files are tracked with Git LFS.
The generated copies in `public/live/` are ignored by Git. Point the page's
`audio_url` at `https://nilsmango.ch/live/episode-022.mp3` as usual.

After adding the page and audio, commit the page and push to `origin/master`.
The repository's pre-push hook uploads new Git LFS objects, builds the site, and
syncs it to the server.
The site sync protects `/live/*.mp3` from deletion. Audio files are compared by
checksum, so only missing or changed files are transferred; unchanged MP3s stay
on the server. Git LFS pointer placeholders are skipped. `./deploy_mango.sh`
runs the site and audio deployment manually.

Run `./install_git_hooks.sh` once in each clone to enable the repository-managed
hooks. The deployment config remains local in `deploy_config.sh`; the SSH key
defaults to `~/.ssh/hetzner_server` and can be overridden with `DEPLOY_SSH_KEY`.

Keep a separate backup of original audio files. Git LFS stores the versioned
source audio; the Hetzner server holds the deployed copies.
