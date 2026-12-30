import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const distRoot = join(repoRoot, 'dist');
const errors = [];

const required = [
  'index.html',
  '404.html',
  'site.css',
  'intake.js',
  'work/index.html',
  'services/index.html',
  'contact/index.html',
  'robots.txt'
];

const forbidden = [
  'layout',
  'sections',
  'snippets',
  'templates',
  'blocks',
  'config',
  'locales',
  'functions'
];

function fail(message) {
  errors.push(message);
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

function htmlFiles() {
  return walk(distRoot).filter((file) => extname(file) === '.html');
}

function collectIds(html) {
  const ids = new Set();
  const pattern = /\bid\s*=\s*("([^"]*)"|'([^']*)')/gi;
  let match;
  while ((match = pattern.exec(html))) ids.add(match[2] ?? match[3] ?? '');
  return ids;
}

function collectRefs(html) {
  const refs = [];
  const pattern = /\b(?:href|src|action)\s*=\s*("([^"]*)"|'([^']*)')/gi;
  let match;
  while ((match = pattern.exec(html))) refs.push(match[2] ?? match[3] ?? '');
  return refs;
}

function checkHtml(file, html) {
  const rel = relative(distRoot, file);
  if (!/^<!DOCTYPE html>/i.test(html.trim())) fail(`${rel}: missing <!DOCTYPE html>`);
  if (!/<html\b[^>]*\blang\s*=\s*["'][^"']+["']/i.test(html)) fail(`${rel}: missing html lang`);
  if (!/<meta\b[^>]*charset\s*=\s*["']?utf-8["']?/i.test(html)) fail(`${rel}: missing utf-8 charset`);
  if (!/<meta\b[^>]*name\s*=\s*["']viewport["']/i.test(html)) fail(`${rel}: missing viewport`);
  const title = html.match(/<title>([^<]*)<\/title>/i);
  if (!title || !title[1].trim()) fail(`${rel}: missing title`);
  for (const tag of ['html', 'head', 'body']) {
    const open = (html.match(new RegExp(`<${tag}\\b`, 'gi')) || []).length;
    const close = (html.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
    if (open !== 1 || close !== 1) fail(`${rel}: expected one <${tag}> element`);
  }

  const ids = [...html.matchAll(/\bid\s*=\s*("([^"]*)"|'([^']*)')/gi)].map((match) => match[2] ?? match[3] ?? '');
  const seen = new Set();
  for (const id of ids) {
    if (!id) fail(`${rel}: empty id`);
    else if (seen.has(id)) fail(`${rel}: duplicate id "${id}"`);
    seen.add(id);
  }

  const images = html.matchAll(/<img\b[^>]*>/gi);
  for (const image of images) {
    if (!/\balt\s*=/.test(image[0])) fail(`${rel}: image missing alt`);
  }
}

function isExternal(url) {
  return /^(https?:)?\/\//i.test(url);
}

function pageBase(file) {
  const rel = relative(distRoot, file).split(sep).join('/');
  if (rel === 'index.html') return 'https://tinandtopo.com/';
  if (rel.endsWith('/index.html')) return 'https://tinandtopo.com/' + rel.slice(0, -'index.html'.length);
  return 'https://tinandtopo.com/' + rel;
}

function toInternalPath(url, base) {
  if (url.startsWith('mailto:') || url.startsWith('tel:') || url.startsWith('data:') || url.startsWith('javascript:')) {
    return { skip: true };
  }
  if (url.startsWith('#')) return { path: null, hash: url.slice(1) };

  let parsed;
  try {
    parsed = new URL(url, base);
  } catch {
    return { invalid: true };
  }

  if (isExternal(url) || url.startsWith('//')) {
    const host = parsed.hostname.replace(/\.$/, '').toLowerCase();
    if (host !== 'tinandtopo.com' && host !== 'www.tinandtopo.com') {
      return { skip: true };
    }
  }

  try {
    return {
      path: decodeURIComponent(parsed.pathname || '/'),
      hash: parsed.hash ? decodeURIComponent(parsed.hash.slice(1)) : ''
    };
  } catch {
    return { invalid: true };
  }
}

function resolveDistFile(urlPath) {
  if (urlPath.startsWith('/api/')) return { functionPath: true };
  const cleaned = urlPath.split('?')[0];
  const absolute = resolve(distRoot, '.' + cleaned);
  if (absolute !== distRoot && !absolute.startsWith(distRoot + sep)) return { missing: true };
  if (existsSync(absolute) && statSync(absolute).isDirectory()) {
    const index = join(absolute, 'index.html');
    return existsSync(index) ? { file: index } : { missing: true };
  }
  if (existsSync(absolute) && statSync(absolute).isFile()) return { file: absolute };
  if (!extname(absolute) && existsSync(absolute + '.html')) return { file: absolute + '.html' };
  return { missing: true };
}

if (!existsSync(distRoot)) {
  console.error('dist/ is missing. Run node scripts/build-studio-site.mjs first.');
  process.exit(1);
}

for (const file of required) {
  if (!existsSync(join(distRoot, file))) fail(`dist/${file} is missing`);
}

for (const name of forbidden) {
  if (existsSync(join(distRoot, name))) fail(`dist/${name} should not be published`);
}

const pages = htmlFiles();
if (pages.length === 0) fail('dist/ contains no HTML files');

const idsByFile = new Map();
for (const file of pages) {
  const html = readFileSync(file, 'utf8');
  checkHtml(file, html);
  idsByFile.set(file, collectIds(html));
}

for (const file of pages) {
  const html = readFileSync(file, 'utf8');
  const rel = relative(distRoot, file);
  for (const ref of collectRefs(html)) {
    if (!ref) {
      fail(`${rel}: empty link`);
      continue;
    }
    const target = toInternalPath(ref, pageBase(file));
    if (target.skip) continue;
    if (target.invalid) {
      fail(`${rel}: invalid link ${ref}`);
      continue;
    }

    let targetFile = file;
    if (target.path) {
      const resolved = resolveDistFile(target.path);
      if (resolved.functionPath) continue;
      if (resolved.missing) {
        fail(`${rel}: missing internal link ${ref}`);
        continue;
      }
      targetFile = resolved.file;
    }

    if (target.hash) {
      const ids = idsByFile.get(targetFile) || collectIds(readFileSync(targetFile, 'utf8'));
      if (!ids.has(target.hash)) fail(`${rel}: missing fragment #${target.hash} for ${ref}`);
    }
  }
}

if (errors.length) {
  for (const error of errors) console.error(error);
  console.error(`${errors.length} studio site check(s) failed`);
  process.exit(1);
}

console.log(`Studio site checks passed for ${pages.length} HTML files`);
