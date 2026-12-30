// Bakes soft shadows for the mothership with Blender. Run again after changing src/carrier.ts or src/carrier-kit.ts.
// Needs Blender as a Python module: python -m venv v && v/bin/pip install bpy numpy, then: node tools/bake-carrier.mjs v/bin/python
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const python = process.argv[2] ?? 'python3', folder = mkdtempSync(join(tmpdir(), 'carrier-'));
const server = await createServer({ server: { port: 5207 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage();
await page.goto('http://localhost:5207/icon-180.png');
const names = await page.evaluate(async () => {
  const { sections } = await import('/src/carrier.ts');
  window.shapes = sections();
  return Object.keys(window.shapes);
});
for (const name of names) for (const [kind, attribute] of [['places', 'position'], ['ways', 'normal']]) {
  const text = await page.evaluate(([n, a]) => {
    const bytes = new Uint8Array(new Float32Array(window.shapes[n].attributes[a].array).buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  }, [name, attribute]);
  writeFileSync(join(folder, `${name}.${kind}`), Buffer.from(text, 'base64'));
}
await browser.close();
await server.close();
execFileSync(python, ['tools/blender/bake-shade.py', folder, names.join(','), 'src/scans/carrier-shade.bin'], { stdio: 'inherit' });
