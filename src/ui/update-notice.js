(function () {
  'use strict';
  const NS = window.__HPX;
  let notice, started = false;

  async function render() {
    const { hpx_settings, hpx_release: result, hpx_dismissed_release: dismissed } =
      await chrome.storage.local.get(['hpx_settings', 'hpx_release', 'hpx_dismissed_release']);
    if (!result?.ok || !result.available || result.installed !== chrome.runtime.getManifest().version ||
        dismissed === result.version || hpx_settings?.updateNotifications === false ||
        Date.now() - result.checkedAt >= 6 * 3600000) {
      notice?.remove();
      return;
    }
    if (notice?.isConnected && notice.dataset.version === result.version) return;
    notice?.remove();
    notice = document.createElement('div');
    notice.className = 'hpx-update-notice';
    notice.dataset.version = result.version;
    notice.setAttribute('role', 'status');
    const title = document.createElement('strong');
    title.textContent = 'Halo Companion ' + result.version + ' 已推出';
    const link = document.createElement('a');
    link.href = chrome.runtime.getURL('src/options/options.html#updates');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '查看更新';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.title = '此版本不再提醒';
    close.setAttribute('aria-label', close.title);
    close.addEventListener('click', () => {
      notice.remove();
      chrome.storage.local.set({ hpx_dismissed_release: result.version });
    });
    notice.append(title, link, close);
    document.body.append(notice);
  }

  function refresh() {
    if (document.hidden || !chrome.runtime?.id) return;
    chrome.runtime.sendMessage({ type: 'HPX_UPDATE_CHECK' }).then(render).catch(() => {});
  }

  NS.ui.updateNotice = { start() {
    if (started || !chrome.storage?.onChanged || !chrome.runtime?.id) return;
    started = true;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const pref = changes.hpx_settings;
      if (pref && pref.oldValue?.updateNotifications !== pref.newValue?.updateNotifications) {
        if (pref.newValue?.updateNotifications !== false) refresh();
        render().catch(() => {});
      } else if (changes.hpx_release || changes.hpx_dismissed_release) render().catch(() => {});
    });
    document.addEventListener('visibilitychange', refresh);
    window.setInterval(refresh, 30 * 60000);
    refresh();
  } };
})();
