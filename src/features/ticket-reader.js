/** Read-only window with the complete activity history of the open ticket. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el, toast } = NS;
  const cfg = NS.config.selectors.READER;
  // Resolved now: after an extension update this page can no longer call chrome.runtime.
  const STYLESHEET = chrome.runtime.getURL('src/styles/reader-window.css');
  const KINDS = { email: '郵件', note: '紀錄', status: '狀態' };
  let popup = null;
  let ui = null;
  let sync = 0;

  const text = node => ((node && node.innerText) || '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
  const panel = () => Array.from(document.querySelectorAll('.details-form-holder.ticketdetails [role="tabpanel"]'))
    .find(node => node.querySelector(cfg.ITEM)) || null;

  function identity() {
    const heading = Array.from(document.querySelectorAll('h1, h2')).map(text).find(value => /\[ID:\s*\d+\]/i.test(value));
    const id = new URL(location.href).searchParams.get('id') || (heading ? String(Number(/\d+/.exec(heading)[0])) : '');
    return { id, summary: text(document.querySelector(cfg.SUMMARY)) };
  }

  function contentOf(item) {
    const content = item.querySelector('.actioncontent');
    if (!content) return '';
    const frame = content.querySelector('iframe');
    try {
      const doc = frame && frame.contentDocument;
      if (doc && doc.body && doc.body.innerHTML) {
        return NS.core.sanitizer.sanitize(doc.body.innerHTML, doc.baseURI === 'about:blank' ? document.baseURI : doc.baseURI);
      }
    } catch (error) { /* cross-origin frame: fall back to the visible content */ }
    return text(content) || content.querySelector('img') ? NS.core.sanitizer.sanitize(content.innerHTML, document.baseURI) : '';
  }

  function collectItem(item) {
    const field = name => text(item.querySelector(name));
    const outcome = field('.outcome') || '活動更新';
    const label = (outcome + ' ' + field('.history-header')).toLowerCase();
    return {
      outcome, meta: [field('.who'), field('.when'), field('.time') && '耗時 ' + field('.time'), field('.status-avatar')].filter(Boolean),
      email: field('.emailheader'), html: contentOf(item),
      kind: /email|mail|信件|郵件|寄信/.test(label) ? 'email' : /note|備註|筆記|處理紀錄|處理記錄/.test(label) ? 'note' : 'status',
    };
  }

  const collect = () => ({ ticket: identity(), items: panel() ? Array.from(panel().querySelectorAll(cfg.ITEM), collectItem) : [] });

  /** Halo loads history in pages while scrolling; scroll until nothing new arrives, then go back. */
  async function loadAll() {
    const scroller = panel() && panel().querySelector(cfg.SCROLLER);
    if (!scroller) return;
    const top = scroller.scrollTop;
    const scrollTo = position => { scroller.scrollTop = position; scroller.dispatchEvent(new Event('scroll', { bubbles: true })); };
    let height = scroller.scrollHeight;
    for (let round = 0, stable = 0; round < 15 && stable < 3; round += 1) {
      scrollTo(scroller.scrollHeight);
      await new Promise(resolve => setTimeout(resolve, 350));
      stable = scroller.scrollHeight === height ? stable + 1 : 0;
      height = scroller.scrollHeight;
    }
    scrollTo(top);
  }

  function card(item, index) {
    const body = el('div', { class: 'body' });
    if (item.html) {
      body.innerHTML = item.html;
      body.querySelectorAll('a').forEach(link => { link.target = '_blank'; link.rel = 'noopener noreferrer'; });
    } else body.append(el('p', { class: 'empty', text: item.kind === 'status' ? '此筆為狀態更新，沒有文字內容。' : '此筆活動沒有可讀取的內文。' }));
    const node = el('details', { class: 'card', open: true, 'data-kind': item.kind },
      el('summary', {}, el('span', { class: 'number', text: String(index + 1).padStart(2, '0') }), el('strong', { text: item.outcome }),
        el('span', { class: 'kind', text: KINDS[item.kind] }), ...item.meta.map(value => el('span', { text: value }))),
      item.email ? el('div', { class: 'email', text: item.email }) : null, body);
    node.searchText = [item.outcome, ...item.meta, item.email, body.textContent].join(' ').toLowerCase();
    return node;
  }

  function message(value) {
    ui.main.replaceChildren(el('p', { class: 'message', role: 'status', text: value }));
    ui.count.textContent = '';
  }

  function filter() {
    const query = ui.search.value.trim().toLowerCase();
    const cards = ui.cards || [];
    cards.forEach(node => { node.hidden = !node.searchText.includes(query) || !(ui.kind.value === 'all' || node.dataset.kind === ui.kind.value); });
    const visible = cards.filter(node => !node.hidden).length;
    ui.count.textContent = visible + ' / ' + cards.length + ' 筆';
    ui.none.hidden = visible > 0;
  }

  function render({ ticket, items }) {
    ui.title.textContent = popup.document.title = ticket.id ? 'Ticket ' + ticket.id : 'Ticket 閱讀視窗';
    ui.summary.textContent = ticket.summary;
    if (!items.length) { ui.cards = []; message('目前找不到活動內容。請確認停留在 Ticket 的 Progress 分頁，再按「重新同步」。'); return; }
    ui.cards = items.map(card);
    ui.none = el('p', { class: 'message', role: 'status', text: '沒有符合條件的活動。' });
    ui.main.replaceChildren(...(ui.oldestFirst ? ui.cards.slice().reverse() : ui.cards), ui.none);
    filter();
  }

  async function refresh() {
    const current = (sync += 1);
    message('正在載入完整活動歷程…');
    try {
      await loadAll();
      if (current === sync && !popup.closed) render(collect());
    } catch (error) {
      NS.warn('Reader sync failed', error);
      if (current === sync && !popup.closed) message('活動內容整理失敗，請回到 HaloPSA 後再按「重新同步」。');
    }
  }

  function buildWindow(target) {
    const doc = target.document;
    const button = (label, title, onclick) => el('button', { type: 'button', text: label, title, onclick });
    ui = { oldestFirst: false, size: 16, cards: [] };
    const zoom = step => {
      ui.size = Math.max(12, Math.min(24, ui.size + step));
      doc.documentElement.style.setProperty('--size', ui.size + 'px');
    };
    ui.title = el('h1');
    ui.summary = el('p');
    ui.search = el('input', { type: 'search', placeholder: '搜尋活動內容、姓名或日期…', 'aria-label': '搜尋工單活動', oninput: filter });
    ui.kind = el('select', { 'aria-label': '活動類型', onchange: filter },
      ...[['all', '全部活動'], ['email', '郵件往來'], ['note', '處理 Note'], ['status', '狀態更新']].map(([value, label]) => el('option', { value, text: label })));
    ui.count = el('span', { class: 'count', 'aria-live': 'polite' });
    ui.main = el('main', { 'aria-label': '工單活動歷程' });
    const order = button('新 → 舊', '切換活動顯示順序', () => {
      ui.oldestFirst = !ui.oldestFirst;
      order.textContent = ui.oldestFirst ? '舊 → 新' : '新 → 舊';
      Array.from(ui.main.querySelectorAll('.card')).reverse().forEach(node => ui.main.insertBefore(node, ui.none));
    });
    const collapse = button('全部收合', '收合或展開全部活動', () => {
      const open = ui.cards.every(node => !node.open);
      ui.cards.forEach(node => { node.open = open; });
      collapse.textContent = open ? '全部收合' : '全部展開';
    });
    doc.documentElement.lang = 'zh-Hant';
    const { accent: chosen, darkMode } = NS.settings.get();
    const accent = NS.ui.accent.palette(chosen, darkMode === true);
    doc.documentElement.toggleAttribute('data-dark', darkMode === true);
    Object.entries(accent).forEach(([name, value]) => doc.documentElement.style.setProperty('--' + name, value));
    // Everything is built first, so a failure can never leave a half-empty window.
    doc.head.replaceChildren(el('link', { rel: 'stylesheet', href: STYLESHEET }));
    doc.body.replaceChildren(
      el('header', {}, ui.title, ui.summary,
        el('div', { class: 'tools' }, ui.search, ui.kind, order, collapse, button('A−', '縮小文字', () => zoom(-1)), button('A＋', '放大文字', () => zoom(1)),
          button('重新同步', '重新讀取目前的活動歷程', refresh),
          button('列印', '列印', () => { ui.cards.forEach(node => { node.open = true; }); target.print(); }),
          button('關閉', '關閉視窗', () => target.close()), ui.count)),
      ui.main);
    popup = target;
  }

  function open() {
    if (!panel()) { toast('請先切到 Ticket 的 Progress 分頁', 'error'); return; }
    try {
      if (!popup || popup.closed) {
        const { availWidth, availHeight, availLeft = 0, availTop = 0 } = window.screen;
        const width = Math.max(760, Math.min(1280, availWidth - 80));
        const height = Math.max(620, Math.min(980, availHeight - 70));
        const target = window.open('about:blank', 'hpx-ticket-reader-window', 'popup=yes,resizable=yes,scrollbars=yes,width=' + width +
          ',height=' + height + ',left=' + Math.round(availLeft + (availWidth - width) / 2) + ',top=' + Math.round(availTop + (availHeight - height) / 2));
        if (!target) { toast('瀏覽器阻擋了閱讀視窗，請允許此網站開啟彈出式視窗', 'error'); return; }
        buildWindow(target);
      }
      popup.focus();
      refresh();
    } catch (error) {
      popup = null;
      NS.warn('Reader window failed', error);
      toast('閱讀視窗載入失敗，請重新整理 HaloPSA 後再試一次', 'error');
    }
  }

  function reconcile() {
    const bar = document.querySelector(cfg.BUTTON_BAR);
    if (bar && !bar.querySelector('.hpx-reader-button')) {
      bar.append(el('button', { type: 'button', class: 'solidbutton fabtn hpx-reader-button', text: '↗ 閱讀視窗', title: '在獨立視窗閱讀完整活動歷程', onclick: open }));
    }
  }

  NS.features.ticketReader = {
    collect, buildWindow, render,
    start: () => {
      const forms = document.getElementsByClassName('details-form-holder ticketdetails');
      NS.core.watch.add({ name: 'ticket-reader', run: reconcile, when: () => forms.length > 0 });
    },
  };
})();
