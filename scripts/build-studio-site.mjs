import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');

const files = [
  'index.html',
  '404.html',
  'site.css',
  'intake.js',
  '_headers',
  'CNAME'
];

const dirs = [
  'contact',
  'services',
  'work',
  'media'
];

const favicons = [
  'favicon.ico',
  'tin-topo_v2_convex_favicon_primary_transparent.svg',
  'tin-topo_v2_convex_favicon_primary_transparent_32px.png',
  'tin-topo_v2_convex_favicon_primary_transparent_16px.png',
  'tin-topo_v2_convex_favicon_primary_light-bg_180px.png'
];

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const file of files) {
  await cp(join(root, file), join(out, file));
}

for (const dir of dirs) {
  await cp(join(root, dir), join(out, dir), { recursive: true });
}

await mkdir(join(out, 'assets', 'tt_favicon'), { recursive: true });
await cp(join(root, 'assets', 'tt_favicon'), join(out, 'assets', 'tt_favicon'), { recursive: true });

for (const file of favicons) {
  await cp(join(root, 'assets', file), join(out, 'assets', file));
}

await writeFile(
  join(out, 'robots.txt'),
  'User-agent: *\nAllow: /\nSitemap: https://tinandtopo.com/\n'
);

console.log('Studio site written to dist/');
