/** Every HaloPSA-specific selector lives here; adjust this file first when Halo changes. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const incidentActions = ['[InfoSec]Email User', '[InfoSec] Email User', 'Update Incident', 'Cancel Incident'];
  const stages = [
    'Re-Assign', 'Re Assign', 'Reassign', 'First Contact', 'Pending', 'In Progress', 'P-In Progress', 'On Hold',
    'Postponed', 'Awaiting Customer', 'Awaiting Customer Reply', 'Vendor Processing', 'Resolve Ticket', 'Resolved Ticket',
  ];

  NS.config.selectors = {
    /** Rows that stream data on their own: ticket lists and finished history items. */
    PASSIVE: '.ReactTable .rt-tbody, .action-history-item[data-id]:not(.isadding):not([data-id="-1"]):not(:has(.newaction))',
    OWN_UI: '.hpx-toolbar, .hpx-tta, .hpx-control, .hpx-toast-container, .hpx-ts-dialog, .hpx-category-layer, .hpx-team-shortcuts',

    /** Ordered by priority: the first match inside one editor root wins. */
    EDITORS: [
      '.fr-element[contenteditable="true"]',
      '.ck-editor__editable[contenteditable="true"]',
      '.mce-content-body[contenteditable="true"]',
      'iframe.tox-edit-area__iframe',
      'div.note-editable[contenteditable="true"]',
      '[contenteditable="true"]',
    ],
    /** Classes that announce an editor; a bare contenteditable only counts inside an open action. */
    EDITOR_HINT: '.newaction, .fr-element, .ck-editor__editable, .mce-content-body, .tox-edit-area__iframe, .note-editable',
    EDITOR_ROOT: '.fr-box, .ck-editor, .tox-tinymce, .note-editor',
    FIELD_KEYWORDS: ['activity', 'internal', 'resolution', 'update', 'note', '活動', '內部', '解決', '更新', '備註'],
    NEW_TICKET: '.new-ticket-screen, [data-testid*="new-ticket" i], [data-test*="new-ticket" i], [class*="new-ticket" i], [class*="newticket" i]',

    /** Email actions: the CC value field, its visible react-select input and the action title. */
    CC: {
      FIELD: 'input[name="emailcc" i], input[name*="emailcc" i], input[name="cc" i], input[id="cc" i]',
      OTHER_RECIPIENTS: 'input[name="emailto" i], input[name="emailbcc" i]',
      CONTROL: 'input[id^="react-select" i], input[role="combobox"]',
      WINDOW: '[class*="email" i], [class*="mail" i], [role="dialog"], form',
      COMPOSER: 'form, [role="dialog"]',
      ACTION: '.newaction',
      TITLE_CLASS: 'history-header',
      TITLES: ['.history-header .outcome.oneline', '.history-header .outcome', '.history-header'],
      EMAIL_TITLES: ['email user', 'first contract', 'first contact', 'resolve ticket', 'resolved ticket'],
      NOTE_TITLES: ['activity note', 'internal note', '活動備註', '內部備註'],
    },

    /** Parts of Halo that need a mark before the stylesheet can colour them. */
    COLOR: {
      HEADER_ID: 'halo-nav',
      HEADER_CONTROLS: 'button, a, [role="button"], .nhd-nav-btn',
      NEW_TICKET: /^[^a-z0-9]*new ticket$/i,
      MENU_CLASS: 'treeview-view-options',
      /** The open menu only paints its selection inline; the header above it knows the id. */
      MENUS: [['#tv-selected-view-name', '.viewselect-table'], ['#tv-selected-filter-name', '.filterselect-table']],
    },

    /** Halo's own themes: one class on the app container, dialogs and popups. */
    THEME: {
      LIGHT: ['theme-light', 'theme-light2'],
      DARK: 'theme-dark',
      TREE_LIGHT: 'tree-theme-light',
      TREE_DARK: 'tree-theme-dark',
      APP_CLASS: 'app-container',
      /** Sandboxed frames holding emails and HTML notes. */
      MAIL_CLASSES: ['halo-html-renderer', 'halo-html-renderer-auto-width'],
      EDITOR_CLASS: 'fr-box',
      /** The dark theme forces grey text on every span in here unless the item opts out with this class. */
      EDITOR_ITEM: '.action-history-item, .rich',
      KEEP_COLOURS: 'nocolouroverride',
      /** Pages without a theme class; they stay light. */
      UNTHEMED: /^\/(?:auth|login|logout|portal)(?:\/|$)/i,
    },

    TIMESHEET: {
      SCREEN_CLASS: 'timesheet-screen',
      EVENT: '.rbc-event',
      EVENT_LABEL: '.rbc-event-label',
      EVENT_CONTENT: '.rbc-event-content',
    },

    READER: {
      BUTTON_BAR: '.details-form-holder.ticketdetails .tabControls .history-options.buttons-container',
      ITEM: '.action-history-item',
      SCROLLER: '.infinite-scroll-component',
      SUMMARY: '.summary-header .noedit-value',
    },

    CATEGORY: {
      ROUTE: /^\/(?:tickets|newticket)(?:\/|$)/i,
      LABEL: 'label[for^="input-field-for-category_1"]',
      FIELD: '.col-md-12',
      READ_VALUE: '.noedit-value .read-value.readedit',
      CONTROL: '.rc-tree-select',
      TRIGGER: '.rc-tree-select-selector',
      COMBO: 'input[id^="input-field-for-category_1"][role="combobox"]',
      POPUP: '.rc-tree-select-dropdown:not(.rc-tree-select-dropdown-hidden)',
      TREE: '.rc-tree-select-tree',
      HOLDER: '.rc-tree-select-tree-list-holder',
      INNER: '.rc-tree-select-tree-list-holder-inner',
      NODE: '.rc-tree-select-tree-treenode',
      TITLE: '.rc-tree-select-tree-title',
      CONTENT: '.rc-tree-select-tree-node-content-wrapper',
      SWITCHER: '.rc-tree-select-tree-switcher',
      INDENT: '.rc-tree-select-tree-indent-unit',
      OPEN_CLASS: 'rc-tree-select-tree-switcher_open',
      NOOP_CLASS: 'rc-tree-select-tree-switcher-noop',
    },

    /** Simple mode. Every section is skipped (never guessed) when its structure is missing. */
    SIMPLE: {
      /** The teams simple mode shows: Halo's name, the label below the icon, the icon. */
      TEAMS: [['Op Team A', 'Team A', 'a'], ['Op Team B', 'Team B', 'b'], ['Op Team C', 'Team C', 'c'], ['SecOp Team A', 'SecOp', 'security']],
      TREE_ID: 'halo-tree',
      TEAM_ROW: '.treeviewnode[data-level]',
      TEAM_TITLE: '.nodetitle',
      TEAM_EXPAND: '[aria-expanded], [data-expanded], [data-collapsed], [class*="chevron" i], [class*="caret" i], [class*="expand" i]',
      NAV_LINK_CLASS: 'app-side-link',
      NAV_MENU: '#app-nav-menu .app-nav-menu-sidebar',
      NAV_HIDE: ['Service Desk', 'Projects', 'Calendar', 'Customers', 'Assets', 'My Approvals', 'Knowledge Base',
        'Suppliers', 'Search', 'Reporting', 'Dashboard', 'My Config'],
      HEADER_BUTTONS: '#halo-nav .nhd-nav-rightAlign > .buttoncontainer > .nhd-nav-btn[title]',
      HEADER_KEEP: ['New Ticket', 'Search', 'Search (Ctrl + Shift + F)'],
      TITLE_CLASS: 'details_page_title',
      ACTION_BAR: '.details_page_title .buttons-container:has(> .actionmenubtn)',
      ACTION_BUTTON: ':scope > .actionmenubtn',
      ACTION_MENU: ':scope > [role="listbox"]',
      ACTION_ITEM: ':scope > .menu > .item[role="option"]',
      ACTION_KEEP: [...incidentActions, ...stages, 'More', 'More Actions', 'More options', 'Back', 'Go back'],
      ACTION_KEEP_MORE: [...incidentActions, 'Email User', 'Activity Note', 'Final Check with Customer/Sales'],
      /** Halo shortens this label in the bar and spells it out in More. */
      INFOSEC_RESOLVED: /^\[info ?sec\] ?resolved(?:$|[ .…])/,
      UTILITY_BUTTON: '.details_page_title :is(button, a, [role="button"])',
      /** A dialog keeps its own buttons: one of them closes it. */
      DIALOG: '.modal-overlay, .modal-overlay2, [role="dialog"]',
      GROUP_HEADER_CLASS: 'details-group-header',
      GROUP: '.details-group',
      GROUP_ROW: ':scope > .info.info-form > .col-md-12.inline.nopad',
      DETAILS: [
        { headings: ['Ticket Information'],
          keep: ['Date Created', 'Ticket Type', 'Status', 'Team', 'Assigned Agent', 'Additional Agents', 'Time Recorded', 'Impact', 'Category'] },
        { headings: ['End-User Details', 'End User Details'],
          keep: ['User', 'Top Level', 'Client', 'Site', 'Email Address', 'Phone Number', 'Site Phone Number'] },
      ],
    },
  };
})();
