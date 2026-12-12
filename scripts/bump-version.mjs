/**
 * Auto-bump cache-busting version in package.json and index.html (CSS, favicon, entry script & ES importmap).
 * Usage:
 *   npm run bump            -> increments patch version (e.g. 2.0.1 -> 2.0.2)
 *   npm run bump -- 2.1.0   -> sets explicit version
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkgPath = path.join(rootDir, 'package.json');
const indexPath = path.join(rootDir, 'index.html');
const jsDir = path.join(rootDir, 'js');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const argVer = process.argv[2];

let nextVersion;
if (argVer) {
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(argVer)) {
    console.error(`Invalid version "${argVer}". Expected semver like 2.1.0`);
    process.exit(1);
  }
  nextVersion = argVer;
} else {
  const parts = String(pkg.version || '2.0.0').split('.').map(n => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  nextVersion = parts.join('.');
}

// Build complete importmap for all js/*.js modules
const jsFiles = fs.readdirSync(jsDir)
  .filter(f => f.endsWith('.js'))
  .sort();

const importsObj = {};
for (const file of jsFiles) {
  importsObj[`./js/${file}`] = `./js/${file}?v=${nextVersion}`;
}

const importMapJson = JSON.stringify({ imports: importsObj }, null, 2)
  .split('\n')
  .map(line => `    ${line}`)
  .join('\n');

const importMapBlock = `  <script type="importmap">\n${importMapJson}\n  </script>`;

let html = fs.readFileSync(indexPath, 'utf8');

// Update or insert <script type="importmap">
const importMapRegex = /[ \t]*<script type="importmap">[\s\S]*?<\/script>/;
if (importMapRegex.test(html)) {
  html = html.replace(importMapRegex, importMapBlock);
} else {
  html = html.replace('</head>', `${importMapBlock}\n</head>`);
}

// Update favicon, stylesheet, and entry module script query versions
html = html.replace(/(href="favicon\.svg)(?:\?v=[^"]*)?(")/g, `$1?v=${nextVersion}$2`);
html = html.replace(/(href="style\.css)(?:\?v=[^"]*)?(")/g, `$1?v=${nextVersion}$2`);
html = html.replace(/(src="js\/app\.js)(?:\?v=[^"]*)?(")/g, `$1?v=${nextVersion}$2`);

pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
fs.writeFileSync(indexPath, html, 'utf8');

console.log(`Updated cache-busting version to v${nextVersion} (${jsFiles.length} JS modules mapped in index.html)`);
