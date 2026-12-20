// SPDX-License-Identifier: Apache-2.0
// Vendor the shared smoothing core from a git tag into vendor/smoothing-core/ (never copy-paste, never edit the copy).
// Usage: node scripts/vendor-core.mjs [tag] [path-to-smoothing-core-repo]   (default v1.0.0, C:/dev/GitHub/smoothing-core)
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tag = process.argv[2] || 'v1.0.0';
const repo = process.argv[3] || 'C:/dev/GitHub/smoothing-core';
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 });
const sha = git('rev-list', '-n', '1', tag).trim();
const out = join(root, 'vendor', 'smoothing-core');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.js'), git('show', `${tag}:src/index.js`));
writeFileSync(join(out, 'LICENSE'), git('show', `${tag}:LICENSE`));
writeFileSync(join(out, 'VERSION'), `smoothing-core ${tag}\ncommit ${sha}\nvendored by scripts/vendor-core.mjs. Do not edit; change the core repo, tag it, and re-vendor.\n`);
console.log(`smoothing-core ${tag} (${sha.slice(0, 7)}) vendored`);
