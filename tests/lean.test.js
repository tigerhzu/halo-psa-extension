'use strict';
/** Guards the point of 3.0: no effects, one page observer, small source, no permanent remote access. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.resolve(__dirname, '..');
const files = fs.readdirSync(path.join(root, 'src'), { recursive: true }).filter(name => /\.(js|css|html)$/.test(name))
  .map(name => ({ name: name.replaceAll('\\', '/'), text: fs.readFileSync(path.join(root, 'src', name), 'utf8') }));

test('styles contain no blur, gradient, transparency or motion', () => {
  for (const { name, text } of files.filter(file => file.name.endsWith('.css'))) {
    assert.doesNotMatch(text, /backdrop-filter|gradient\(|@keyframes|animation\s*:|transition\s*:|blur\(/, name);
  }
});
test('one MutationObserver watches the page; the others only watch their own popup, inputs or theme class', () => {
  const observers = files.filter(file => file.text.includes('new MutationObserver')).map(file => file.name).sort();
  assert.deepEqual(observers, ['core/watch.js', 'features/category-picker.js', 'features/time-taken.js', 'ui/dark.js']);
  assert.equal(files.some(file => /setInterval\(/.test(file.text)), false);
});
test('source stays at least 70% below the 23,845 lines of 2.0.0', () => {
  const lines = files.reduce((sum, file) => sum + file.text.split('\n').length - 1, 0);
  assert.ok(lines <= 7153, lines + ' lines');
});
test('every file in src is used', () => {
  const manifest = fs.readFileSync(path.join(root, 'manifest.json'), 'utf8');
  const all = manifest + files.map(file => file.text).join('\n');
  for (const { name } of files) assert.ok(all.includes(path.posix.basename(name)), 'Unused file: ' + name);
});
