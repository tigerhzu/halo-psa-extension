// Shared by the extension worker and the top-level settings page only.
(function () {
  'use strict';
  const API = 'https://api.github.com/repos/tigerhzu/halo-psa-extension/releases/';
  const MAX_ZIP = 64 * 1024 * 1024;
  const HOUR = 3600000;
  let pending;

  function newer(version, installed) {
    const parts = installed.split('.').map(Number);
    for (const [i, n] of version.split('.').map(Number).entries()) {
      if (n !== parts[i]) return n > parts[i];
    }
    return false;
  }

  function parseRelease(data) {
    const version = /^v((?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2})$/.exec(data?.tag_name)?.[1];
    if (!version || version.split('.').some(n => +n > 65535) || data.draft || data.prerelease) {
      throw new Error('找不到有效的正式版本。');
    }
    const asset = data.assets?.find(a => a.name === 'halo-psa-extension-' + version + '.zip');
    if (asset?.state !== 'uploaded' || !Number.isSafeInteger(asset.id) || asset.id <= 0 ||
        !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > MAX_ZIP ||
        !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) {
      throw new Error('正式版安裝包或 SHA-256 尚未就緒。');
    }
    return { version, id: asset.id, size: asset.size, digest: asset.digest.slice(7) };
  }

  async function request(path, binary) {
    const headers = { Accept: binary ? 'application/octet-stream' : 'application/vnd.github+json' };
    let response;
    try {
      response = await fetch(API + path, {
        headers, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        redirect: binary ? 'follow' : 'error', signal: AbortSignal.timeout(binary ? 120000 : 15000),
      });
    } catch {
      throw new Error('無法連線到 GitHub，請檢查網路與網站權限。');
    }
    if (response.status === 404) throw new Error('找不到 GitHub 正式版或安裝包，請稍後重新檢查。');
    if (response.status === 403 || response.status === 429) throw new Error('GitHub 拒絕存取或已達查詢上限，請稍後重試。');
    if (!response.ok) throw new Error('GitHub 暫時無法提供更新，請稍後再試。');
    return response;
  }

  async function latest() {
    return parseRelease(await (await request('latest', false)).json());
  }

  async function download(version) {
    const asset = await latest();
    if (asset.version !== version || !newer(version, chrome.runtime.getManifest().version)) {
      throw new Error('發行版本已變更，請重新檢查更新。');
    }
    const response = await request('assets/' + asset.id, true);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== asset.size || await sha256(bytes) !== asset.digest) {
      throw new Error('安裝包 SHA-256 驗證失敗，請重新下載。');
    }
    return bytes;
  }

  async function sha256(bytes) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
  }

  async function check(manual) {
    const installed = chrome.runtime.getManifest().version;
    const { hpx_settings, hpx_release: cache } = await chrome.storage.local.get(['hpx_settings', 'hpx_release']);
    if (!manual) {
      if (hpx_settings?.updateNotifications === false) return { ok: true };
      const age = Date.now() - cache?.checkedAt;
      if (cache?.installed === installed && age >= 0 && age < (cache.ok ? 6 * HOUR : HOUR)) return cache;
    }
    if (!pending) {
      pending = (async () => {
        const result = { installed, checkedAt: Date.now() };
        try {
          const { version } = await latest();
          Object.assign(result, { ok: true, version, available: newer(version, installed) });
        } catch (error) {
          Object.assign(result, { ok: false, error: error.message });
        }
        await chrome.storage.local.set({ hpx_release: result });
        return result;
      })().finally(() => { pending = null; });
    }
    return pending;
  }

  globalThis.HPX_RELEASES = { check, download, sha256, parseRelease, newer };
})();
