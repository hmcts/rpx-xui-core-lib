# Focused visual contracts

The private gallery uses GOV.UK Frontend 5.13.0, matching the current source libraries and consuming applications. Its reviewed colours and focus treatment belong to that version; a design-system upgrade must update the gallery and consumer contract together.

These six Chromium snapshots cover the real public GOV.UK input in the private gallery: English and Welsh, each ordinary, focused and showing a validation error. The gallery's four-pixel capture gutter keeps the entire focus outline visible. Welsh cases switch Core to Cymraeg and wait for actual translated labels, hints and errors; browser locale alone does not satisfy that check. Translations are synthetic local fixtures, not a live service.

Use the Node version in `.nvmrc` (currently 24.24.0) and checked-in Yarn 4.19.0 for normal validation, including CI. The optional Linux visual container has a separately pinned Node 24.22.2 runtime and Linux-owned baselines; its command sets `CORE_VISUAL_EXPECTED_NODE_VERSION` explicitly:

```sh
node scripts/core-yarn.mjs install --immutable
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs build
NODE_OPTIONS=--max-old-space-size=8192 node scripts/core-yarn.mjs playwright test -c tests/visual/playwright.config.mjs
```

These standalone Angular commands need the same explicit heap allowance as the complete developer gate; the default 4GB heap can be exhausted while building all entries. The optional 8GB Linux container below uses a 6GB heap ceiling to leave room for the browser and native memory.

Stop other gallery/watch/browser runs using4307 first. The focused server uses the completed normal Core build. Rebuild Core after source edits. One visual worker, no retries, no videos; failures retain a trace and expected/actual/diff screenshots. Fonts must load successfully from the local gallery. No screenshot masks hide the component.

To intentionally author a changed baseline locally, use `--update-snapshots`, inspect all changed images, then run without that flag. Repeat stability with `--repeat-each=3`. CI refuses snapshot authoring. Never accept an image merely because the update command succeeded, or increase pixel tolerance to hide a difference.

## Platform ownership

Snapshots include architecture, Playwright project and OS in their paths. `arm64/*-chromium-darwin.png` belongs to native Mac-arm64; `x64/*-chromium-linux.png` belongs to Linux-amd64. They are separate approvals. A Mac pass does not prove Linux pixels. Unsupported profiles fail clearly; use the supported native profile or the optional Linux environment rather than renaming another platform's PNG. No Firefox/WebKit acceptance matrix is introduced here.

The Linux environment is optional for ordinary native Mac/unit/full development. It uses the CI Playwright1.66.0 Noble image by exact digest and the official Node24.22.2 amd64 binary. The final image runs as `pwuser`; its private `/work` volume must be writable without a root override. Build a separate image:

```sh
docker build --platform linux/amd64 -t rpx-xui-core-visual:pw1.66.0-node24.22.2-amd64-nonroot -f tests/visual/Dockerfile tests/visual
```

The following recipe supports a full Git clone or a linked worktree, including staged, unstaged and non-ignored untracked files. It first makes a self-contained temporary clone with no host object alternates, then applies the working changes. Ignored dependency/build directories are not copied. Source streams into a private volume as the image's non-root user, so no host UID mapping or writable source/report bind mount is needed. Reports are copied from the stopped owned container before cleanup. Run from the repository root:

```sh
(
  set -euo pipefail
  visual_source=$(mktemp -d "${TMPDIR:-/tmp}/core-visual-source.XXXXXX")
  visual_reports=$(mktemp -d "${TMPDIR:-/tmp}/core-visual-linux.XXXXXX")
  visual_volume=$(docker volume create)
  visual_container="core-visual-$$-$(date +%s)"
  cleanup_visual() {
    docker stop "$visual_container" >/dev/null 2>&1 || true
    docker cp "$visual_container:/work/test-results/." "$visual_reports/" 2>/dev/null || true
    docker rm "$visual_container" >/dev/null 2>&1 || true
    docker volume rm "$visual_volume" >/dev/null 2>&1 || true
    rm -rf "$visual_source"
    printf 'Retained visual evidence: %s\n' "$visual_reports"
  }
  trap cleanup_visual EXIT

  git clone --quiet --no-local --no-hardlinks "$PWD" "$visual_source"
  git -C "$visual_source" remote remove origin
  git diff --cached --binary | git -C "$visual_source" apply --allow-empty --index --binary -
  git diff --binary | git -C "$visual_source" apply --allow-empty --binary -
  git ls-files --others --exclude-standard -z | COPYFILE_DISABLE=1 tar --no-xattrs --null -T - -cf - | tar -C "$visual_source" -xf -
  test -d "$visual_source/.git"
  test ! -e "$visual_source/.git/objects/info/alternates"

  docker run -d --name "$visual_container" --platform linux/amd64 --cpus=2 --memory=8g --shm-size=1g \
    --mount "type=volume,source=$visual_volume,target=/work" \
    rpx-xui-core-visual:pw1.66.0-node24.22.2-amd64-nonroot sleep infinity
  COPYFILE_DISABLE=1 tar --no-xattrs -C "$visual_source" -cf - . | docker exec -i "$visual_container" tar --no-same-owner -C /work -xf -
  docker exec "$visual_container" /bin/bash -lc '
    set -euo pipefail
    export PATH=/usr/local/bin:$PATH
    cd /work
    test "$(id -u)" -ne 0
    test -w /work
    test -d .git
    test ! -e .git/objects/info/alternates
    test "$(node --version)" = v24.22.2
    test "$(node -p process.arch)" = x64
    node scripts/core-yarn.mjs install --immutable
    NODE_OPTIONS=--max-old-space-size=6144 node scripts/core-yarn.mjs build
    CI=true CORE_VISUAL_EXPECTED_NODE_VERSION=24.22.2 NODE_OPTIONS=--max-old-space-size=6144 node scripts/core-yarn.mjs playwright test -c tests/visual/playwright.config.mjs --repeat-each=3
  '
)
```

The subshell preserves the test failure status while its trap copies available diagnostics and removes only its own container, volume and staging clone. No privileged container, root override, Docker socket, host networking or global permission change is required. Container-local port 4307 is not published to the Mac. Registry access and ordinary machine caches may be needed; this is not an offline or cold-machine claim.

Review changed images explicitly before committing them. A failed comparison must not be repaired by borrowing another platform's image, enabling authoring in CI or increasing tolerance. These layout checks supplement behavior, accessibility, installed-package and full-gate evidence; they do not prove all application themes, all Welsh content, every browser, human screen-reader acceptance or consumer adoption.
