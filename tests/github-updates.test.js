'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto: crypto } = require('node:crypto');
const { deflateRawSync } = require('node:zlib');
const release = {
  tag_name: 'v1.1.17', draft: false, prerelease: false,
  assets: [{ name: 'halo-psa-extension-1.1.17.zip', state: 'uploaded', id: 14, size: 321, digest: 'sha256:' + 'a'.repeat(64) }],
};

function fixture() {
  const storage = { hpx_settings: {} };
  const context = vm.createContext({
    crypto, TextDecoder, Blob, DecompressionStream, AbortSignal, Uint8Array,
    chrome: {
      runtime: { getManifest: () => ({ version: '1.1.16', name: 'Halopsa' }), getURL: p => p },
      storage: { local: { get: async () => storage, set: async data => Object.assign(storage, data) } },
    },
  });
  for (const file of ['background/github-releases.js', 'options/update-package.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), context);
  }
  return { api: context.HPX_RELEASES, pkg: context.HPX_UPDATE_PACKAGE, storage, context };
}

test('only a stable tagged installation ZIP with a GitHub SHA-256 digest qualifies', () => {
  const { api } = fixture();
  assert.equal(api.parseRelease(release).version, '1.1.17');
  for (const bad of [{ draft: true }, { prerelease: true }, { tag_name: 'v1.1.18-beta' }, { tag_name: 'v1.1.18' },
    { assets: [{ ...release.assets[0], digest: null }] }, { assets: [{ ...release.assets[0], name: 'halo-psa-source-1.1.17.zip' }] }]) {
    assert.throws(() => api.parseRelease({ ...release, ...bad }));
  }
  assert.equal(api.newer('1.1.10', '1.1.9'), true);
  assert.equal(api.newer('1.1.16', '1.1.16'), false);
  assert.equal(api.newer('1.1.99', '1.2.0'), false);
});

test('checks coalesce across tabs, honor opt-out and cache, and never hide manual checks', async () => {
  const { api, context, storage } = fixture();
  let count = 0;
  context.fetch = async (url, opts) => {
    count++;
    assert.equal(url, 'https://api.github.com/repos/tigerhzu/halo-psa-extension/releases/latest');
    assert.equal(opts.credentials, 'omit');
    return Response.json(release);
  };
  await Promise.all([api.check(false), api.check(false)]);
  assert.equal((await api.check(false)).available, true);
  assert.equal(count, 1);
  storage.hpx_release.checkedAt -= 7 * 3600000;
  storage.hpx_settings.updateNotifications = false;
  assert.equal((await api.check(false)).available, undefined);
  assert.equal(count, 1);
  await api.check(true);
  assert.equal(count, 2);
  context.fetch = async () => new Response('', { status: 404 });
  const denied = await api.check(true);
  assert.equal(denied.ok, false);
  assert.match(denied.error, /找不到 GitHub 正式版/);
});

test('download rechecks version and rejects mismatched SHA-256 before unpacking', async () => {
  const { api, context } = fixture();
  context.fetch = async url => url.endsWith('latest') ? Response.json(release) : new Response(new Uint8Array(321));
  await assert.rejects(api.download('1.1.18'), /版本已變更/);
  await assert.rejects(api.download('1.1.17'), /SHA-256/);
});

test('public release checks and ZIP downloads never send credentials', async () => {
  const { api, context } = fixture();
  const bytes = Buffer.from('release asset');
  const asset = { ...release.assets[0], size: bytes.length, digest: 'sha256:' + await api.sha256(bytes) };
  const requests = [];
  context.fetch = async (url, options) => {
    requests.push({ url, options });
    return url.endsWith('latest') ? Response.json({ ...release, assets: [asset] }) : new Response(bytes);
  };
  assert.deepEqual(Buffer.from(await api.download('1.1.17')), bytes);
  assert.deepEqual(requests.map(r => r.url), [
    'https://api.github.com/repos/tigerhzu/halo-psa-extension/releases/latest',
    'https://api.github.com/repos/tigerhzu/halo-psa-extension/releases/assets/14',
  ]);
  for (const { options } of requests) {
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(Object.keys(options.headers), ['Accept']);
  }
});

async function packageFiles(api, version) {
  const data = new Map([
    ['manifest.json', Buffer.from(JSON.stringify({ name: 'Halopsa', version, manifest_version: 3,
      background: { service_worker: 'src/background/service-worker.js' }, options_ui: { page: 'src/options/options.html' } }))],
    ['src/options/options.html', Buffer.from('<title>Test</title>')],
    ['src/background/service-worker.js', Buffer.from('//' + version)],
    [version === '1.1.16' ? 'src/old.js' : 'src/new.js', Buffer.from('// demo')],
  ]);
  const files = {};
  for (const [key, bytes] of data) files[key] = await api.sha256(bytes);
  data.set('release-info.json', Buffer.from(JSON.stringify({ version, files })));
  return data;
}

// The updater reads local headers and the end record, never extracts from central-directory paths.
function archive(data) {
  const entries = [];
  for (const [key, bytes] of data) {
    const name = Buffer.from(key), compressed = deflateRawSync(bytes);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(bytes.length, 22);
    header.writeUInt16LE(name.length, 26);
    entries.push(header, name, compressed);
  }
  const footer = Buffer.alloc(22);
  footer.writeUInt32LE(0x06054b50);
  footer.writeUInt16LE(data.size, 10);
  footer.writeUInt32LE(Buffer.concat(entries).length, 16);
  return Buffer.concat([...entries, Buffer.from('504b0102', 'hex'), footer]);
}

test('unpacking checks every file hash and rejects traversal and case collisions', async () => {
  const { pkg, api } = fixture();
  const files = await packageFiles(api, '1.1.17');
  assert.equal((await pkg.unpack(archive(files), '1.1.17')).size, files.size);
  for (const key of ['src/../else.js', 'src/NEW.js', 'src/test.cmd', 'C:/demo.js', 'src/.git/config.js']) {
    const bad = new Map(files).set(key, Buffer.from('bad'));
    await assert.rejects(pkg.unpack(archive(bad), '1.1.17'), /路徑/);
  }
  files.set('src/new.js', Buffer.from('wrong'));
  await assert.rejects(pkg.unpack(archive(files), '1.1.17'), /驗證失敗/);
});

async function installation() {
  const { api, pkg, context } = fixture();
  const disk = await packageFiles(api, '1.1.16');
  const files = await packageFiles(api, '1.1.17');
  const info = disk.get('release-info.json');
  context.fetch = async () => new Response(info);
  const writes = [];
  function folder(prefix) {
    return {
      keys: () => disk.keys(),
      getDirectoryHandle: name => folder(prefix + name + '/'),
      removeEntry: name => disk.delete(prefix + name),
      getFileHandle(name, { create } = {}) {
        const key = prefix + name;
        if (!disk.has(key) && !create) throw new DOMException('missing', 'NotFoundError');
        return {
          getFile: () => new Blob([disk.get(key)]),
          createWritable: () => ({
            async abort() {}, async close() {},
            async write(bytes) {
              writes.push(key);
              if (key === 'manifest.json' && root.fail) throw new Error('read only');
              disk.set(key, Buffer.from(bytes));
            },
          }),
        };
      },
    };
  }
  const root = folder('');
  return { root, disk, writes, install: () => pkg.install(root, files) };
}

test('update keeps unrelated files and commits manifest last', async () => {
  const { install, disk, writes } = await installation();
  disk.set('pet/local.json', Buffer.from('custom'));
  await install();
  assert.equal(disk.get('pet/local.json').toString(), 'custom');
  assert.equal(disk.has('src/old.js'), false);
  assert.ok(disk.has('src/new.js'));
  assert.equal(writes.at(-1), 'manifest.json');
  assert.equal(JSON.parse(disk.get('manifest.json')).version, '1.1.17');
});

test('wrong folder or local edits stop before any write', async () => {
  for (const name of ['release-info.json', 'manifest.json', 'src/new.js', 'src/old.js', '.git']) {
    const { install, disk, writes } = await installation();
    disk.set(name, Buffer.from('edited'));
    await assert.rejects(install(), /資料夾|變更|Git/);
    assert.deepEqual(writes, []);
  }
});

test('failed manifest write restores replaced and removed files and removes additions', async () => {
  const { root, install, disk } = await installation();
  const original = new Map(disk);
  root.fail = true;
  await assert.rejects(install(), /保留原版/);
  assert.deepEqual(disk, original);
});
