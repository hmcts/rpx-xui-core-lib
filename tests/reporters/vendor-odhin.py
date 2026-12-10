"""Build/check the narrowly pruned Odhín archive with the exact common-lib UI patch."""
import argparse
import base64
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SECURITY_PATCH = ROOT / '.yarn/patches/odhin-reports-playwright-1.1.8-core-security.patch'
UI_PATCH = ROOT / '.yarn/patches/odhin-reports-playwright-npm-1.1.8-a445ed88b7.patch'
EXPECTED = json.loads((Path(__file__).with_name('upstream-1.1.8.files.json')).read_text())



def validate_registry_source():
    provenance = json.loads(Path(__file__).with_name('upstream-1.1.8.provenance.json').read_text())
    expected = {
        'name': 'odhin-reports-playwright', 'version': '1.1.8',
        'tarball': 'https://registry.npmjs.org/odhin-reports-playwright/-/odhin-reports-playwright-1.1.8.tgz',
        'archive': '.yarn/patches/odhin-reports-playwright-1.1.8-upstream.tgz'
    }
    if any(provenance.get(key) != value for key, value in expected.items()):
        raise ValueError('Invalid official Odhín source provenance')
    source = ROOT / expected['archive']
    if source.is_symlink() or not source.is_file():
        raise ValueError('Official Odhín archive must be a regular file')
    data = source.read_bytes()
    integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    if integrity != provenance.get('integrity'):
        raise ValueError('Odhín registry archive integrity mismatch')
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as tar:
        for member in tar:
            parts = Path(member.name).parts
            if member.isdir():
                continue
            if not member.isfile() or not parts or parts[0] != 'package' or '..' in parts:
                raise ValueError('Official archive contains an unsupported path or file type')
            name = Path(*parts[1:]).as_posix()
            if name in files:
                raise ValueError('Official archive contains duplicate files')
            files[name] = hashlib.sha256(tar.extractfile(member).read()).hexdigest()
    if files != EXPECTED:
        raise ValueError('Pinned upstream file hashes differ from the verified registry archive')


def validate_upstream(source):
    actual = {file.relative_to(source).as_posix(): hashlib.sha256(file.read_bytes()).hexdigest()
              for file in source.rglob('*') if file.is_file()}
    if actual != EXPECTED:
        raise ValueError('Source differs from the pinned upstream Odhín 1.1.8 package')


def archive(source):
    content = io.BytesIO()
    with tarfile.open(fileobj=content, mode='w', format=tarfile.USTAR_FORMAT) as tar:
        for file in sorted(source.rglob('*')):
            if not file.is_file():
                continue
            if file.is_symlink():
                raise ValueError('Source contains a symbolic link')
            data = file.read_bytes()
            entry = tarfile.TarInfo('package/' + file.relative_to(source).as_posix())
            entry.size, entry.mode, entry.mtime = len(data), 0o644, 0
            tar.addfile(entry, io.BytesIO(data))
    compressed = io.BytesIO()
    with gzip.GzipFile(fileobj=compressed, mode='wb', filename='', mtime=0) as zipped:
        zipped.write(content.getvalue())
    return compressed.getvalue()


def apply_patch(source, reverse=False, patch=SECURITY_PATCH):
    # The retained Yarn UI patch assumes a final newline absent from this npm asset.
    newline_file = source / 'lib/html/assets/js/dataTables.min.js'
    if patch == UI_PATCH and not reverse and not newline_file.read_bytes().endswith(b'\n'):
        newline_file.write_bytes(newline_file.read_bytes() + b'\n')
    command = ['/usr/bin/git', 'apply', '--whitespace=nowarn', str(patch)]
    if reverse:
        command.append('--reverse')
    result = subprocess.run(command, cwd=source, capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(f'Git patch application failed:\n{result.stdout}\n{result.stderr}')
    if patch == UI_PATCH and reverse:
        data = newline_file.read_bytes()
        if hashlib.sha256(data[:-1]).hexdigest() == EXPECTED['lib/html/assets/js/dataTables.min.js']:
            newline_file.write_bytes(data[:-1])


def resolve_verify_archive(value):
    path = Path(value)
    root = ROOT.resolve()
    try:
        resolved = path.resolve(strict=True)
    except OSError as error:
        raise ValueError('Verification archive must be a regular file inside the repository') from error
    if path.is_symlink() or not resolved.is_file() or not resolved.is_relative_to(root):
        raise ValueError('Verification archive must be a regular file inside the repository')
    return resolved


def resolve_output_path(value):
    path = Path(value)
    if path.is_symlink():
        raise ValueError('Output archive cannot replace a symbolic link')
    if not path.name or path.name in ('.', '..'):
        raise ValueError('Output path must be inside the temporary directory')
    try:
        parent = path.parent.resolve(strict=True)
    except OSError as error:
        raise ValueError('Output path must be inside the temporary directory') from error
    temporary_root = Path(tempfile.gettempdir()).resolve()
    posix_temporary_root = Path('/tmp').resolve()
    repository_root = ROOT.resolve()
    in_python_temp = parent == temporary_root or temporary_root in parent.parents
    in_posix_temp = parent == posix_temporary_root
    in_repository = parent == repository_root or repository_root in parent.parents
    if in_repository or (not in_python_temp and not in_posix_temp):
        raise ValueError('Output path must be inside the temporary directory')
    resolved = parent / path.name
    if resolved.is_symlink():
        raise ValueError('Output archive cannot replace a symbolic link')
    if resolved.exists() and not resolved.is_file():
        raise ValueError('Output path must be a regular file')
    return resolved


def write_output(path, data):
    descriptor, temporary = tempfile.mkstemp(prefix='.odhin-core-', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'wb') as output:
            output.write(data)
        Path(temporary).replace(path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, help='Pristine unpacked npm Odhín 1.1.8 directory')
    parser.add_argument('--output', type=Path)
    parser.add_argument('--verify', type=Path, help='Verify archive and reconstruct pinned upstream bytes')
    args = parser.parse_args()
    verify_path = resolve_verify_archive(args.verify) if args.verify else None
    output_path = resolve_output_path(args.output) if args.output else None
    validate_registry_source()
    with tempfile.TemporaryDirectory(prefix='core-odhin-vendor-check-') as temporary:
        source = Path(temporary) / 'package'
        if verify_path:
            source.mkdir()
            with tarfile.open(verify_path) as tar:
                for member in tar:
                    parts = Path(member.name).parts
                    if not member.isfile() or not parts or parts[0] != 'package' or '..' in parts:
                        raise ValueError('Archive contains an unsupported path or file type')
                    target = source.joinpath(*parts[1:])
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(tar.extractfile(member).read())
            apply_patch(source, reverse=True)
            apply_patch(source, reverse=True, patch=UI_PATCH)
            validate_upstream(source)
            apply_patch(source, patch=UI_PATCH)
            apply_patch(source)
            if archive(source) != verify_path.read_bytes():
                raise ValueError('Archive does not match deterministic regeneration')
            print('Verified upstream file hashes, security patch, license and deterministic archive')
        elif args.source and output_path:
            validate_upstream(args.source)
            shutil.copytree(args.source, source)
            apply_patch(source, patch=UI_PATCH)
            apply_patch(source)
            data = archive(source)
            write_output(output_path, data)
            print(hashlib.sha256(data).hexdigest())
        else:
            parser.error('Use --source and --output, or --verify')


if __name__ == '__main__':
    main()
