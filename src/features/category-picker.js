/**
 * Large Category picker with search and favourites.
 * Halo's own rc-tree-select stays open off-screen and performs every search, expand and selection.
 */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el, toast } = NS;
  const cfg = NS.config.selectors.CATEGORY;
  const CONTROL_MARK = 'data-hpx-category-control';
  const POPUP_MARK = 'data-hpx-category-popup';
  const MAX_FAVORITES = 40;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const keyOf = path => path.join('\u001f');
  const onTicketPage = () => cfg.ROUTE.test(location.pathname);
  /** The open picker. Async steps stop as soon as it is no longer the current one. */
  let active = null;

  function favorites() {
    const seen = new Set();
    const saved = NS.settings.get().categoryFavorites;
    return (Array.isArray(saved) ? saved : []).map(item => (Array.isArray(item) ? { pathTitles: item } : item)) // 1.x saved bare paths
      .filter(item => item && Array.isArray(item.pathTitles)).map(item => ({
      ...item, pathTitles: item.pathTitles.map(clean).filter(Boolean),
    })).filter(item => item.pathTitles.length && !seen.has(keyOf(item.pathTitles)) && seen.add(keyOf(item.pathTitles)));
  }

  async function waitFor(picker, find, timeout = 4000) {
    for (const until = Date.now() + timeout; active === picker; await pause(16)) {
      const value = find();
      if (value || Date.now() >= until) return value || null;
    }
    return null;
  }

  // ── Halo's own control ──
  const findPopup = () => Array.from(document.querySelectorAll(cfg.POPUP)).reverse()
    .find(popup => popup.querySelector(cfg.TREE) && getComputedStyle(popup).display !== 'none') || null;

  /** rc-tree-select opens on mousedown; click and ArrowDown cover other Halo versions. */
  async function openNative(picker) {
    const { combo, control } = picker;
    const target = (control && control.querySelector(cfg.TRIGGER)) || combo;
    const mouse = { bubbles: true, cancelable: true, composed: true, button: 0, buttons: 1 };
    const attempts = [
      () => {
        target.dispatchEvent(new PointerEvent('pointerdown', { ...mouse, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
        target.dispatchEvent(new MouseEvent('mousedown', mouse));
      },
      () => combo.click(),
      () => combo.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, cancelable: true, composed: true })),
    ];
    combo.focus({ preventScroll: true });
    let popup = findPopup();
    for (let index = 0; !popup && index < attempts.length && active === picker; index += 1) {
      attempts[index]();
      popup = await waitFor(picker, findPopup, index < 2 ? 600 : 4000);
    }
    return popup;
  }

  /** Moves Halo's popup off-screen and follows its changes. */
  function adopt(picker, popup) {
    if (picker.popup === popup) return;
    if (picker.popup) picker.popup.removeAttribute(POPUP_MARK);
    picker.popup = popup;
    popup.setAttribute(POPUP_MARK, '');
    if (picker.control) picker.control.setAttribute(CONTROL_MARK, '');
    picker.observer.disconnect();
    picker.observer.observe(popup, { childList: true, subtree: true });
  }

  async function ensureNative(picker) {
    if (picker.combo.getAttribute('aria-expanded') === 'true' && picker.popup.isConnected) return true;
    picker.popup.removeAttribute(POPUP_MARK);
    if (picker.control) picker.control.removeAttribute(CONTROL_MARK);
    const popup = await openNative(picker);
    if (!popup || active !== picker) return false;
    picker.popup = null;
    adopt(picker, popup);
    return true;
  }

  function searchNative(picker, value) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(picker.combo, value);
    picker.combo.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: value, inputType: 'insertText' }));
    picker.combo.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  /** The nodes Halo renders right now; its list is virtual, so this is only a window of the tree. */
  function visibleEntries(picker) {
    const inner = picker.popup.querySelector(cfg.INNER);
    const shift = inner ? new DOMMatrixReadOnly(getComputedStyle(inner).transform).m42 : 0;
    const searching = !!picker.search.value.trim();
    return Array.from(picker.popup.querySelectorAll(cfg.NODE)).map(node => {
      const switcher = node.querySelector(cfg.SWITCHER);
      const expandable = !!switcher && !switcher.classList.contains(cfg.NOOP_CLASS);
      return {
        node, switcher, expandable, title: clean((node.querySelector(cfg.TITLE) || {}).textContent),
        expanded: expandable && switcher.classList.contains(cfg.OPEN_CLASS),
        depth: searching ? 0 : node.querySelectorAll(cfg.INDENT).length, top: Math.round(shift + node.offsetTop),
      };
    }).filter(entry => entry.title);
  }

  function scrollNative(holder, top) {
    holder.scrollTop = top;
    holder.dispatchEvent(new Event('scroll'));
    return pause(16);
  }

  /** Reads the whole list by scrolling the hidden popup once from top to bottom. */
  async function scan(picker) {
    const token = (picker.scan += 1);
    const current = () => active === picker && picker.scan === token;
    clearTimeout(picker.timer);
    picker.busy = true;
    const holder = picker.popup.querySelector(cfg.HOLDER);
    const found = new Map();
    const read = () => visibleEntries(picker).forEach(entry => found.set(entry.top + '|' + entry.depth + '|' + entry.title, entry));
    if (holder) {
      const back = holder.scrollTop;
      const step = Math.max(100, Math.floor(holder.clientHeight * 0.9));
      for (let top = 0; ; top += step) {
        await scrollNative(holder, top);
        if (!current()) return;
        read();
        if (top >= holder.scrollHeight - holder.clientHeight) break;
      }
      await scrollNative(holder, back);
      if (!current()) return;
    } else read();
    const path = [];
    picker.entries = Array.from(found.values()).sort((a, b) => a.top - b.top).map(entry => {
      path.length = entry.depth;
      path[entry.depth] = entry.title;
      return { ...entry, pathTitles: Array.from(path, title => title || '') };
    });
    picker.busy = false;
    renderTree(picker);
  }

  function rescan(picker, delay) {
    if (picker.busy || !picker.popup) return;
    clearTimeout(picker.timer);
    picker.timer = setTimeout(() => { if (active === picker) scan(picker); }, delay);
  }

  /** Scrolls the hidden list to an entry and returns its live node. */
  async function reveal(picker, entry) {
    const holder = picker.popup.querySelector(cfg.HOLDER);
    picker.busy = true;
    if (holder) await scrollNative(holder, Math.max(0, entry.top - holder.clientHeight / 2));
    const found = await waitFor(picker, () => visibleEntries(picker).filter(item => item.title === entry.title && item.depth === entry.depth)
      .sort((a, b) => Math.abs(a.top - entry.top) - Math.abs(b.top - entry.top))[0], 900);
    picker.busy = false;
    return found;
  }

  // ── Actions ──
  async function toggle(picker, entry) {
    if (picker.busy) return;
    picker.status.textContent = '正在' + (entry.expanded ? '收合' : '展開') + '「' + entry.title + '」…';
    const live = await ensureNative(picker) && await reveal(picker, entry);
    if (active !== picker) return;
    if (!live) { toast('Category 展開失敗，請再試一次。', 'error'); return; }
    live.switcher.click();
    await scan(picker);
  }

  async function select(picker, entry) {
    const live = await ensureNative(picker) && await reveal(picker, entry);
    if (active !== picker) return;
    const content = live && live.node.querySelector(cfg.CONTENT);
    if (!content) { toast('無法套用這個 Category，請再試一次。', 'error'); return; }
    content.click();
    await pause(0);
    close(false);
    toast('Category 已套用：' + entry.pathTitles.join(' › '), 'success');
  }

  /** Halo loads branches lazily, so keep re-reading until the wanted entry shows up. */
  async function findEntry(picker, matches) {
    for (let attempt = 0; attempt < 6 && active === picker; attempt += 1) {
      const entry = picker.entries.find(matches);
      if (entry) return entry;
      await pause(40 + attempt * 35);
      await scan(picker);
    }
    return null;
  }

  async function selectFavorite(picker, { pathTitles, searchOnly }) {
    if (picker.applying) return;
    picker.applying = true;
    picker.status.textContent = '正在開啟「' + pathTitles.join(' › ') + '」…';
    const title = pathTitles[pathTitles.length - 1];
    let entry = null;
    if (await ensureNative(picker)) {
      const query = searchOnly ? title : '';
      if (picker.search.value !== query) {
        picker.search.value = query;
        picker.entries = [];
        searchNative(picker, query);
      }
      if (searchOnly) entry = await findEntry(picker, item => item.title === title);
      else {
        for (let depth = 1; depth <= pathTitles.length; depth += 1) {
          const key = keyOf(pathTitles.slice(0, depth));
          entry = await findEntry(picker, item => keyOf(item.pathTitles) === key);
          if (!entry) break;
          if (depth < pathTitles.length && !entry.expanded) {
            const live = entry.expandable && await reveal(picker, entry);
            if (!live) { entry = null; break; }
            live.switcher.click();
            await waitFor(picker, () => !live.node.isConnected || live.switcher.classList.contains(cfg.OPEN_CLASS), 700);
          }
        }
      }
    }
    if (active !== picker) return;
    picker.applying = false;
    if (entry) { await select(picker, entry); return; }
    renderTree(picker);
    toast('找不到這個最愛分類，可能已被移動或更名。', 'error');
  }

  function saveFavorites(picker, next, message) {
    NS.settings.merge({ categoryFavorites: next.slice(0, MAX_FAVORITES) }).then(() => {
      if (message) toast(message, 'success');
      if (active !== picker) return;
      renderFavorites(picker);
      renderTree(picker);
    }, error => toast('無法儲存最愛：' + error.message, 'error'));
  }

  function toggleFavorite(picker, { pathTitles }) {
    const key = keyOf(pathTitles);
    const list = favorites();
    const rest = list.filter(item => keyOf(item.pathTitles) !== key);
    if (rest.length < list.length) saveFavorites(picker, rest, '已從我的最愛移除');
    else saveFavorites(picker, [{ pathTitles, searchOnly: !!picker.search.value.trim() }, ...list], '已加入我的最愛');
  }

  // ── View ──
  const button = (text, title, onclick, props) => el('button', { type: 'button', text, title, 'aria-label': title, onclick, ...props });

  function renderTree(picker) {
    const saved = new Set(favorites().map(item => keyOf(item.pathTitles)));
    const rows = picker.entries.map(entry => {
      const starred = saved.has(keyOf(entry.pathTitles));
      return el('div', {
        class: 'hpx-category-row', role: 'treeitem', 'aria-level': entry.depth + 1, title: entry.pathTitles.join(' › '), style: '--depth:' + entry.depth,
        'aria-expanded': entry.expandable ? String(entry.expanded) : null,
      },
      entry.expandable ? button(entry.expanded ? '−' : '＋', (entry.expanded ? '收合 ' : '展開 ') + entry.title, () => toggle(picker, entry)) : el('span'),
      el('button', { type: 'button', class: 'hpx-category-option', text: entry.title, onclick: () => select(picker, entry) }),
      button(starred ? '★' : '☆', (starred ? '從我的最愛移除 ' : '加入我的最愛 ') + entry.title, () => toggleFavorite(picker, entry), { 'aria-pressed': String(starred) }));
    });
    picker.tree.replaceChildren(...rows);
    if (!picker.applying) picker.status.textContent = rows.length ? rows.length + ' 個分類' : '找不到符合的 Category';
  }

  function editAlias(picker, item, favorite) {
    const input = el('input', { type: 'text', value: favorite.alias || '', maxlength: 48, placeholder: '輸入別名', 'aria-label': '分類別名' });
    item.draggable = false;
    item.replaceChildren(el('form', {
      onsubmit: event => {
        event.preventDefault();
        const alias = clean(input.value);
        saveFavorites(picker, favorites().map(other => (keyOf(other.pathTitles) === keyOf(favorite.pathTitles) ? { ...other, alias: alias || undefined } : other)));
      },
      onkeydown: event => { if (event.key === 'Escape') { event.stopPropagation(); renderFavorites(picker); } },
    }, input, el('button', { type: 'submit', text: '儲存' })));
    input.focus();
    input.select();
  }

  function renderFavorites(picker) {
    const items = favorites().map(favorite => {
      const title = favorite.pathTitles[favorite.pathTitles.length - 1];
      const item = el('div', {
        class: 'hpx-category-favorite', draggable: 'true',
        ondragstart: event => { picker.dragged = item; event.dataTransfer.effectAllowed = 'move'; },
        ondragover: event => {
          if (!picker.dragged) return;
          event.preventDefault();
          const box = item.getBoundingClientRect();
          if (picker.dragged !== item) item[event.clientY < box.top + box.height / 2 ? 'before' : 'after'](picker.dragged);
        },
        ondragend: () => { picker.dragged = null; saveFavorites(picker, Array.from(picker.list.children, node => node.favorite).filter(Boolean)); },
      }, el('button', { type: 'button', class: 'hpx-category-option', title: favorite.pathTitles.join(' › '), onclick: () => selectFavorite(picker, favorite) },
        el('strong', { text: title + (favorite.alias ? '（' + favorite.alias + '）' : '') }), el('small', { text: favorite.pathTitles.slice(0, -1).join(' › ') })),
      button('✎', '編輯 ' + title + ' 的別名', () => editAlias(picker, item, favorite)),
      button('★', '從我的最愛移除 ' + title, () => toggleFavorite(picker, favorite)));
      item.favorite = favorite;
      return item;
    });
    picker.list.replaceChildren(...(items.length ? items : [el('p', { text: '點選分類右側的 ☆ 加入最愛；加入後可拖曳排序。' })]));
  }

  /** Halo closes its popup when focus leaves it; moving into our dialog must not count. */
  function keepOpen(event) {
    if (active && event.relatedTarget && active.layer.contains(event.relatedTarget)) event.stopPropagation();
  }

  function onKeydown(event) {
    if (event.key !== 'Escape' || !active || (event.target.closest && event.target.closest('.hpx-category-favorite form'))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }

  function close(closeNative = true) {
    const picker = active;
    if (!picker) return;
    active = null;
    document.removeEventListener('keydown', onKeydown, true);
    picker.observer.disconnect();
    clearTimeout(picker.timer);
    if (picker.combo) {
      ['blur', 'focusout'].forEach(type => picker.combo.removeEventListener(type, keepOpen, true));
      if (closeNative) { // Halo closes its list when focus leaves it or on an outside press
        picker.combo.focus({ preventScroll: true });
        picker.combo.blur();
        document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      }
    }
    setTimeout(() => {
      if (picker.control) picker.control.removeAttribute(CONTROL_MARK);
      if (picker.popup) picker.popup.removeAttribute(POPUP_MARK);
    }, 0);
    picker.layer.remove();
  }

  async function open(field) {
    close();
    const picker = active = { field, combo: null, control: null, popup: null, entries: [], scan: 0, busy: false, applying: false, timer: 0 };
    picker.observer = new MutationObserver(() => rescan(picker, 32));
    picker.search = el('input', {
      type: 'search', placeholder: '搜尋 Category…', 'aria-label': '搜尋 Category', autocomplete: 'off', disabled: true,
      oninput: () => {
        clearTimeout(picker.typing);
        picker.typing = setTimeout(() => { if (active === picker) { searchNative(picker, picker.search.value); picker.busy = false; rescan(picker, 160); } }, 120);
      },
    });
    picker.status = el('span', { role: 'status', text: '正在載入 Category…' });
    picker.tree = el('div', { class: 'hpx-category-tree', role: 'tree', 'aria-label': 'Category 分類' });
    picker.list = el('div', { class: 'hpx-category-list' });
    const shell = el('div', { class: 'hpx-category-shell', role: 'dialog', 'aria-modal': 'true', 'aria-label': '選擇 Category' },
      el('header', {}, picker.search, picker.status, button('✕', '關閉 Category 選擇器', () => close())),
      el('aside', { 'aria-label': '我的最愛' }, el('h3', { text: '★ 我的最愛' }), picker.list), picker.tree);
    ['mousedown', 'pointerdown', 'touchstart'].forEach(type => shell.addEventListener(type, event => event.stopPropagation()));
    picker.layer = el('div', { class: 'hpx-category-layer', onclick: event => { if (event.target === picker.layer) close(); } }, shell);
    document.body.append(picker.layer);
    document.addEventListener('keydown', onKeydown, true);
    renderFavorites(picker);

    const findCombo = () => field.querySelector(cfg.COMBO);
    if (!findCombo() && field.querySelector(cfg.READ_VALUE)) field.querySelector(cfg.READ_VALUE).click(); // switches the field to edit mode
    picker.combo = await waitFor(picker, findCombo);
    if (active !== picker) return;
    let popup = null;
    if (picker.combo) {
      picker.control = picker.combo.closest(cfg.CONTROL);
      ['blur', 'focusout'].forEach(type => picker.combo.addEventListener(type, keepOpen, true));
      popup = await openNative(picker) && await waitFor(picker, () => { const found = findPopup(); return found && found.querySelector(cfg.NODE) ? found : null; });
    }
    if (active !== picker) return;
    if (!popup) { close(); toast('Halo 沒有開啟 Category 清單，請再試一次。', 'error'); return; }
    adopt(picker, popup);
    await scan(picker);
    if (active !== picker) return;
    picker.search.disabled = false;
    picker.search.focus({ preventScroll: true });
  }

  function reconcile(wanted) {
    if (active && (!wanted || !active.field.isConnected)) close();
    if (!wanted) return;
    document.querySelectorAll(cfg.LABEL).forEach(label => {
      const field = label.closest(cfg.FIELD);
      if (!field || field.querySelector('.hpx-category-button')) return;
      field.append(el('button', {
        type: 'button', class: 'hpx-btn hpx-category-button', text: '▦ 選擇', title: '開啟大型 Category 選擇器',
        onclick: event => { event.preventDefault(); event.stopPropagation(); open(field); },
      }));
    });
    const popup = active && active.popup && active.combo.getAttribute('aria-expanded') === 'true' && findPopup();
    if (popup && popup !== active.popup) { adopt(active, popup); rescan(active, 20); }
  }

  NS.features.categoryPicker = {
    close,
    start: () => {
      const labels = document.getElementsByTagName('label');
      NS.core.watch.add({ name: 'category', run: reconcile, when: () => labels.length > 0 && onTicketPage() });
    },
  };
})();
