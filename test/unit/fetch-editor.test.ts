import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { zipSync } from 'fflate';

test('fetch-editor preserves paths in flat and wrapped ZIPs', (t) => {
    // Copy the CLI so it resolves fflate here and never replaces the developer's editor.
    const root = mkdtempSync(join(import.meta.dirname, 'editor-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, 'scripts'));
    mkdirSync(join(root, 'src'));
    for (const file of ['scripts/fetch-editor.mjs', 'scripts/build.mjs', 'src/elpx.ts']) {
        copyFileSync(new URL(`../../${file}`, import.meta.url), join(root, file));
    }
    const install = (files: Record<string, Uint8Array>) => {
        writeFileSync(join(root, 'editor.zip'), zipSync(files));
        return spawnSync(process.execPath, ['scripts/fetch-editor.mjs', 'editor.zip'], { cwd: root, encoding: 'utf8' });
    };
    const page = Buffer.from('editor');
    const asset = Buffer.from('asset');
    for (const prefix of ['static/', 'editor-v4/', '']) {
        const result = install({ [`${prefix}index.html`]: page, [`${prefix}static/app.js`]: asset });
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(readFileSync(join(root, 'editor/index.html')), page);
        assert.deepEqual(readFileSync(join(root, 'editor/static/app.js')), asset);
    }

    assert.equal(install({ 'one/index.html': page, 'two/index.html': page }).status, 1);
    assert.equal(install({ 'app.js': asset }).status, 1);
    assert.equal(install({ 'index.html': asset, 'static/../bad': asset }).status, 1);
    assert.equal(install({ 'index.html': asset, 'static\\bad': asset }).status, 1);
    assert.equal(spawnSync(process.execPath, ['scripts/fetch-editor.mjs', 'editor'], { cwd: root }).status, 1);
    assert.deepEqual(readFileSync(join(root, 'editor/index.html')), page);

    // A local build must not inject an unreviewed module into the app that holds the token.
    mkdirSync(join(root, 'editor/app/embedding'), { recursive: true });
    writeFileSync(join(root, 'editor/app/embedding/EmbeddingClient.js'), asset);
    const build = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: root, encoding: 'utf8' });
    assert.equal(build.status, 1);
    assert.match(build.stderr, /Incompatible editor client/);
});
