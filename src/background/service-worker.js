'use strict';

importScripts('/src/config/retired-settings.js');
importScripts('/src/background/halo-api.js');
importScripts('/src/background/github-releases.js');

// ── 設定儲存 key（與 options.js 須一致）──
const SETTINGS_KEY = 'hpx_settings';
const ONBOARDING_PAGE = 'src/onboarding/onboarding.html';
const DEFAULT_HALO_HOME = 'https://halopsa.com/';
const LAST_HALO_ORIGIN_KEY = 'hpx_last_halo_origin';
const LAST_HALO_TAB_KEY = 'hpx_last_halo_tab_id';
let onboardingTabId = null;
let onboardingOpening = false;
let onboardingSourceTabId = null;
let onboardingSourceOrigin = '';
const DEFAULT_APPEARANCE = {
  theme: 'cute-ios',
  accent: '#ff7a1a',
  opacity: 55,
  wash: 'ocean',
  washIntensity: 42,
  ultimateMode: false,
};
function haloOriginFromUrl(value) {
  try {
    const parsed = new URL(String(value || ''));
    if (parsed.protocol !== 'https:') return '';
    if (!/(?:^|\.)halo(?:psa|itsm|crm|servicedesk)\.com$/i.test(parsed.hostname)) return '';
    return parsed.origin;
  } catch (error) {
    return '';
  }
}

function rememberHaloSource(sender, sourceUrl) {
  const tab = sender && sender.tab;
  const origin = haloOriginFromUrl(sourceUrl || (tab && tab.url));
  if (!origin) {
    onboardingSourceTabId = null;
    chrome.storage.local.remove(LAST_HALO_TAB_KEY, function () { void chrome.runtime.lastError; });
    return;
  }
  onboardingSourceOrigin = origin;
  onboardingSourceTabId = tab && typeof tab.id === 'number' ? tab.id : null;
  const patch = { [LAST_HALO_ORIGIN_KEY]: origin };
  if (onboardingSourceTabId === null) chrome.storage.local.remove(LAST_HALO_TAB_KEY, function () { void chrome.runtime.lastError; });
  else patch[LAST_HALO_TAB_KEY] = onboardingSourceTabId;
  chrome.storage.local.set(patch, function () { void chrome.runtime.lastError; });
}

function openOnboardingPage(done, sender, sourceUrl) {
  rememberHaloSource(sender, sourceUrl);
  const url = chrome.runtime.getURL(ONBOARDING_PAGE);
  const complete = typeof done === 'function' ? done : function () {};
  if (onboardingOpening) {
    complete({ ok: true, pending: true });
    return;
  }
  if (onboardingTabId !== null) {
    chrome.tabs.update(onboardingTabId, { active: true }, function () {
      if (chrome.runtime.lastError) {
        onboardingTabId = null;
        openOnboardingPage(complete, sender, sourceUrl);
        return;
      }
      complete({ ok: true, reused: true });
    });
    return;
  }
  onboardingOpening = true;
  const createOptions = { url: url, active: true };
  if (typeof onboardingSourceTabId === 'number') createOptions.openerTabId = onboardingSourceTabId;
  chrome.tabs.create(createOptions, function (tab) {
    const lastError = chrome.runtime.lastError;
    onboardingOpening = false;
    if (lastError || !tab || typeof tab.id !== 'number') {
      onboardingTabId = null;
      complete({ ok: false, error: lastError ? lastError.message : '無法開啟首次登入提示' });
      return;
    }
    onboardingTabId = tab && typeof tab.id === 'number' ? tab.id : null;
    complete({ ok: true, created: true });
  });
}

chrome.tabs.onRemoved.addListener(function (tabId) {
  if (tabId === onboardingTabId) onboardingTabId = null;
  if (tabId === onboardingSourceTabId) onboardingSourceTabId = null;
});

function openHaloHomePage(done, sender) {
  const complete = typeof done === 'function' ? done : function () {};
  const currentTab = sender && sender.tab;
  const currentTabId = currentTab && typeof currentTab.id === 'number' ? currentTab.id : null;
  const openerTabId = currentTab && typeof currentTab.openerTabId === 'number' ? currentTab.openerTabId : null;

  function closeOnboarding(response) {
    complete(response);
    if (currentTabId === null) {
      return;
    }
    chrome.tabs.remove(currentTabId, function () {
      void chrome.runtime.lastError;
    });
  }

  function createHome(origin) {
    const url = String(origin || DEFAULT_HALO_HOME).replace(/\/+$/, '') + '/';
    chrome.tabs.create({ url: url, active: true }, function (tab) {
      const lastError = chrome.runtime.lastError;
      if (lastError || !tab || typeof tab.id !== 'number') {
        complete({ ok: false, error: lastError ? lastError.message : '無法開啟 HaloPSA 主頁' });
        return;
      }
      closeOnboarding({ ok: true, created: true });
    });
  }

  function navigate(origin, storedTabId) {
    if (!origin) {
      createHome(DEFAULT_HALO_HOME);
      return;
    }
    const targetTabId = typeof onboardingSourceTabId === 'number'
      ? onboardingSourceTabId
      : (typeof storedTabId === 'number' ? storedTabId : openerTabId);
    if (typeof targetTabId !== 'number' || targetTabId === currentTabId) {
      createHome(origin);
      return;
    }
    chrome.tabs.update(targetTabId, { url: origin + '/', active: true }, function () {
      const lastError = chrome.runtime.lastError;
      if (lastError) {
        onboardingSourceTabId = null;
        createHome(origin);
        return;
      }
      onboardingSourceTabId = targetTabId;
      closeOnboarding({ ok: true, reused: true });
    });
  }

  chrome.storage.local.get([LAST_HALO_ORIGIN_KEY, LAST_HALO_TAB_KEY], function (data) {
    const storedOrigin = haloOriginFromUrl(data && data[LAST_HALO_ORIGIN_KEY]);
    if (!onboardingSourceOrigin && storedOrigin) onboardingSourceOrigin = storedOrigin;
    const storedTabId = data && typeof data[LAST_HALO_TAB_KEY] === 'number' ? data[LAST_HALO_TAB_KEY] : null;
    const knownOrigin = onboardingSourceOrigin || storedOrigin;
    navigate(knownOrigin, knownOrigin ? storedTabId : null);
  });
}

function purgeRemovedSettings() {
  chrome.storage.local.get(SETTINGS_KEY, function (data) {
    const current = data && data[SETTINGS_KEY];
    const next = Object.assign({}, current && typeof current === 'object' ? current : {});
    let changed = !current || typeof current !== 'object';
    globalThis.HPX_RETIRED_SETTINGS.forEach(function (key) {
      if (Object.prototype.hasOwnProperty.call(next, key)) {
        delete next[key];
        changed = true;
      }
    });
    if (!['default', 'cute-ios', 'silver'].includes(next.theme)) {
      next.theme = DEFAULT_APPEARANCE.theme;
      changed = true;
    }

    if (!Object.prototype.hasOwnProperty.call(next, 'accent') || !/^#[0-9a-f]{6}$/i.test(String(next.accent || ''))) {
      next.accent = DEFAULT_APPEARANCE.accent;
      changed = true;
    }

    // Seed missing appearance fields only; an existing explicit choice wins.
    ['opacity', 'wash', 'washIntensity'].forEach(function (field) {
      if (!Object.prototype.hasOwnProperty.call(next, field)) {
        next[field] = DEFAULT_APPEARANCE[field];
        changed = true;
      }
    });

    if (typeof next.ultimateMode !== 'boolean') {
      next.ultimateMode = DEFAULT_APPEARANCE.ultimateMode;
      changed = true;
    }

    if (changed) chrome.storage.local.set({ [SETTINGS_KEY]: next });
  });
}

chrome.runtime.onInstalled.addListener(purgeRemovedSettings);
chrome.runtime.onStartup.addListener(purgeRemovedSettings);

// ═══════════════════════════════════════════════════════════════
// 獨立 Note 編輯視窗：開窗、保管 session、在兩端之間轉送
//
// 為什麼 session 要放 chrome.storage.session 而不是模組變數：
// MV3 的 service worker 隨時會被回收，但編輯視窗會一直開著。
// 存記憶體的話，SW 一睡醒 session 就不見，使用者按「套用」會直接失敗。
// storage.session 不落地、關瀏覽器即清除，符合「不留工單內容」的原則。
// ═══════════════════════════════════════════════════════════════

const NOTE_SESSION_KEY = 'hpx_note_session';
const EDITOR_PAGE = 'src/editor-window/editor.html';

async function noteSessionRead() {
  const data = await chrome.storage.session.get(NOTE_SESSION_KEY);
  return (data && data[NOTE_SESSION_KEY]) || null;
}

async function noteSessionWrite(session) {
  await chrome.storage.session.set({ [NOTE_SESSION_KEY]: session });
}

async function noteSessionClear() {
  await chrome.storage.session.remove(NOTE_SESSION_KEY);
}

/** 視窗還在嗎？（使用者可能直接關掉，我們不一定收得到事件） */
async function windowExists(windowId) {
  if (typeof windowId !== 'number') return false;
  try {
    await chrome.windows.get(windowId);
    return true;
  } catch (e) {
    return false;
  }
}

/** 把呼叫端建議的視窗尺寸壓進合理範圍，避免開出畸形視窗 */
function sanitizeBounds(bounds) {
  const source = bounds && typeof bounds === 'object' ? bounds : {};
  const clamp = function (value, min, max, fallback) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  return {
    width: clamp(source.width, 420, 2000, 720),
    height: clamp(source.height, 400, 2000, 820),
    left: clamp(source.left, -4000, 8000, 100),
    top: clamp(source.top, -4000, 8000, 60),
  };
}

/** content script 要求開啟編輯視窗 */
async function handleNoteOpen(payload, sender) {
  const tabId = sender && sender.tab && sender.tab.id;
  if (typeof tabId !== 'number') {
    return { ok: false, error: '無法辨識來源分頁。' };
  }

  // V1 一次只允許一個編輯視窗：已經有一個就把它帶到前景，不要開第二個。
  const existing = await noteSessionRead();
  if (existing && (await windowExists(existing.windowId))) {
    await chrome.windows.update(existing.windowId, { focused: true, drawAttention: true });
    return {
      ok: false,
      error: '已經有一個 Note 編輯視窗開著了，請先套用或取消它。',
      alreadyOpen: true,
    };
  }
  if (existing) await noteSessionClear();

  const bounds = sanitizeBounds(payload && payload.bounds);
  const sessionId = 'note-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

  const created = await chrome.windows.create({
    url: chrome.runtime.getURL(EDITOR_PAGE) + '?session=' + encodeURIComponent(sessionId),
    type: 'popup',
    width: bounds.width,
    height: bounds.height,
    left: bounds.left,
    top: bounds.top,
    focused: true,
  });

  await noteSessionWrite({
    sessionId: sessionId,
    tabId: tabId,
    windowId: created && created.id,
    html: String((payload && payload.html) || ''),
    title: String((payload && payload.title) || 'HaloPSA Note'),
  });

  return { ok: true, sessionId: sessionId };
}

/** 編輯視窗載入後索取自己的內容 */
async function handleNoteSessionGet(payload) {
  const session = await noteSessionRead();
  if (!session || session.sessionId !== (payload && payload.sessionId)) {
    return { ok: false, error: '這個編輯工作階段已失效，請關閉本視窗後重新開啟。' };
  }
  return { ok: true, html: session.html, title: session.title };
}

/** 編輯視窗按下「套用」→ 轉給 content script 寫回 HaloPSA */
async function handleNoteApply(payload) {
  const session = await noteSessionRead();
  if (!session || session.sessionId !== (payload && payload.sessionId)) {
    return { ok: false, error: '這個編輯工作階段已失效，內容沒有被寫入任何地方。' };
  }

  let response;
  try {
    response = await chrome.tabs.sendMessage(session.tabId, {
      type: 'HPX_NOTE_APPLY_TO_EDITOR',
      sessionId: session.sessionId,
      html: String((payload && payload.html) || ''),
      force: !!(payload && payload.force),
    });
  } catch (error) {
    return {
      ok: false,
      error: '無法連線到 HaloPSA 分頁（可能已關閉或重新載入）。內容沒有被寫入任何地方。',
    };
  }

  return response || { ok: false, error: 'HaloPSA 分頁沒有回應。' };
}

/** 關閉編輯視窗（取消，或套用成功後收工）。不會動到 HaloPSA 內容。 */
async function handleNoteClose(payload) {
  const session = await noteSessionRead();
  if (!session || session.sessionId !== (payload && payload.sessionId)) {
    return { ok: true };
  }
  await noteSessionClear();
  notifyTabSessionEnded(session);
  if (await windowExists(session.windowId)) {
    try {
      await chrome.windows.remove(session.windowId);
    } catch (e) {
      /* 視窗可能已經被使用者關掉 */
    }
  }
  return { ok: true };
}

/** 告知 content script 可以丟掉 session 狀態（失敗無所謂，分頁可能已關） */
function notifyTabSessionEnded(session) {
  if (!session || typeof session.tabId !== 'number') return;
  chrome.tabs
    .sendMessage(session.tabId, {
      type: 'HPX_NOTE_SESSION_ENDED',
      sessionId: session.sessionId,
    })
    .catch(function () {
      /* 分頁已關閉或沒有 content script，忽略 */
    });
}

// 使用者直接關掉編輯視窗 = 取消。只清 session，不寫回任何內容。
chrome.windows.onRemoved.addListener(function (windowId) {
  noteSessionRead().then(function (session) {
    if (!session || session.windowId !== windowId) return;
    noteSessionClear();
    notifyTabSessionEnded(session);
  });
});

// HaloPSA 分頁關閉 / 重新載入時，順手讓孤兒編輯視窗收掉。
chrome.tabs.onRemoved.addListener(function (tabId) {
  noteSessionRead().then(async function (session) {
    if (!session || session.tabId !== tabId) return;
    await noteSessionClear();
    if (await windowExists(session.windowId)) {
      chrome.windows.remove(session.windowId).catch(function () {});
    }
  });
});

// ── 訊息路由 ──
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message) return false;

  if (message.type === 'HPX_OPEN_OPTIONS') {
    try {
      const opening = chrome.runtime.openOptionsPage();
      if (opening && typeof opening.then === 'function') {
        opening.then(function () { sendResponse({ ok: true }); }).catch(function (error) {
          sendResponse({ ok: false, error: error && error.message ? error.message : '無法開啟設定頁' });
        });
        return true;
      }
      sendResponse({ ok: true });
    } catch (error) {
      sendResponse({ ok: false, error: error && error.message ? error.message : '無法開啟設定頁' });
    }
    return false;
  }

  if (message.type === 'HPX_OPEN_ONBOARDING') {
    try {
      openOnboardingPage(sendResponse, sender, message.sourceUrl);
    } catch (error) {
      sendResponse({ ok: false, error: error.message || '無法開啟首次登入提示' });
    }
    return true;
  }

  if (message.type === 'HPX_OPEN_HALOPSA_HOME') {
    try {
      openHaloHomePage(sendResponse, sender);
    } catch (error) {
      sendResponse({ ok: false, error: error.message || '無法返回 HaloPSA 主頁' });
    }
    return true;
  }

  let work = null;
  if (message.type === 'HPX_UPDATE_CHECK') {
    const options = sender.url?.split('#')[0] === chrome.runtime.getURL('src/options/options.html') && sender.frameId === 0;
    work = self.HPX_RELEASES.check(options && message.manual === true);
  } else if (message.type === 'HPX_HALO_API') {
    work = self.HPX_HALO_API.handle(message, sender);
  } else if (message.type === 'HPX_NOTE_OPEN') {
    work = handleNoteOpen(message.payload || {}, sender);
  } else if (message.type === 'HPX_NOTE_SESSION_GET') {
    work = handleNoteSessionGet(message.payload || {});
  } else if (message.type === 'HPX_NOTE_APPLY') {
    work = handleNoteApply(message.payload || {});
  } else if (message.type === 'HPX_NOTE_CLOSE') {
    work = handleNoteClose(message.payload || {});
  } else {
    return false;
  }

  work
    .then(function (res) {
      sendResponse(res);
    })
    .catch(function (err) {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    });

  return true;
});

// ── 點擊工具列圖示 → 開啟設定頁 ──
chrome.action.onClicked.addListener(function () {
  chrome.runtime.openOptionsPage();
});
