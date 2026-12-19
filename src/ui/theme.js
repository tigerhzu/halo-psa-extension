/**
 * theme.js
 * 外觀主題 / Accent / 透明度 切換器。樣式不寫死在程式裡 ——
 * 只在 <html> 設定 data-hpx-theme 與 CSS 變數 --hpx-accent（hex）/ --hpx-opacity，
 * 由 workbench.css（content_scripts 注入 / 設定頁 <link>）依屬性套用。
 *
 * 主題：
 *  - 'default'        原始外觀
 *  - 'cute-ios'       Halo Companion 工作台（沿用舊 ID，保留既有設定）
 *  - 'silver'         銀光，含黑鈦、霧銀、夜藍
 *
 * 設定存在 chrome.storage（hpx_settings.theme / accent / opacity），變更即時全域生效，
 * 不重新整理、不開新分頁。Halo 原生畫面樣式由靜閱開關控制。
 */
(function () {
  'use strict';
  const NS = window.__HPX;

  const STORAGE_KEY = 'hpx_settings';
  const DEFAULT_THEME = 'cute-ios';
  const DEFAULT_ACCENT = '#ff7a1a'; // 分享版預設橘色；保留既有使用者自訂色
  const DEFAULT_OPACITY = 55; // 不透明度 55% = 面板顯示的透明度 45%
  const VALID = ['default', 'cute-ios', 'silver'];

  // 渲染背景（輕透主題專用）。這份清單是風格 id 與名稱的唯一來源；四個顏色定義在
  // glass.css 的 [data-hpxg-wash="…"]，tests/wallpaper.test.js 會比對兩邊是否一致。
  const DEFAULT_WASH = 'ocean';
  const DEFAULT_WASH_INTENSITY = 42; // 百分比 0~100
  // 面板最低不透明度。再低的話，Halo 的灰色次要文字在高強度背景上不易閱讀。
  const MIN_SURFACE_OPACITY = 55;
  const WASHES = [
    { id: 'none', name: '無' },
    { id: 'aurora', name: '極光' },
    { id: 'sunrise', name: '晨曦' },
    { id: 'ocean', name: '海洋' },
    { id: 'sakura', name: '緋紅' },
    { id: 'forest', name: '森林' },
    { id: 'dusk', name: '暮色' },
    { id: 'accent', name: '跟隨主題色' },
  ];

  function normalizeAccent(value) {
    const hex = String(value || '').trim();
    return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : DEFAULT_ACCENT;
  }

  function clampPercent(value, min, fallback) {
    return typeof value === 'number' && isFinite(value)
      ? Math.max(min, Math.min(100, Math.round(value)))
      : fallback;
  }

  /**
   * 把設定物件整理成渲染背景實際使用的三個值。
   * bootstrap.js 在 document_start 用同一套規則先套一次（它載入時本檔還不存在）。
   */
  function normalizeWallpaper(s) {
    s = s || {};
    return {
      wash: WASHES.some(function (wash) { return wash.id === s.wash; }) ? s.wash : DEFAULT_WASH,
      washIntensity: clampPercent(s.washIntensity, 0, DEFAULT_WASH_INTENSITY),
      opacity: clampPercent(s.opacity, MIN_SURFACE_OPACITY, DEFAULT_OPACITY),
    };
  }

  function applyWallpaper(s) {
    const wallpaper = normalizeWallpaper(s);
    const root = document.documentElement;
    root.setAttribute('data-hpxg-wash', wallpaper.wash);
    root.style.setProperty('--hpxg-wash', (wallpaper.washIntensity / 100).toFixed(2));
    root.style.setProperty('--hpxg-surface', (wallpaper.opacity / 100).toFixed(2));
    return wallpaper;
  }

  const SIDEBAR_MARKER = 'hpx-theme-sidebar'; // 逐欄（fallback）樣式用
  const ICONBAR_MARK = 'hpx-theme-iconbar';
  const MAIN_MARK = 'hpx-theme-main';
  const WRAP_MARK = 'hpx-theme-wrap'; // 左側共同 wrapper（連續背景，優先）

  let currentTheme = DEFAULT_THEME;
  // 靜閱：保留擴充功能自己的元件樣式，只關閉套在 Halo 原生畫面上的配色、背景與特效。
  let quietMode = false;
  let currentAppearance = {
    theme: DEFAULT_THEME,
    accent: DEFAULT_ACCENT,
    opacity: DEFAULT_OPACITY,
    wash: DEFAULT_WASH,
    washIntensity: DEFAULT_WASH_INTENSITY,
  };
  let mo = null;
  let sidebarMo = null;
  let observedSidebar = null;
  let scheduled = false;
  let warnedNoWrapper = false;
  let warnedNoSidebar = false;
  // 全頁結構變動（Halo 載入／換頁時每幀都有）最多每 150ms 重掃一次側欄幾何。
  const STRUCTURAL_SCAN_INTERVAL_MS = 150;

  // ── Sidebar 偵測（整個左側區域）────────────────────────────

  function sidebarSelectors() {
    return (NS.config.selectors && NS.config.selectors.SIDEBAR_SELECTORS) || [];
  }

  /**
   * 找出左側所有「導覽直欄」（涵蓋 icon bar、主 sidebar、展開的次要 panel）。
   * 改用幾何位置判斷取代背景色判斷，以支援淺色 / 白底側邊欄：
   *   - 右緣位於畫面左側 45% 內，且最多 560px（排除主內容區）
   *   - 寬度 36~520px、高度 ≥ 50% 視窗
   *   - fixed / absolute / sticky 容器，或位於側欄內的 panel / view / filter 子面板
   * 同一棵樹允許保留幾何範圍不同的巢狀面板，因為 HaloPSA 的 View / Filter
   * 選單會在既有 sidebar 內再建立一層不透明面板。
   */
  function findSidebarColumns(rect) {
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const rightLimit = Math.min(560, Math.max(320, vw * 0.45));
    const hint =
      '#halo-tree div, #halo-tree section, nav, aside, ul, [class*="nav" i], [class*="menu" i], [class*="side" i], [class*="bar" i], [class*="icon" i], [class*="list" i], [class*="panel" i], [class*="column" i], [class*="navigation" i], [class*="filter" i], [class*="tree" i], [role="navigation"], [role="complementary"]';
    const extra = sidebarSelectors();
    const selector = extra.length ? extra.join(',') + ',' + hint : hint;

    const haloRoot = document.getElementById('halo-tree');
    const navRoot = document.getElementById('app-nav-menu');
    let nodes;
    try {
      // Standard Halo navigation has stable roots. Ticket lists can contain
      // thousands of "list", "panel" and "icon" nodes unrelated to the sidebar.
      // Retain discovery for tenants whose navigation uses another structure.
      nodes = haloRoot && navRoot
        ? Array.from(new Set([haloRoot, navRoot].concat(
          Array.from(haloRoot.querySelectorAll('div, section, ' + selector)),
          Array.from(navRoot.querySelectorAll(selector))
        )))
        : document.querySelectorAll(selector);
    } catch (e) {
      return [];
    }

    const cands = [];
    nodes.forEach(function (el) {
      // Ticket/New Ticket 的 details sidebar 是白底主內容；在 Ultimate Mode
      // 隱藏 Team tree 或窄視窗時會移到左側，不能只因幾何位置而套深色主題。
      const mainDetails = el.closest && el.closest(
        '.new-ticket-screen, .ticketDetailsScreen, .details-container'
      );
      const insideRealSidebar = !!(
        (haloRoot && (haloRoot === el || haloRoot.contains(el))) ||
        (el.closest && el.closest('#app-nav-menu'))
      );
      if (mainDetails && !insideRealSidebar) return;

      let r;
      try {
        r = rect(el);
      } catch (e) {
        return;
      }
      // Reject off-screen/small candidates before asking for computed style.
      if (r.left < -4 || r.left > Math.min(140, rightLimit) || r.right > rightLimit ||
          r.width < 36 || r.width > 520 || r.height < vh * 0.5) return;
      const position = window.getComputedStyle(el).position;
      const tag = (el.tagName || '').toLowerCase();
      const role = (el.getAttribute && el.getAttribute('role')) || '';
      const className = typeof el.className === 'string' ? el.className : '';
      const isPositioned = position === 'fixed' || position === 'absolute' || position === 'sticky';
      const isInsideHaloTree = !!(haloRoot && haloRoot !== el && haloRoot.contains(el));
      const isNestedPanel =
        tag !== 'ul' &&
        tag !== 'ol' &&
        tag !== 'li' &&
        tag !== 'a' &&
        (isInsideHaloTree ||
          role === 'navigation' ||
          role === 'complementary' ||
          /(?:panel|view|filter|navigation|sidebar|side-bar|ticketlist|ticket-list|subnav|sub-nav)/i.test(className));
      if (
        r.left >= -4 &&
        r.left <= Math.min(140, rightLimit) &&
        r.right <= rightLimit &&
        r.width >= 36 &&
        r.width <= 520 &&
        r.height >= vh * 0.5 &&
        (isPositioned || isNestedPanel)
      ) {
        cands.push(el);
      }
    });
    // #halo-tree 是 HaloPSA sidebar 的完整容器，永遠納入候選。
    // 不再刪除其後代：View / Filter 會在 #halo-tree 內建立幾何範圍不同的
    // 不透明子面板，這些面板也必須各自套用目前主題。
    const haloTree = document.getElementById('halo-tree');
    if (haloTree) {
      const rHT = rect(haloTree);
      if (
        rHT.left <= 500 &&
        rHT.right <= rightLimit &&
        rHT.width >= 36 &&
        rHT.width <= 520 &&
        rHT.height >= vh * 0.5
      ) {
        if (!cands.includes(haloTree)) cands.push(haloTree);
      }
    }

    // 相同幾何範圍只留最外層；範圍不同的巢狀 panel 要保留並各自套主題。
    return cands.filter(function (el) {
      return !cands.some(function (o) {
        if (o === el || !o.contains(el)) return false;
        const a = rect(o);
        const b = rect(el);
        return (
          Math.abs(a.left - b.left) <= 8 &&
          Math.abs(a.top - b.top) <= 8 &&
          Math.abs(a.width - b.width) <= 8 &&
          Math.abs(a.height - b.height) <= 8
        );
      });
    });
  }

  /**
   * HaloPSA 的最左側 icon bar 有時會把最底下約 30px 做成獨立色塊，
   * 高度不足以通過一般 sidebar（至少半個畫面）的偵測。直接從視窗左下角
   * 往 DOM 祖先查找小型底部區塊，讓它也取得相同主題 marker。
   */
  function findSidebarBottomStrip(cols, rect) {
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const icon = cols.filter(function (el) {
      const r = rect(el);
      return r.left <= 8 && r.width >= 36 && r.width <= 120;
    }).sort(function (a, b) {
      return rect(a).width - rect(b).width;
    })[0];
    if (!icon || !document.elementFromPoint) return null;

    const iconRect = rect(icon);
    const x = Math.max(2, Math.min(iconRect.right - 2, iconRect.left + iconRect.width / 2));
    let node = document.elementFromPoint(x, Math.max(0, vh - 2));
    let match = null;
    while (node && node !== document.body && node !== document.documentElement) {
      const r = rect(node);
      if (
        r.left <= 8 &&
        r.right <= 140 &&
        r.width >= 30 &&
        r.height >= 2 &&
        r.height <= 140 &&
        r.bottom >= vh - 6
      ) {
        match = node;
      }
      node = node.parentElement;
    }
    return match;
  }

  function clearMarkers() {
    [SIDEBAR_MARKER, ICONBAR_MARK, MAIN_MARK, WRAP_MARK].forEach(function (cls) {
      document.querySelectorAll('.' + cls).forEach(function (n) {
        n.classList.remove(cls);
      });
    });
    document.querySelectorAll('[data-hpx-theme-selected]').forEach(function (row) {
      row.removeAttribute('data-hpx-theme-selected');
    });
  }

  // Halo's View/Filter rows expose their IDs, but only paint selection inline.
  // Read the selected header ID rather than matching Halo's configured color.
  function markNativeSelection() {
    const root = document.getElementById('halo-tree');
    if (!root) return;
    [
      ['#tv-selected-view-name', '.viewselect-table'],
      ['#tv-selected-filter-name', '.filterselect-table'],
    ].forEach(function (pair) {
      const header = root.querySelector(pair[0]);
      const selected = header && header.getAttribute('data-id');
      root.querySelectorAll(pair[1] + ' tr').forEach(function (row) {
        const cell = row.querySelector('[data-id]');
        const active = selected !== null && !!cell && cell.getAttribute('data-id') === selected;
        if (active && row.getAttribute('data-hpx-theme-selected') !== 'true') {
          row.setAttribute('data-hpx-theme-selected', 'true');
        } else if (!active && row.hasAttribute('data-hpx-theme-selected')) {
          row.removeAttribute('data-hpx-theme-selected');
        }
      });
    });
  }

  function clearColumnMarkersExcept(keep) {
    document.querySelectorAll('.' + SIDEBAR_MARKER).forEach(function (n) {
      if (keep && keep.has(n)) return;
      n.classList.remove(SIDEBAR_MARKER, ICONBAR_MARK, MAIN_MARK);
    });
  }

  /** 兩元素在 DOM 上的最低共同祖先。 */
  function lowestCommonAncestor(a, b) {
    const set = new Set();
    let n = a;
    while (n) {
      set.add(n);
      n = n.parentElement;
    }
    n = b;
    while (n) {
      if (set.has(n)) return n;
      n = n.parentElement;
    }
    return null;
  }

  /**
   * 找出「包住 icon bar + 中間 gap + 主 sidebar」的共同 parent（左側整體 wrapper）。
   * 讓虎紋可以「一張連續覆蓋」整個左側，順便補上中間灰色空白。
   * 會驗證幾何：靠左、寬度受限、右緣不超過主 sidebar 太多、且不到半個畫面，
   * 以免誤抓到包含 ticket 內容的 app root。
   */
  function findLeftWrapper(cols, rect) {
    if (cols.length < 2) return null;
    cols.sort(function (a, b) {
      return rect(a).left - rect(b).left;
    });
    const left = cols[0];
    const right = cols[cols.length - 1];
    if (left === right) return null;

    const lca = lowestCommonAncestor(left, right);
    if (!lca) return null;

    const r = rect(lca);
    const rightEdge = rect(right).right;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const position = window.getComputedStyle(lca).position;
    if (
      position !== 'static' &&
      r.left <= 14 &&
      r.width <= 560 &&
      r.width < vw * 0.5 &&
      r.right <= rightEdge + 80
    ) {
      return { el: lca, width: Math.round(r.width) };
    }
    return null;
  }

  /** 逐欄標記（fallback：找不到共同 wrapper 時，至少各欄有虎紋）。 */
  function markColumns(precomputed, rect) {
    const cols = precomputed || findSidebarColumns(rect);
    const bottomStrip = findSidebarBottomStrip(cols, rect);
    if (bottomStrip && !cols.includes(bottomStrip)) cols.push(bottomStrip);
    const widths = new Map(cols.map(function (el) { return [el, Math.round(rect(el).width)]; }));
    const keep = new Set(cols);
    clearColumnMarkersExcept(keep);
    cols.forEach(function (el) {
      if (!el.classList.contains(SIDEBAR_MARKER)) el.classList.add(SIDEBAR_MARKER);
      const w = widths.get(el);
      if (w < 120) {
        if (el.classList.contains(MAIN_MARK)) el.classList.remove(MAIN_MARK);
        if (!el.classList.contains(ICONBAR_MARK)) el.classList.add(ICONBAR_MARK);
        NS.log('theme sidebar matched', 'width=' + w + 'px', 'class=' + String(el.className || ''));
      } else {
        if (el.classList.contains(ICONBAR_MARK)) el.classList.remove(ICONBAR_MARK);
        if (!el.classList.contains(MAIN_MARK)) el.classList.add(MAIN_MARK);
        NS.log('theme main sidebar matched', 'width=' + w + 'px', 'class=' + String(el.className || ''));
      }
    });
    if (document.querySelector('.' + SIDEBAR_MARKER)) {
      warnedNoSidebar = false;
    } else if (!warnedNoSidebar) {
      // 每輪掃描都會走到這裡；找不到時只警告一次，找到後才重新允許警告。
      warnedNoSidebar = true;
      // eslint-disable-next-line no-console
      console.warn('[HPX] sidebar NOT found —— 無法定位左側 sidebar，主題不套用。請回報 class。');
    }
  }

  /**
   * 依目前主題把 marker 加到左側 Sidebar。
   *  - Cute：優先用「共同 wrapper」連續覆蓋（補中間 gap 與底部剩餘區）。
   *    找不到共同 wrapper 才退回逐欄。
   *  - Default：清除。
   */
  function updateSidebarMarker(theme) {
    // Standalone extension pages have no native Halo sidebar to discover.
    if (document.querySelector('.hpx-ew, .hpx-options, .hpx-onboarding-page')) return;
    const isSidebarTheme = theme !== 'default' && !quietMode;
    if (!isSidebarTheme) {
      clearMarkers();
      return;
    }

    const bounds = new Map();
    function rect(el) {
      if (!bounds.has(el)) bounds.set(el, el.getBoundingClientRect());
      return bounds.get(el);
    }

    // 幾何掃描是這裡最貴的一步；marker 沒被清掉的路徑共用同一份結果。
    // clearMarkers() 之後必須重掃，因為 marker class 本身會影響候選判斷。
    const cols = findSidebarColumns(rect);
    const wrap = findLeftWrapper(cols.slice(), rect);
    markNativeSelection();
    if (wrap) {
      // wrapper 已存在時仍要重掃各欄；HaloPSA 可能剛顯示原本隱藏的 My Lists 子面板。
      if (wrap.el.classList.contains(WRAP_MARK)) {
        markColumns(cols, rect);
        return;
      }
      // wrapper 升級（例如 DOM 動態載入後涵蓋範圍變大），重新標記。
      clearMarkers();
      bounds.clear();
      markNativeSelection();
      warnedNoWrapper = false;
      wrap.el.classList.add(WRAP_MARK);
      // wrapper 負責填滿欄與欄之間的 gap / 底部；各欄也要標記，避免原始背景蓋住皮膚。
      markColumns(null, rect);
      NS.log(
        'themed left-wrapper matched',
        'theme=' + theme,
        'tag=' + (wrap.el.tagName || '').toLowerCase(),
        'width=' + wrap.width + 'px',
        'class=' + String(wrap.el.className || '')
      );
      return;
    }

    // 找不到共同 wrapper → 先逐欄套用（wrapper 之後出現會自動升級）。
    let markersCleared = false;
    if (document.querySelector('.' + WRAP_MARK)) {
      clearMarkers();
      bounds.clear();
      markNativeSelection();
      markersCleared = true;
    }
    if (!warnedNoWrapper) {
      warnedNoWrapper = true;
      // eslint-disable-next-line no-console
      console.warn('[HPX] themed left-wrapper 尚未找到 —— 暫用逐欄背景。');
    }
    markColumns(markersCleared ? null : cols, rect);
  }

  function runSidebarUpdate() {
    updateSidebarMarker(currentTheme);
    bindSidebarObserver();
  }

  function scheduleSidebarUpdate() {
    if (scheduled) return;
    scheduled = true;
    (window.requestAnimationFrame || window.setTimeout)(function () {
      scheduled = false;
      runSidebarUpdate();
    }, 80);
  }

  // 全頁 observer 專用：#halo-tree 內的顯示狀態仍走上面的即時排程。
  const scheduleStructuralUpdate = NS.burstScheduler(runSidebarUpdate, STRUCTURAL_SCAN_INTERVAL_MS);

  function isThemeUi(node) {
    const element = node && (node.nodeType === 1 ? node : node.parentElement);
    return !!(element && element.closest && element.closest(
      '.hpx-sidebar-controls, .hpx-sidebar-popover, .hpx-sp-pet, .hpx-sp-panel, .hpx-toolbar, .hpx-tta'
    ));
  }

  function onStructuralChanges(records) {
    if (currentTheme === 'default' || quietMode) return;
    const root = document.getElementById('halo-tree');
    const nav = document.getElementById('app-nav-menu');

    const relevant = records.some(function (record) {
      if (root && nav && !root.contains(record.target) && !nav.contains(record.target) &&
          !record.target.contains(root) && !record.target.contains(nav)) return false;
      if (isThemeUi(record.target)) return false;
      const changed = Array.from(record.addedNodes || []).concat(Array.from(record.removedNodes || []));
      // textContent updates (counters, loading labels) do not create a sidebar.
      const elements = changed.filter(function (node) { return node.nodeType === 1 && !isThemeUi(node); });
      if (!elements.length) return false;
      if (!root || !nav) return true; // compatibility discovery until both roots exist
      if (root.contains(record.target) || nav.contains(record.target)) return true;
      return elements.some(function (node) {
        return node.contains(root) || node.contains(nav) || node.contains(observedSidebar);
      });
    });
    if (relevant) scheduleStructuralUpdate();
  }

  function nativeClasses(value) {
    return String(value || '').split(/\s+/).filter(function (name) {
      return name && [SIDEBAR_MARKER, ICONBAR_MARK, MAIN_MARK, WRAP_MARK].indexOf(name) === -1;
    }).sort().join(' ');
  }

  function onSidebarAttributes(records) {
    if (currentTheme === 'default' || quietMode) return;
    if (records.some(function (record) {
      if (isThemeUi(record.target)) return false;
      // Marker writes must not schedule another geometry scan of their own.
      return record.attributeName !== 'class' ||
        nativeClasses(record.oldValue) !== nativeClasses(record.target.getAttribute('class'));
    })) scheduleSidebarUpdate();
  }

  /**
   * HaloPSA 會預先建立 My Lists / View / Filter 面板，第一次點擊時只切換
   * class / style / hidden，而不新增 DOM。全頁 observer 只負責結構變動；
   * 這個 observer 專門監看 #halo-tree 內的顯示狀態，避免第一次開啟漏套主題。
   */
  function bindSidebarObserver() {
    const root = document.getElementById('halo-tree');
    if (root === observedSidebar) return;

    if (sidebarMo) {
      sidebarMo.disconnect();
      sidebarMo = null;
    }
    observedSidebar = root || null;
    if (!root) return;

    try {
      sidebarMo = new MutationObserver(onSidebarAttributes);
      sidebarMo.observe(root, {
        attributes: true,
        attributeOldValue: true,
        subtree: true,
        attributeFilter: [
          'class',
          'style',
          'hidden',
          'aria-hidden',
          'aria-expanded',
          'aria-selected',
          'data-id',
        ],
      });
    } catch (e) {
      NS.warn('sidebar 狀態監聽啟動失敗', e);
    }
  }

  // ── 套用外觀（theme + accent + opacity）─────────────────────

  function applyQuiet(quiet) {
    quietMode = quiet === true;
    const root = document.documentElement;
    if (quietMode) root.setAttribute('data-hpx-quiet', 'on');
    else root.removeAttribute('data-hpx-quiet');
  }

  function applyAppearance(s, options) {
    s = s || {};
    const theme = VALID.indexOf(s.theme) !== -1 ? s.theme : DEFAULT_THEME;
    currentTheme = theme;
    // start() 的第一次預設套用不帶 workspaceMode，沿用 bootstrap 已在第一幀設定的狀態。
    if (Object.prototype.hasOwnProperty.call(s, 'workspaceMode')) applyQuiet(s.workspaceMode === 'quiet');

    const root = document.documentElement;
    root.setAttribute('data-hpx-theme', theme);
    // accent 直接以 hex 設成 CSS 變數（不經對照表）；所有自訂 UI 都吃 var(--hpx-accent)
    const accent = normalizeAccent(s.accent);
    root.style.setProperty('--hpx-accent', accent);
    // Choose readable foreground for both light and dark custom accent colors.
    const rgb = [1, 3, 5].map(function (offset) {
      const channel = parseInt(accent.slice(offset, offset + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });
    const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    root.style.setProperty('--hpx-accent-ink', luminance > 0.179 ? '#000000' : '#ffffff');
    root.style.setProperty('--hpx-accent-icon-filter', luminance > 0.179 ? 'invert(1)' : 'none');

    let op = typeof s.opacity === 'number' ? s.opacity : DEFAULT_OPACITY;
    op = Math.max(40, Math.min(100, op));
    const frac = (op / 100).toFixed(2);
    root.style.setProperty('--hpx-opacity', frac);
    root.style.setProperty('--hpx-glass-opacity', frac); // 沿用既有 cute 規則別名

    // keepWallpaper：bootstrap.js 已在第一幀套好時，start() 的預設值不可以把它蓋掉。
    const wallpaper = options && options.keepWallpaper
      ? { wash: currentAppearance.wash, washIntensity: currentAppearance.washIntensity }
      : applyWallpaper(s);
    currentAppearance = {
      ...NS.ui.silverControls?.normalize(s),
      theme: theme,
      accent: accent,
      opacity: op,
      wash: wallpaper.wash,
      washIntensity: wallpaper.washIntensity,
    };

    NS.ui.silver?.apply(currentAppearance, quietMode);
    if (!(options && options.deferSidebar)) updateSidebarMarker(theme);
  }

  function loadAll(cb) {
    if (!(typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local)) {
      cb && cb({});
      return;
    }
    chrome.storage.local.get(STORAGE_KEY, function (data) {
      const current = (data && data[STORAGE_KEY]) || {};
      const next = Object.assign({}, current);
      let changed = false;
      if (!VALID.includes(next.theme)) {
        next.theme = DEFAULT_THEME;
        changed = true;
      }
      if (!Object.prototype.hasOwnProperty.call(next, 'accent') || !/^#[0-9a-f]{6}$/i.test(String(next.accent || ''))) {
        next.accent = DEFAULT_ACCENT;
        changed = true;
      }
      if (typeof next.opacity !== 'number') {
        next.opacity = DEFAULT_OPACITY;
        changed = true;
      }
      // 新使用者預設不開啟簡單模式；已有明確選擇時保留原值。
      if (typeof next.ultimateMode !== 'boolean') {
        next.ultimateMode = false;
        changed = true;
      }
      if (changed) chrome.storage.local.set({ [STORAGE_KEY]: next });
      cb && cb(next);
    });
  }

  const Theme = {
    DEFAULT_THEME: DEFAULT_THEME,
    VALID: VALID,
    WASHES: WASHES,
    MIN_SURFACE_OPACITY: MIN_SURFACE_OPACITY,
    normalizeWallpaper: normalizeWallpaper,
    apply: function (name) {
      applyAppearance(Object.assign({}, currentAppearance, { theme: name }));
    },
    applyAppearance: applyAppearance,
    /** 即時切換靜閱：不重新整理頁面。 */
    setQuiet: function (quiet) {
      applyQuiet(quiet);
      NS.ui.silver?.apply(currentAppearance, quietMode);
      updateSidebarMarker(currentTheme);
      if (!quietMode) scheduleStructuralUpdate();
    },
    isQuiet: function () { return quietMode; },

    start: function () {
      quietMode = document.documentElement.getAttribute('data-hpx-quiet') === 'on';
      // Preserve the bootstrap theme until storage returns, including its palette.
      if (!document.documentElement.hasAttribute('data-hpx-theme')) {
        applyAppearance(
          { theme: DEFAULT_THEME, accent: DEFAULT_ACCENT, opacity: DEFAULT_OPACITY },
          { keepWallpaper: document.documentElement.hasAttribute('data-hpxg-wash'), deferSidebar: true }
        );
      }
      loadAll(function (settings) {
        applyAppearance(settings, { deferSidebar: true });
        scheduleStructuralUpdate();
      });
      bindSidebarObserver();

      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area !== 'local' || !changes[STORAGE_KEY]) return;
          loadAll(applyAppearance);
        });
      }

      try {
        mo = new MutationObserver(onStructuralChanges);
        mo.observe(document.documentElement, { childList: true, subtree: true });
        window.addEventListener('resize', scheduleStructuralUpdate);
      } catch (e) {
        NS.warn('theme MutationObserver 啟動失敗', e);
      }
    },
  };

  NS.ui.theme = Theme;
})();
