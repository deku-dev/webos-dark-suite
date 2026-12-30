"""Package a single self-contained webOS app from its runtime folder."""
import gzip
import io
import json
from pathlib import Path
import sys
import tarfile

def tarball(files, binary=None):
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode='w', format=tarfile.GNU_FORMAT) as tf:
        for name, contents in files.items():
            entry = tarfile.TarInfo(name)
            entry.size = len(contents)
            entry.mode = 0o755 if name == binary else 0o644
            tf.addfile(entry, io.BytesIO(contents))
    return gzip.compress(data.getvalue(), mtime=0)

def pack(folder):
    info = json.loads((folder/'appinfo.json').read_text(encoding='utf-8-sig'))
    app, version = info['id'], info['version']
    arch = 'arm' if info['type'] == 'native' else 'all'
    prefix = f'usr/palm/applications/{app}/'
    files = {prefix+p.relative_to(folder).as_posix(): p.read_bytes()
             for p in sorted(folder.rglob('*')) if p.is_file() and not p.name.startswith('.')}
    assert prefix+info['main'] in files and prefix+info['icon'] in files
    files[f'usr/palm/packages/{app}/packageinfo.json'] = json.dumps(
        dict(id=app, version=version, app=app)).encode()
    binary = prefix+info['main'] if arch=='arm' else None
    control = f"""Package: {app}
Version: {version}
Section: misc
Priority: optional
Architecture: {arch}
Installed-Size: {sum(map(len,files.values()))}
Maintainer: Deku
Description: {info['title']}
webOS-Package-Format-Version: 2
webOS-Packager-Version: x.y.x
"""
    out = Path(__file__).resolve().parents[1]/'packages'/f'{app}_{version}_{arch}.ipk'
    with out.open('wb') as stream:
        stream.write(b'!<arch>\n')
        for name, data in [('debian-binary', b'2.0\n'), ('control.tar.gz', tarball({'./control':control.encode()})),
                           ('data.tar.gz', tarball(files,binary))]:
            stream.write(f"{name+'/':<16}{0:<12}{0:<6}{0:<6}{'100644':<8}{len(data):<10}\x60\n".encode())
            stream.write(data)
            if len(data)%2: stream.write(b'\n')
    print(out, out.stat().st_size)
    return out

if __name__ == '__main__':
    for source in sys.argv[1:]:
        pack(Path(source))
