"""Replay the first format check without silently changing its reader or oracle."""
import hashlib
import sys
from pathlib import Path
import shutil
from subprocess import run
from tempfile import TemporaryDirectory

root=Path(__file__).resolve().parents[1]
temp=root/'.local'
temp.mkdir(exist_ok=True)
with TemporaryDirectory(dir=temp) as folder:
    work=Path(folder)
    for line in (root/'evidence/format-freeze.sha256').read_text().splitlines():
        expected,name=line.split('  ',1)
        frozen=root/'tests/frozen'/Path(name).name
        source=frozen if frozen.is_file() else root/name
        if hashlib.sha256(source.read_bytes()).hexdigest()!=expected:
            raise ValueError(f'Frozen input mismatch: {name}')
        path=work/name
        path.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(source,path)
    for name in ('corpus/archive/C2.txt','tests/first-look.mjs','tests/no-network.mjs'):
        path=work/name
        path.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(root/name,path)
    result=run(['node','--import','./tests/no-network.mjs','tests/first-look.mjs'],
               check=True,cwd=work,timeout=90,capture_output=True)
    if result.stdout!=(root/'evidence/first-look.json').read_bytes():
        raise ValueError('First-look evidence differs')
    replay=root/'evidence/prior-replay.json'
    if sys.argv[1:]==['--refresh-spans']:
        replay.write_bytes(result.stderr)
    if result.stderr!=replay.read_bytes():
        raise ValueError('Prior span replay differs')
    print('First-look results and pre-fix span replay reproduced byte for byte.')
