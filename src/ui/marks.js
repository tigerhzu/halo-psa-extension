/** Marks the few Halo parts the stylesheet cannot find by itself. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const cfg = NS.config.selectors.COLOR;
  let button = null;

  /** Halo does not give this button a title in every layout, so its text counts too. */
  function newTicket() {
    const header = document.getElementById(cfg.HEADER_ID);
    if (!header || (button && header.contains(button))) return header && button;
    const named = Array.from(header.querySelectorAll(cfg.HEADER_CONTROLS))
      .filter(node => [node.title, node.getAttribute('aria-label'), node.textContent].some(text => cfg.NEW_TICKET.test((text || '').trim())));
    // A wrapper may share the name; the button is the one Halo paints.
    button = named.find(node => !/^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(node).backgroundColor)) || named[0] || null;
    if (button) button.setAttribute('data-hpx-new-ticket', '');
    return button;
  }

  function markMenus() {
    cfg.MENUS.forEach(([header, table]) => {
      const current = document.querySelector(header);
      document.querySelectorAll(table + ' tr').forEach(row => {
        const cell = row.querySelector('[data-id]');
        row.toggleAttribute('data-hpx-selected', !!(current && cell && cell.getAttribute('data-id') === current.getAttribute('data-id')));
      });
    });
  }

  NS.ui.marks = {
    newTicket,
    start: () => {
      const menus = document.getElementsByClassName(cfg.MENU_CLASS);
      NS.core.watch.add({ name: 'marks', when: () => true, run: () => { newTicket(); if (menus.length) markMenus(); } });
    },
  };
})();
