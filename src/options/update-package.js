// Only the ZIP layout produced by scripts/build-release.py is supported.
(function () {
  'use strict';
  const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const hash = bytes => HPX_RELEASES.sha256(bytes);
  const limit = 96 * 1024 * 1024;

  function allowed(path) {
    if (/^(?:manifest\.json|release-info\.json|安裝說明\.txt|README\.md|RELEASE-NOTES\.md|docs\/(?:HALO-WRITE-API|PERFORMANCE)\.md|(?:LICENSE|NOTICE|COPYING)(?:\.(?:txt|md))?)$/.test(path)) return true;
    return /^(?:src|assets|pet)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:js|html|css|svg|png|webp|jpe?g|gif|json|md)$/i.test(path);
  }

  async function inflate(bytes, size) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const result = new Uint8Array(size);
    let pos = 0;
    const reader = stream.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (pos + value.length > size) {
        await reader.cancel();
        throw new Error('解壓大小超出預期。');
      }
      result.set(value, pos);
      pos += value.length;
    }
    if (pos !== size) throw new Error('安裝檔不完整。');
    return result;
  }

  function inventory(info, version) {
    const entries = Object.entries(info.files || {});
    if (info.version !== version || !entries.length || entries.length > 2000 ||
        !info.files['manifest.json'] || !info.files['src/background/service-worker.js'] ||
        entries.some(([path, digest]) => !allowed(path) || path === 'release-info.json' || !/^[a-f0-9]{64}$/.test(digest))) {
      throw new Error('安裝包版本或檔案清單不符。');
    }
    return info.files;
  }

  async function unpack(bytes, version) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = pos => view.getUint16(pos, true);
    const u32 = pos => view.getUint32(pos, true);
    const files = new Map(), seen = new Set();
    let offset = 0, total = 0;
    while (u32(offset) === 0x04034b50) {
      const flags = u16(offset + 6), method = u16(offset + 8);
      const compressed = u32(offset + 18), size = u32(offset + 22);
      const start = offset + 30, end = start + u16(offset + 26);
      const path = decode(bytes.subarray(start, end));
      const body = end + u16(offset + 28);
      offset = body + compressed;
      total += size;
      if ((flags & ~0x800) || method !== 8 || offset > bytes.length || total > limit ||
          files.size >= 2000 || !allowed(path) || seen.has(path.toLowerCase())) {
        throw new Error('安裝包包含不支援的路徑或壓縮格式。');
      }
      seen.add(path.toLowerCase());
      files.set(path, await inflate(bytes.subarray(body, offset), size));
    }
    const footer = bytes.length - 22;
    if (u32(offset) !== 0x02014b50 || u32(footer) !== 0x06054b50 ||
        u32(footer + 16) !== offset || u16(footer + 10) !== files.size) throw new Error('安裝包結構不完整。');
    const manifest = JSON.parse(decode(files.get('manifest.json')));
    const list = inventory(JSON.parse(decode(files.get('release-info.json'))), version);
    if (manifest.name !== chrome.runtime.getManifest().name || manifest.manifest_version !== 3 ||
        manifest.version !== version || Object.keys(list).length + 1 !== files.size) {
      throw new Error('這不是對應版本的 Halo Companion 安裝包。');
    }
    const required = [
      manifest.background?.service_worker, manifest.options_ui?.page,
      ...Object.values(manifest.icons || {}), ...Object.values(manifest.action?.default_icon || {}),
      ...(manifest.content_scripts || []).flatMap(group => [...(group.js || []), ...(group.css || [])]),
      ...(manifest.web_accessible_resources || []).flatMap(group => group.resources).filter(p => !p.endsWith('/*')),
    ];
    if (required.some(path => !files.has(path))) throw new Error('安裝包缺少必要的擴充功能檔案。');
    for (const [path, expected] of Object.entries(list)) {
      if (!files.has(path) || await hash(files.get(path)) !== expected) throw new Error('檔案驗證失敗：' + path);
    }
    return files;
  }

  async function locate(root, path, create) {
    const parts = path.split('/');
    const name = parts.pop();
    let folder = root;
    for (const part of parts) folder = await folder.getDirectoryHandle(part, { create });
    return { folder, name };
  }

  async function read(root, path) {
    try {
      const { folder, name } = await locate(root, path, false);
      const file = await (await folder.getFileHandle(name)).getFile();
      if (file.size > limit) throw new Error('本機檔案過大，已停止更新。');
      return new Uint8Array(await file.arrayBuffer());
    } catch (error) {
      if (error.name === 'NotFoundError') return null;
      throw error;
    }
  }

  async function write(root, path, bytes) {
    const { folder, name } = await locate(root, path, true);
    if (!bytes) {
      try { await folder.removeEntry(name); }
      catch (error) { if (error.name !== 'NotFoundError') throw error; }
      return;
    }
    const handle = await folder.getFileHandle(name, { create: true });
    const stream = await handle.createWritable();
    try {
      await stream.write(bytes);
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => {});
      throw error;
    }
  }

  async function install(root, files) {
    const current = chrome.runtime.getManifest().version;
    const next = JSON.parse(decode(files.get('manifest.json'))).version;
    if (!HPX_RELEASES.newer(next, current)) throw new Error('已停止重複安裝或降版。');
    const info = await read(root, 'release-info.json');
    const packaged = await fetch(chrome.runtime.getURL('release-info.json'), { cache: 'no-store' });
    if (!info || !packaged.ok || await hash(info) !== await hash(await packaged.arrayBuffer())) {
      throw new Error('請選取目前使用的安裝包資料夾，內含 manifest.json 和 release-info.json。');
    }
    for await (const name of root.keys()) {
      if (name.toLowerCase() === '.git') throw new Error('無法更新 Git 工作目錄，請選取解壓後的安裝資料夾。');
    }
    const old = inventory(JSON.parse(decode(info)), current);
    const changes = [];
    const paths = new Set([...Object.keys(old), ...files.keys()]);
    paths.delete('manifest.json');
    paths.delete('release-info.json');
    // Never touch unrelated local files. Validate every path before the first write.
    for (const path of [...paths, 'release-info.json', 'manifest.json']) {
      const before = path === 'release-info.json' ? info : await read(root, path);
      const after = files.get(path);
      const actual = before && await hash(before);
      if (path !== 'release-info.json' && actual !== (old[path] || null)) {
        throw new Error('本機檔案有變更，已停止更新：' + path);
      }
      if (!after || actual !== await hash(after)) changes.push({ path, before, after });
    }
    const attempted = [];
    try {
      for (const change of changes) {
        attempted.push(change);
        await write(root, change.path, change.after);
      }
    } catch {
      let restored = true;
      for (const { path, before } of attempted.reverse()) {
        try {
          const now = await read(root, path);
          if ((now && await hash(now)) !== (before && await hash(before))) await write(root, path, before);
        } catch { restored = false; }
      }
      throw new Error(restored ? '寫入失敗，已保留原版。請確認資料夾權限或手動安裝。' :
        '無法完整還原，請先以原版 ZIP 覆蓋安裝資料夾，再重新載入。');
    }
  }

  globalThis.HPX_UPDATE_PACKAGE = { unpack, install };
})();
