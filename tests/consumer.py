"""Verify generated snapshots and exercise an isolated native release consumer."""
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
wasm = Path(os.environ['HEMOCORE_BROWSER_WASM']).resolve(strict=True)
manifest = 'Package { name: "consumer", toolchain: "0.0.28", entry: "consumer.main" }\n'
sources = {'cache.blood', 'config.blood', 'http.blood', 'index.blood', 'log.blood', 'metrics.blood'}
web = {'search.css', 'search.js', 'ui.css', 'ui.js'}
main = r"""namespace consumer

pub fn main() -> u8 fails { std.sys.IoError, std.Malformed } {
    provide { std.sys.Host } {
        if std.sys.Fs.exists("page")? {
            std.sys.Stdio.write_out(hemocore.ui.STYLE)?
            std.sys.Stdio.write_out(hemocore.ui.SCRIPT)?
            return 0
        }
        if std.sys.Fs.exists("state")? {
            let raw = std.sys.Fs.read_text("state")?
            let .Some(rec) = hemocore.cache.reopen(raw, "test", 4, 2) else { return 2 }
            let .Some(rows) = hemocore.metrics.restore(rec.payload, 2) else { return 3 }
            if rows.len() != 1 || rows[0].value != 42 { return 4 }
            std.sys.Stdio.write_out(hemocore.http.health(true).body)?
            return 0
        }
        let rows: Vec<hemocore.metrics.Sample> = []
        let .Some(value) = hemocore.config.bounded("42", 0, 100) else { return 5 }
        if !hemocore.metrics.append(mut rows, hemocore.metrics.Sample { at: 3, value }, 2) { return 6 }
        let .Some(data) = hemocore.cache.pack("test", 3, std.json.encode(rows)) else { return 7 }
        std.sys.write_text("state", data)?
        std.sys.Stdio.write_out(hemocore.log.line(.Storage, 201, 0, "fixture"))?
        0
    }
}
"""

def run(cwd, *args, code=0):
    result = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
    assert result.returncode == code, (result, result.stdout, result.stderr)
    return result


def verify_snapshot(app, flags, files):
    app.mkdir()
    (app / 'package.blood').write_text(manifest)
    snapshot = app / 'hemocore'
    snap = (sys.executable, root / 'snapshot.py', app, *flags)
    if flags:
        assert 'required with' in run(app, *snap, code=2).stderr
        snap = (*snap, '--browser-wasm', wasm)
    digest = run(app, *snap).stdout.strip()
    sums = (snapshot / 'SHA256SUMS').read_bytes()
    assert {p.name for p in snapshot.iterdir()} == files | {'SHA256SUMS'}
    assert [line.split('  ', 1)[1] for line in sums.decode().splitlines()] == sorted(files)
    assert sha256(sums).hexdigest() == digest
    run(snapshot, 'sha256sum', '--check', '--strict', 'SHA256SUMS')
    assert run(app, *snap, '--check').stdout.strip() == digest
    print(f'{app.name} snapshot verified: {digest}')
    return snap, snapshot, digest


with TemporaryDirectory() as work:
    work = Path(work)
    verify_snapshot(work / 'plain', (), sources)
    verify_snapshot(work / 'web', ('--web',), sources | web)
    verify_snapshot(work / 'page', ('--page',), sources | {'ui.blood'})
    app = work / 'combined'
    snap, snapshot, digest = verify_snapshot(app, ('--web', '--page'), sources | web | {'ui.blood'})

    assert 'refusing to overwrite' in run(app, *snap, code=2).stderr
    asset = snapshot / 'search.js'
    asset.write_bytes(b'modified')
    run(snapshot, 'sha256sum', '--check', '--strict', 'SHA256SUMS', code=1)
    assert 'snapshot mismatch: search.js' in run(app, *snap, '--check', code=2).stderr
    assert asset.read_bytes() == b'modified'
    snapshot.rename(work / 'previous')
    assert run(app, *snap).stdout.strip() == digest
    assert run(app, *snap, '--check').stdout.strip() == digest

    (app / 'main.blood').write_text(main)
    run(app, 'blood', 'check')
    run(app, 'blood', 'lint')
    run(app, 'blood', 'build', '--release', '-o', 'demo')
    assert json.loads(run(app, './demo').stdout)['detail'] == '[redacted]'
    assert json.loads(run(app, './demo').stdout) == {'ok': True}
    (app / 'state').write_text('{')
    run(app, './demo', code=2)
    (app / 'page').touch()
    css = (root / 'assets/ui.css').read_text()
    js = (snapshot / 'ui.js').read_text()
    assert run(app, './demo').stdout == f'<style>\n{css}</style>\n<script>\n{js}</script>\n'
    if os.environ.get('HEMOCORE_PAGE_EXPORT'):
        Path(os.environ['HEMOCORE_PAGE_EXPORT']).write_text(run(app, './demo').stdout)
    assert not (app / 'package.lock').exists()
    print('release, restart, corruption, embedded assets, drift and repeat snapshot OK')
