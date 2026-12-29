// Build dist/: the app, the official editor (editor/) and editor/embed.html (editor + embedding
// config + adapter). APP_ORIGINS lists the app origins allowed to embed and drive the editor.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as esbuild from 'esbuild';

const appOrigins = (process.env.APP_ORIGINS ?? 'https://github.exelearning.dev').split(',');
if (appOrigins.some((origin) => !/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)) throw new Error('Expected exact APP_ORIGINS');
if (!existsSync('editor/index.html')) await import('./fetch-editor.mjs');

// This is the only editor module bundled on the app origin, where the GitHub token lives.
const client = 'editor/app/embedding/EmbeddingClient.js';
const digest = '6fa4a1f1f8ad0a3bfc4c21bc12e3311f0f899469516a7fd78f73f05be989dd7e';
if (!existsSync(client) || createHash('sha256').update(readFileSync(client)).digest('hex') !== digest) {
    throw new Error('Incompatible editor client. Run npm run fetch-editor to install the reviewed build.');
}

rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });
cpSync('editor', 'dist/editor', { recursive: true });

const config = {
    basePath: '/editor', // the static editor lives under /editor/ on its own origin
    parentOrigin: appOrigins[0],
    trustedOrigins: appOrigins,
    // The app owns opening and saving.
    hideUI: { fileMenu: true, saveButton: true, userMenu: true },
};
const html = readFileSync('editor/index.html', 'utf8')
    // Must run before any editor script reads it.
    .replace(/<head>/i, `<head><base href="/editor/">\n<script>window.__EXE_EMBEDDING_CONFIG__ = ${JSON.stringify(config)};</script>`)
    .replace(/<\/body>/i, '<script src="./embed-adapter.js"></script>\n</body>');
if (!html.includes('__EXE_EMBEDDING_CONFIG__') || !html.includes('embed-adapter.js')) throw new Error('Unexpected editor/index.html');
writeFileSync('dist/editor/embed.html', html);

// Security headers for the editor files (served without the Worker). Only the app may frame it,
// and the project content it renders cannot send data anywhere with fetch/XHR.
writeFileSync(
    'dist/_headers',
    `/editor/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' blob: data: https:; object-src 'none'; frame-ancestors ${appOrigins.join(' ')}
`,
);

await esbuild.build({
    entryPoints: { app: 'src/app/main.ts', 'auth-callback': 'src/app/auth-callback.ts', setup: 'src/app/setup.ts', 'editor/embed-adapter': 'src/editor/adapter.ts' },
    outdir: 'dist',
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    logLevel: 'info',
});
