"""Prepare the local ARM toolchain and import only the TV's link inputs/fonts."""
import base64
import hashlib
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import urllib.request
import paramiko

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.build/native'
CACHE.mkdir(parents=True, exist_ok=True)
PIN = 'FKZ4pcLDu8z0eIKWuDAfbATatuApnPZhWcPPqWoiLN8='
SDL_SHA256 = 'd8215b571a581be1332d2106f8036fcb03d12a70bae01e20f424976d275432bc'

class TVHost(paramiko.MissingHostKeyPolicy):
    def missing_host_key(self, client, hostname, key):
        if base64.b64encode(hashlib.sha256(key.asbytes()).digest()).decode() != PIN:
            raise paramiko.SSHException("Unexpected TV host key")

def run(*args):
    subprocess.run(args, cwd=CACHE, check=True)

if not (CACHE/'py/ziglang/zig.exe').exists():
    run(sys.executable, '-m','pip','install','--target','py','ziglang==0.13.0')
if not (CACHE/'node_modules/@resvg/resvg-js').exists():
    run(shutil.which('npm.cmd') or 'npm','install','--no-save','--prefix','.','@resvg/resvg-js@2.6.2')
archive = CACHE/'SDL.tar.gz'
if not archive.exists():
    urllib.request.urlretrieve('https://www.libsdl.org/release/SDL2-2.0.14.tar.gz', archive)
if hashlib.sha256(archive.read_bytes()).hexdigest() != SDL_SHA256:
    raise ValueError('SDL archive checksum mismatch')
if not (CACHE/'SDL2-2.0.14/include/SDL.h').exists():
    with tarfile.open(archive) as tf:
        for f in tf:
            if f.isfile() and f.name.startswith('SDL2-2.0.14/include/') and f.name.endswith(('.h','.h.in')):
                tf.extract(f, CACHE, filter='data')

paths=['/lib/libz.so.1']
paths += ['/usr/lib/'+s for s in ('libSDL2-2.0.so.0','libglib-2.0.so.0','libluna-service2.so.3','libjson-c.so.5')]
paths += ['/usr/share/fonts/LG_Smart_UI-'+s+'.ttf' for s in ('Regular','Light','SemiBold')]
with paramiko.SSHClient() as client:
    client.set_missing_host_key_policy(TVHost())
    client.connect(os.environ.get('TV_IP', '192.168.1.100'), username='root', look_for_keys=True, timeout=6)
    with client.open_sftp() as sftp:
        if '--player' in sys.argv:
            player = CACHE.parent / 'player'
            player.mkdir(exist_ok=True)
            for lib in ('libSDL2_ttf-2.0.so.0','libSDL2_image-2.0.so.0','libcurl.so.4'):
                sftp.get('/usr/lib/'+lib, str(player/lib))
        for name in paths:
            dest=CACHE/Path(name).name
            if not dest.exists() or dest.stat().st_size != sftp.stat(name).st_size or '--refresh' in sys.argv:
                sftp.get(name, str(dest))
print('Prepared',CACHE)
