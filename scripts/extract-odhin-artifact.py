#!/usr/bin/env python3
"""Safely extract a bounded GitHub Actions Odhín artifact ZIP."""

import os
import pathlib
import shutil
import stat
import sys
import zipfile


def fail(message):
    raise ValueError(message)


def extract(archive, destination, max_bytes):
    root = pathlib.Path(destination)
    if root.is_symlink() or not root.is_dir():
        fail("report destination must be an existing real directory")
    if any(root.iterdir()):
        fail("report destination must be empty before extraction")

    with zipfile.ZipFile(archive) as bundle:
        members = bundle.infolist()
        if len(members) > 50000:
            fail("archive contains too many entries")

        seen = set()
        files = set()
        total = 0
        for member in members:
            raw = member.filename
            if not raw or "\x00" in raw or "\\" in raw or raw.startswith("/"):
                fail("unsafe archive path")
            parts = raw.rstrip("/").split("/")
            if not parts or any(part in ("", ".", "..") for part in parts):
                fail("unsafe archive path")
            relative = pathlib.PurePosixPath(*parts)
            key = relative.as_posix()
            if key in seen:
                fail("archive contains duplicate paths")
            seen.add(key)

            mode = member.external_attr >> 16
            kind = stat.S_IFMT(mode)
            directory = member.is_dir()
            if kind == stat.S_IFLNK:
                fail("archive contains a symlink")
            if kind not in (0, stat.S_IFREG, stat.S_IFDIR):
                fail("archive contains a non-regular file")
            if directory and kind not in (0, stat.S_IFDIR):
                fail("archive contains a directory/file type mismatch")
            if not directory and kind == stat.S_IFDIR:
                fail("archive contains a file/directory type mismatch")
            if not directory:
                files.add(key)
                total += member.file_size
                if total > max_bytes:
                    fail(f"archive expanded size limit exceeded ({max_bytes} bytes)")

        for key in seen:
            parent = pathlib.PurePosixPath(key).parent
            while str(parent) not in (".", ""):
                if parent.as_posix() in files:
                    fail("archive path collides with a file")
                parent = parent.parent

        actual_total = 0
        for member in members:
            if member.is_dir():
                continue
            relative = pathlib.PurePosixPath(member.filename)
            target = root.joinpath(*relative.parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            resolved_parent = target.parent.resolve()
            if resolved_parent != root.resolve() and root.resolve() not in resolved_parent.parents:
                fail("archive path escapes report destination")
            if target.exists() or target.is_symlink():
                fail("archive would overwrite an existing path")
            written = 0
            with bundle.open(member, "r") as source, target.open("xb") as output:
                while True:
                    chunk = source.read(1024 * 1024)
                    if not chunk:
                        break
                    written += len(chunk)
                    actual_total += len(chunk)
                    if actual_total > max_bytes or written > member.file_size:
                        fail(f"archive expanded size limit exceeded ({max_bytes} bytes)")
                    output.write(chunk)
            if written != member.file_size:
                fail("archive entry size differs from its metadata")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        print("usage: extract-odhin-artifact.py ARCHIVE DESTINATION MAX_BYTES", file=sys.stderr)
        sys.exit(2)
    try:
        limit = int(sys.argv[3])
        if limit <= 0:
            fail("expanded size limit must be positive")
        extract(sys.argv[1], sys.argv[2], limit)
    except Exception as error:  # report archive errors without a Python traceback in CI
        print(f"Odhín artifact extraction failed: {error}", file=sys.stderr)
        sys.exit(1)
