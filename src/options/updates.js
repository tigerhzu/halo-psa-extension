(function () {
  'use strict';
  if (window.top !== window || location.protocol !== 'chrome-extension:') return;
  const installed = chrome.runtime.getManifest().version;
  const toggle = $('updateNotifications');
  const check = $('checkUpdate'), download = $('downloadUpdate'), apply = $('applyUpdate');
  const reload = $('reloadUpdate');
  const status = $('updateStatus');
  let version, files, busy = false;
  $('installedVersion').textContent = '目前版本 ' + installed;

  function show(result) {
    files = null;
    version = result?.ok && result.installed === installed && result.available ? result.version : null;
    download.hidden = !version;
    apply.hidden = true;
    if (!result) {
      setStatus(status, '');
      return;
    }
    if (result.installed !== installed) {
      setStatus(status, result.error || '請重新檢查更新。', result.error ? 'err' : 'ok');
      return;
    }
    if (!result.ok) {
      setStatus(status, result.error, 'err');
    } else {
      setStatus(status, version ? '可更新至 ' + version : '目前沒有更新的正式版。', 'ok');
    }
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    const controls = [check, download, apply];
    controls.forEach(el => { el.disabled = true; });
    try { await action(); }
    catch (error) {
      if (error.name === 'AbortError') setStatus(status, '已取消更新。', 'ok');
      else setStatus(status, error.message || '更新失敗，請稍後再試。', 'err');
    } finally {
      busy = false;
      controls.forEach(el => { el.disabled = false; });
    }
  }

  async function refresh() {
    show();
    setStatus(status, '正在檢查 GitHub…', 'busy');
    show(await chrome.runtime.sendMessage({ type: 'HPX_UPDATE_CHECK', manual: true }));
  }

  toggle.addEventListener('change', async () => {
    toggle.disabled = true;
    try {
      await mergeFields({ updateNotifications: toggle.checked });
      if (toggle.checked) await chrome.storage.local.remove('hpx_dismissed_release');
    } catch {
      toggle.checked = !toggle.checked;
      setStatus(status, '無法儲存通知設定。', 'err');
    } finally { toggle.disabled = false; }
  });
  check.onclick = () => run(refresh);

  download.onclick = () => run(async () => {
    if (!window.showDirectoryPicker || !window.DecompressionStream) {
      throw new Error('瀏覽器不支援原地更新，請從 GitHub 發行紀錄下載安裝包。');
    }
    const origins = ['https://api.github.com/*', 'https://release-assets.githubusercontent.com/*'];
    if (!await chrome.permissions.request({ origins })) throw new Error('未授權下載，可從 GitHub 發行紀錄手動安裝。');
    setStatus(status, '正在下載並驗證 ' + version + '…', 'busy');
    files = await HPX_UPDATE_PACKAGE.unpack(await HPX_RELEASES.download(version), version);
    download.hidden = true;
    apply.hidden = false;
    setStatus(status, '已驗證 ' + version + '。請先儲存草稿，選取原安裝資料夾後會覆蓋程式檔。', 'ok');
  });

  const warn = event => { event.preventDefault(); event.returnValue = true; };
  apply.onclick = () => run(async () => {
    const root = await window.showDirectoryPicker({ id: 'halo-install', mode: 'readwrite' });
    setStatus(status, '正在更新，請勿關閉此頁…', 'busy');
    window.addEventListener('beforeunload', warn);
    try {
      await navigator.locks.request('hpx-package-install', () => HPX_UPDATE_PACKAGE.install(root, files));
    } finally { window.removeEventListener('beforeunload', warn); }
    files = null;
    check.hidden = apply.hidden = true;
    reload.hidden = false;
    setStatus(status, '已寫入 ' + version + '。重新載入擴充功能後，請重新整理 Halo 分頁。', 'ok');
  });
  reload.onclick = () => chrome.runtime.reload();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.hpx_settings) toggle.checked = changes.hpx_settings.newValue?.updateNotifications !== false;
    if (changes.hpx_release && !busy && !files && reload.hidden) show(changes.hpx_release.newValue);
  });
  run(async () => {
    const { hpx_settings, hpx_release } = await chrome.storage.local.get(['hpx_settings', 'hpx_release']);
    toggle.checked = hpx_settings?.updateNotifications !== false;
    toggle.disabled = false;
    show(hpx_release);
  });
})();
