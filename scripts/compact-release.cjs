'use strict';
// Only process the release builder's disposable copy. MV3 scripts retain their
// paths, scope and execution order, including classic worker imports.
const fs = require('node:fs');
const path = require('node:path');
const { minify_sync } = require('terser');
const root = fs.realpathSync(process.argv[2]);
const output = fs.realpathSync(path.join(__dirname, '..', 'release'));
if (!/^stage-[\w-]+\/src$/.test(path.relative(output, root).replaceAll('\\', '/'))) {
  throw new Error('Expected a temporary release staging directory');
}
for (const name of fs.readdirSync(root, { recursive: true })) {
  if (!name.endsWith('.js')) continue;
  const file = path.join(root, name);
  const source = fs.readFileSync(file, 'utf8');
  const { code } = minify_sync(source, {
    ecma: 2022,
    toplevel: false,
    format: { comments: /@license|@preserve|copyright|^!/i, quote_style: 1, max_line_len: 320 },
  });
  if (!code) throw new Error('Empty script: ' + name);
  fs.writeFileSync(file, code + '\n');
}
