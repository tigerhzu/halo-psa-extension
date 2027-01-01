/** Simple mode switch, colour picker, dark mode switch and settings link at the end of Halo's icon rail. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el, toast } = NS;
  let root = null;

  const save = patch => NS.settings.merge(patch).catch(error => toast('無法儲存設定：' + error.message, 'error'));

  function build() {
    const toggle = (field, text, title) => el('button', { type: 'button', text, title, onclick: () => save({ [field]: NS.settings.get()[field] !== true }) });
    const simple = toggle('ultimateMode', '簡單', '切換簡單模式');
    const dark = toggle('darkMode', '深色', '切換深色模式');
    const color = el('input', {
      type: 'color', title: '主題色', 'aria-label': '主題色',
      oninput: event => NS.ui.accent.apply(document.documentElement, { ...NS.settings.get(), accent: event.target.value }), // live preview
      onchange: event => save({ accent: event.target.value }),
    });
    root = el('div', { class: 'hpx-control', role: 'group', 'aria-label': 'Halopsa 擴充功能' }, simple, color, dark,
      el('button', { type: 'button', text: '設定', title: '開啟擴充功能設定', onclick: () => chrome.runtime.sendMessage({ type: 'HPX_OPEN_OPTIONS' }) }));
    NS.settings.subscribe(settings => {
      simple.setAttribute('aria-pressed', String(settings.ultimateMode === true));
      dark.setAttribute('aria-pressed', String(settings.darkMode === true));
      color.value = NS.ui.accent.palette(settings.accent).accent;
    });
  }

  NS.ui.control = {
    start: () => {
      const links = document.getElementsByClassName(NS.config.selectors.SIMPLE.NAV_LINK_CLASS);
      NS.core.watch.add({
        name: 'control', when: () => links.length > 0,
        run: on => {
          const nav = on && document.querySelector(NS.config.selectors.SIMPLE.NAV_MENU);
          if (!nav || (root && root.parentElement === nav)) return;
          if (!root) build();
          nav.append(root);
        },
      });
    },
  };
})();
