import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works in any folder of any site
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 },
  plugins: [{
    name: 'offline',
    apply: 'build',
    // After the build, write a service worker that lists every file.
    closeBundle() {
      const files = (readdirSync('dist', { recursive: true, withFileTypes: true }))
        .filter(f => f.isFile() && f.name !== 'sw.js').map(f => relative('dist', join(f.parentPath, f.name))).sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join('dist', f)));
      const list = ['./', ...files.filter(f => f !== 'index.html').map(f => './' + f)];
      const template = readFileSync('src/sw-template.js', 'utf8');
      writeFileSync('dist/sw.js', template.replace('__VERSION__', hash.update(template).digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list, null, 1)));
    },
  }],
});
