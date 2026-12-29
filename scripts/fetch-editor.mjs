// Install the editor from a trusted local directory/ZIP or the reviewed source commit.
// Switch back to a checksum-pinned static release once it ships the isolated preview and client.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { readZip } from '../src/elpx.ts';

const REVISION = 'd7d78d97f03a555b5cc7aa2d1bc00a68ec42b091';
const out = join(import.meta.dirname, '..', 'editor');
const source = process.argv[2];

function installDirectory(directory) {
    const path = realpathSync(directory);
    if (path === out || path.startsWith(out + sep) || out.startsWith(path + sep)) throw new Error('Editor source overlaps the install directory');
    if (!statSync(join(directory, 'index.html')).isFile()) throw new Error('Expected editor index.html');
    rmSync(out, { recursive: true, force: true });
    cpSync(directory, out, { recursive: true });
}

if (!source) {
    const cwd = mkdtempSync(join(tmpdir(), 'exelearning-'));
    const run = (cmd, ...args) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
    try {
        run('git', 'init', '-q');
        run('git', 'fetch', '--depth=1', 'https://github.com/ateeducacion/exelearning.git', REVISION);
        run('git', '-c', 'core.autocrlf=false', 'checkout', '-q', '--detach', REVISION);
        run('bun', 'install', '--frozen-lockfile');
        run('bun', 'run', 'build:static');
        installDirectory(join(cwd, 'dist/static'));
    } finally {
        rmSync(cwd, { recursive: true, force: true });
    }
} else if (statSync(source).isDirectory()) {
    installDirectory(source);
} else {
    // Detect the root once. A flat build can have a real static/ assets directory.
    const files = readZip(readFileSync(source));
    const names = Object.keys(files);
    let prefix = '';
    if (!files['index.html']) {
        const pages = names.filter(name => /^[^/]+\/index\.html$/.test(name));
        if (pages.length !== 1) throw new Error('Expected index.html at the ZIP root or in one top-level folder');
        prefix = `${dirname(pages[0])}/`;
    }
    rmSync(out, { recursive: true, force: true });
    for (const name of names) {
        if (!name.startsWith(prefix)) continue;
        const rel = name.slice(prefix.length);
        mkdirSync(dirname(join(out, rel)), { recursive: true });
        writeFileSync(join(out, rel), files[name]);
    }
}
statSync(join(out, 'index.html'));
console.log(`eXeLearning editor ${source ?? REVISION} installed in ${out}`);
