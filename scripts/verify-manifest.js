'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
const resources = [
  manifest.background.service_worker,
  manifest.options_ui.page,
  ...Object.values(manifest.icons),
  ...Object.values(manifest.action.default_icon),
  ...manifest.content_scripts.flatMap(entry => [...(entry.js || []), ...(entry.css || [])]),
  ...manifest.web_accessible_resources.flatMap(entry => entry.resources),
];
for (const resource of resources) {
  assert.ok(!path.isAbsolute(resource) && !resource.split('/').includes('..'), 'Unsafe manifest resource: ' + resource);
  const candidate = path.join(root, resource.replace(/\/\*$/, ''));
  assert.ok(fs.existsSync(candidate), 'Missing manifest resource: ' + resource);
}
const [early, bridges, tools] = manifest.content_scripts;
assert.equal(early.run_at, 'document_start');
assert.equal(early.js[0], 'src/core/namespace.js');
assert.equal(early.js[early.js.length - 1], 'src/start.js');
assert.equal(bridges.world, 'MAIN');
assert.equal(tools.js[tools.js.length - 1], 'src/content.js');
const options = fs.readFileSync(path.join(root, manifest.options_ui.page), 'utf8');
const worker = fs.readFileSync(path.join(root, manifest.background.service_worker), 'utf8');
for (const [, file] of options.matchAll(/<script src="([^"]+)"/g)) {
  assert.ok(fs.existsSync(path.join(root, path.dirname(manifest.options_ui.page), file)), 'Missing settings script: ' + file);
}
for (const [, file] of worker.matchAll(/importScripts\('([^']+)'\)/g)) {
  assert.ok(fs.existsSync(path.join(root, file)), 'Missing worker import: ' + file);
}
assert.equal(manifest.content_scripts.filter(entry => entry.world === 'MAIN').length, 1);
assert.deepEqual(manifest.permissions, ['storage']);
assert.deepEqual([...(manifest.host_permissions || []), ...(manifest.optional_host_permissions || [])], [], 'No remote host grants');
console.log('Manifest verified: ' + resources.length + ' resource references; namespace/entry order and MAIN bridge group are valid.');
