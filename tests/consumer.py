"""Exercise a native consumer in isolation, including a second process reopening disk bytes."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
main = r"""namespace consumer

pub fn main() -> u8 fails { std.sys.IoError, std.Malformed } {
    provide { std.sys.Host } {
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
with TemporaryDirectory() as work:
    app = Path(work)
    (app / 'package.blood').write_text('Package { name: "consumer", toolchain: "0.0.25", entry: "consumer.main" }\n')
    (app / 'main.blood').write_text(main)
    def run(*args, code=0):
        result = subprocess.run(args, cwd=app, capture_output=True, text=True)
        assert result.returncode == code, (result, result.stdout, result.stderr)
        return result.stdout.strip()
    snap = (sys.executable, root / 'snapshot.py', app, '--web')
    digest = run(*snap)
    assert run(*snap, '--check') == digest
    run(*snap, code=2)
    run('blood', 'check')
    run('blood', 'lint')
    run('blood', 'build', '--release', '-o', 'demo')
    assert json.loads(run('./demo'))['detail'] == '[redacted]'
    assert json.loads(run('./demo')) == {'ok': True}
    (app / 'state').write_text('{')
    run('./demo', code=2)
    (app / 'hemocore/search.js').write_text('modified')
    run(*snap, '--check', code=2)
    assert (app / 'hemocore/search.js').read_text() == 'modified'
    (app / 'hemocore').rename(app / 'previous')
    assert run(*snap) == digest
    print('release, restart, corruption, drift and repeat snapshot OK:', digest)
