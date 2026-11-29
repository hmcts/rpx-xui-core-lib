# Focused visual contracts

These six Chromium snapshots cover the real public GOV.UK input in the private gallery: English and Welsh, each ordinary, focused and showing a validation error. The gallery's four-pixel capture gutter keeps the entire focus outline visible. Welsh cases switch Core to Cymraeg and wait for actual translated labels, hints and errors; browser locale alone does not satisfy that check. Translations are synthetic local fixtures, not a live service.

Use Node24.22.2 and the checked-in Yarn4.19.0. Native Mac-arm64 validation does not require Docker:

```sh
node scripts/core-yarn.mjs install --immutable
node scripts/core-yarn.mjs build
node scripts/core-yarn.mjs playwright test -c tests/visual/playwright.config.mjs
```

Stop other gallery/watch/browser runs using4307 first. The focused server uses the completed normal Core build. Rebuild Core after source edits. One visual worker, no retries, no videos; failures retain a trace and expected/actual/diff screenshots. Fonts must load successfully from the local gallery. No screenshot masks hide the component.

To intentionally author a changed baseline locally, use `--update-snapshots`, inspect all changed images, then run without that flag. Repeat stability with `--repeat-each=3`. CI refuses snapshot authoring. Never accept an image merely because the update command succeeded, or increase pixel tolerance to hide a difference.

## Platform ownership

Snapshots include architecture, Playwright project and OS in their paths. `arm64/*-chromium-darwin.png` belongs to native Mac-arm64; `x64/*-chromium-linux.png` belongs to Linux-amd64. They are separate approvals. A Mac pass does not prove Linux pixels. Unsupported profiles fail clearly; use the supported native profile or the optional Linux environment rather than renaming another platform's PNG. No Firefox/WebKit acceptance matrix is introduced here.

The Linux environment is optional for ordinary native Mac/unit/full development. It reproduces the CI Playwright1.65.1 Noble image by exact digest, with the official Node24.22.2 amd64 binary copied before any Node execution. Build it explicitly:

```sh
docker build --platform linux/amd64 -t rpx-xui-core-visual:pw1.65.1-node24.22.2-amd64 -f tests/visual/Dockerfile tests/visual
```

Use a private Linux volume for source and dependencies. Mount this checkout read-only, copy it into the volume excluding **all** node_modules, dist, .angular and test-results, and run immutable install and normal build there. Do not mount Mac dependencies into Linux. Inside the image, assert `node --version` is v24.22.2 and `node -p process.arch` is x64 before setup; use `/usr/local/bin/node`. Run the same focused command above with one worker. No privileged container, Docker socket, host-network mode, backend secret or host browser is needed. Container-local4307 is not published to the Mac.

A three-repeat stability check using a private volume and separate retained output (run from the repository root):

```sh
visual_volume=$(docker volume create)
visual_reports=$(mktemp -d "${TMPDIR:-/tmp}/core-visual-linux.XXXXXX")
if docker run --rm --platform linux/amd64 --cpus=2 --memory=8g --shm-size=1g \
  --mount "type=bind,source=$PWD,target=/source,readonly" \
  --mount "type=volume,source=$visual_volume,target=/work" \
  --mount "type=bind,source=$visual_reports,target=/work/test-results" \
  rpx-xui-core-visual:pw1.65.1-node24.22.2-amd64 /bin/bash -lc '
    set -euo pipefail
    export PATH=/usr/local/bin:$PATH
    tar -C /source --exclude=node_modules --exclude=dist --exclude=.angular --exclude=test-results --exclude=playwright-report -cf - . | tar -C /work -xf -
    cd /work
    git config --global --add safe.directory /work
    test "$(node --version)" = v24.22.2
    test "$(node -p process.arch)" = x64
    node scripts/core-yarn.mjs install --immutable
    node scripts/core-yarn.mjs build
    node scripts/core-yarn.mjs playwright test -c tests/visual/playwright.config.mjs --repeat-each=3
  '; then visual_exit=0; else visual_exit=$?; fi
docker volume rm "$visual_volume"
printf 'Retained visual evidence: %s\n' "$visual_reports"
test "$visual_exit" -eq 0
```

This creates/removes only its own volume; an interrupted command may need that same volume removed manually. The checked-in baseline files are copied into Linux, not changed by this check. Intentional Linux authoring needs a disposable capture and explicit PNG review/export.

Capture/compare Linux snapshots in that exact environment before proposing CI changes. Copy only reviewed baseline PNGs and native evidence back; preserve source/run/platform identities. If amd64 emulation or the pinned environment cannot run locally, report Linux validation unavailable. Do not substitute a Linux-arm64 image or a Mac baseline. Container installation/build may need public registry access and disk space; it is not an offline or cold-machine claim. Remove only the private proof volume/container you created, never unrelated Docker state.

These targeted layout checks supplement behavior, accessibility, installed-package and full-gate evidence. They do not prove all application themes, all Welsh content, every supported browser, human screen-reader acceptance or consumer adoption.
