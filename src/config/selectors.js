/**
 * selectors.js
 * 編輯器偵測規則。這是上線後「最常需要對著實際 DOM 微調」的檔案。
 *
 * 設計原則：editor-agnostic（編輯器無關）。
 * 我們不假設 HaloPSA 用哪一套富文字編輯器，而是依序嘗試多種常見簽章，
 * 涵蓋 Froala / CKEditor / TinyMCE / 通用 contenteditable / textarea 保底。
 *
 * 微調方式：在 HaloPSA 開啟編輯器 → 右鍵「檢查」→ 找到實際可編輯元素的 class，
 * 把它加進 EDITOR_SELECTORS 最前面即可。
 */
(function () {
  'use strict';
  const NS = window.__HPX;
  const ticketListRows = '.ReactTable .rt-tbody';
  const readOnlyActivity = '.action-history-item[data-id]:not(.isadding):not([data-id="-1"]):not(:has(.newaction))';
  // Halo can move workflow actions between the title bar and More as space changes.
  const incidentActions = ['[InfoSec]Email User', '[InfoSec] Email User', 'Update Incident', 'Cancel Incident'];

  NS.config.selectors = {
    SILVER: {
      TICKETS_ROUTE: /^\/tickets(?:\/|$)/i,
      LIST: '.app-container.theme-light :is(.container-full.mainview, .halo-ticket-list)',
      TABLE: '.ReactTable',
      BODY: '.rt-tbody',
      ROW: '.rt-tr-group',
      DETAIL: '.details-container, .details_page_title, .new-ticket-screen, .ticketDetailsScreen',
      INTERACTIVE: 'a, button, input, select, textarea, [role="button"], [role="option"], [role="dialog"], [contenteditable], .rt-tr-group, .menu, .modal, .hpx-sidebar-controls, .hpx-sidebar-popover',
    },
    /**
     * 編輯器內容（可編輯區）的候選 selector，依優先序嘗試。
     * 命中其一即視為一個編輯器實例。
     */
    EDITOR_SELECTORS: [
      '.fr-element[contenteditable="true"]', // Froala
      '.ck-editor__editable[contenteditable="true"]', // CKEditor 5
      '.mce-content-body[contenteditable="true"]', // TinyMCE (inline)
      'iframe.tox-edit-area__iframe', // TinyMCE (classic, iframe)
      'div.note-editable[contenteditable="true"]', // Summernote
      '[contenteditable="true"]', // 通用 contenteditable
      'textarea.hpx-target', // 明確標記的 textarea（保底，需手動加 class）
    ],

    /**
     * 用於判斷某個編輯器是否屬於目標欄位的關鍵字（會比對編輯器鄰近的
     * label / tab / 容器文字，大小寫不敏感、含中英）。
     */
    FIELD_KEYWORDS: [
      'activity',
      'internal note',
      'internal',
      'resolution',
      'update',
      'note',
      '活動',
      '內部',
      '解決',
      '更新',
      '備註',
    ],

    /**
     * 欄位辨識模式：
     *  - 'loose'（預設）：辨識不到目標欄位時，仍對所有偵測到的編輯器套用功能。
     *  - 'strict'：只有當編輯器鄰近文字命中 FIELD_KEYWORDS 才套用。
     */
    fieldMatchMode: 'loose',

    /**
     * 往上回溯幾層父節點來尋找 label / 欄位文字。
     */
    labelLookupDepth: 6,

    /**
     * Extension 工具列的掛載規則（UI Mounting）。
     * 工具列一律掛在富文字編輯器 DOM「之外」的正常 document flow，
     * 插在 editor 欄位 label（Note 的「note」、Email 的「Service Status
     * Note」）正上方。Email User 因此位於 To / Cc / 聯絡人工具列之下、
     * label 之上，且不建立會蓋過 Halo 原生 autocomplete 的圖層。
     */
    TOOLBAR_MOUNT: {
      /**
       * 富文字編輯器「最外層 wrapper」的候選 selector。
       * EDITOR_SELECTORS 命中的是內層可編輯區；工具列必須掛在這層 wrapper 之外，
       * 才不會被編輯器 rerender / scroll / overflow 影響。
       */
      EDITOR_ROOT_SELECTORS: [
        '.fr-box', // Froala（HaloPSA 主要編輯器）
        '.ck-editor', // CKEditor 5
        '.tox-tinymce', // TinyMCE (classic)
        '.note-editor', // Summernote
      ],

      /**
       * Email action 的強訊號欄位（HaloPSA 專屬命名，與 besties-config 同源）。
       * 從 editor root 往上回溯時，第一個包含這些欄位的祖先即視為 Email action 容器。
       */
      EMAIL_FIELD_SELECTORS: [
        'input[name="emailto" i]',
        'input[name="emailcc" i]',
        'input[name="emailbcc" i]',
      ],

      /** 從 editor root 往上找 Email action 容器的最大層數。 */
      ACTION_LOOKUP_DEPTH: 8,

      /** editor 欄位 label（例如「note」）的文字長度上限。 */
      NOTE_LABEL_MAX_LENGTH: 40,

      /** 從 editor root 往上穿過「薄 wrapper」找欄位 label 的最大層數。 */
      NOTE_LABEL_LOOKUP_DEPTH: 3,
    },

    /**
     * 「Cute」主題用：HaloPSA 左側選單容器的候選 selector。
     * 偵測到後會被加上 marker class（hpx-theme-sidebar），CSS 只認那個 marker，
     * 所以這裡找錯/找不到都不會誤套到其他區塊。
     * 另有幾何檢查（靠左、夠高、夠窄）避免誤標到內容區。
     * ★ 不確定就用 F12 回報實際 class，加進清單最前面即可。
     */
    SIDEBAR_SELECTORS: [
      '#sidebar',
      '.sidebar',
      '#side-menu',
      '.side-menu',
      '.side-nav',
      '.sidenav',
      '.app-sidebar',
      '.main-sidebar',
      '.left-sidebar',
      '.nav-sidebar',
      'nav[class*="side" i]',
      '[class*="sidebar" i]',
      'aside',
      /* HaloPSA 展開側邊欄 / ticket list / 篩選 panel 常見 class 特徵 */
      '[class*="navigation" i]',
      '[class*="ticketlist" i]',
      '[class*="ticket-list" i]',
      '[class*="view-list" i]',
      '[class*="list-view" i]',
      '[class*="leftpanel" i]',
      '[class*="left-panel" i]',
      '[class*="leftcol" i]',
      '[class*="left-col" i]',
      '[class*="subnav" i]',
      '[class*="sub-nav" i]',
      '[class*="treeview" i]',
      '[class*="tree-view" i]',
      '[role="navigation"]',
      '[role="complementary"]',
    ],

    /**
     * 用來判斷「目前頁面確實是 HaloPSA」的簽章 selector（runtime 守門，
     * 任一命中即視為 Halo 頁面）。避免在被 matches 誤涵蓋的網站上執行。
     */
    HALO_SIGNATURE_SELECTORS: [
      'app-root', // Angular 應用根節點
      '[class*="halo"]',
      'link[href*="halo"]',
      'script[src*="halo"]',
    ],

    /**
     * Timesheet 使用 React Big Calendar。這些 selector 集中放在設定層，
     * 避免功能模組散落 HaloPSA 專屬 class。
     */
    TIMESHEET: {
      screenClass: 'timesheet-screen',
      calendar: '.rbc-calendar.rbc-addons-dnd',
      event: '.rbc-event',
      eventLabel: '.rbc-event-label',
      eventContent: '.rbc-event-content',
      dayColumn: '.rbc-day-slot',
    },

    TICKET_READER: {
      rootClasses: 'details-form-holder ticketdetails',
      mountContainer: '.tabControls',
    },

    // Sections that stream data independently of Halo's navigation and forms.
    PASSIVE_RENDER_SELECTOR: ticketListRows + ',' + readOnlyActivity,
    READ_ONLY_ACTIVITY_SELECTOR: readOnlyActivity,

    /** Halo 原生 Category 欄位與 rc-tree-select popup。 */
    CATEGORY_PICKER: {
      FIELD_LABEL_SELECTOR: 'label[for^="input-field-for-category_1"]',
      FIELD_CONTAINER_SELECTOR: '.col-md-12',
      READ_VALUE_SELECTOR: '.noedit-value .read-value.readedit',
      NATIVE_CONTROL_SELECTOR: '.rc-tree-select',
      NATIVE_TRIGGER_SELECTOR: '.rc-tree-select-selector',
      NATIVE_COMBOBOX_SELECTOR: 'input[id^="input-field-for-category_1"][role="combobox"]',
      NATIVE_POPUP_SELECTOR: '.rc-tree-select-dropdown',
      NATIVE_POPUP_HIDDEN_CLASS: 'rc-tree-select-dropdown-hidden',
      NATIVE_TREE_SELECTOR: '.rc-tree-select-tree',
      NATIVE_SCROLL_HOLDER_SELECTOR: '.rc-tree-select-tree-list-holder',
      NATIVE_SCROLL_INNER_SELECTOR: '.rc-tree-select-tree-list-holder-inner',
      NATIVE_NODE_SELECTOR: '.rc-tree-select-tree-treenode',
      NATIVE_TITLE_SELECTOR: '.rc-tree-select-tree-title',
      NATIVE_CONTENT_SELECTOR: '.rc-tree-select-tree-node-content-wrapper',
      NATIVE_SWITCHER_SELECTOR: '.rc-tree-select-tree-switcher',
      NATIVE_INDENT_SELECTOR: '.rc-tree-select-tree-indent-unit',
      NATIVE_SWITCHER_OPEN_CLASS: 'rc-tree-select-tree-switcher_open',
      NATIVE_SWITCHER_NOOP_CLASS: 'rc-tree-select-tree-switcher-noop',
      SEARCH_DEBOUNCE_MS: 120,
      VIRTUAL_SCAN_DELAY_MS: 16,
      NATIVE_WAIT_MS: 4000,
    },

    /**
     * 極致模式的 HaloPSA DOM 規則。
     *
     * 原則：
     *  - selector 只負責縮小候選範圍，真正套用前仍會用精確文字與區塊簽章驗證。
     *  - data-* / aria / role 優先，class 子字串只作 fallback。
     *  - 不使用 nth-child，也不依賴 minified / hash class。
     *  - Halo 改版後若實際 DOM 不再符合，模組會跳過該區塊並 warning，不會猜測性隱藏。
     */
    ULTIMATE_MODE: {
      STORAGE_KEY: 'hpx_settings',
      SETTING_FIELD: 'ultimateMode',
      TEAMS_FIELD: 'ultimateTeams',
      TEAM_CATALOG_VERSION_FIELD: 'ultimateTeamsCatalogVersion',
      TEAM_CATALOG_VERSION: 2,
      DEFAULT_TEAM_ITEMS: [
        'Op Team A', 'Op Team B', 'Op Team C', 'Other Support',
        'Project Manager', 'SecOp Team A', 'Technical Solutions Division',
        'RD', 'Thailand Team', 'Sales&Admin',
      ],
      TEAM_PRESETS: [
        { id: 'op-team-a', label: 'Op Team A', teams: ['Op Team A'] },
        { id: 'op-team-b', label: 'Op Team B', teams: ['Op Team B'] },
        { id: 'op-team-c', label: 'Op Team C', teams: ['Op Team C'] },
        { id: 'other-support', label: 'Other Support', teams: ['Other Support'] },
        { id: 'project-manager', label: 'Project Manager', teams: ['Project Manager'] },
        { id: 'secop-team-a', label: 'SecOp Team A', teams: ['SecOp Team A'] },
        { id: 'technical-solutions-division', label: 'Technical Solutions Division', teams: ['Technical Solutions Division'] },
        { id: 'rd', label: 'RD', teams: ['RD'] },
        { id: 'thailand-team', label: 'Thailand Team', teams: ['Thailand Team'] },
        { id: 'sales-admin', label: 'Sales&Admin', teams: ['Sales&Admin'] },
      ],
      HIDDEN_CLASS: 'halo-ultimate-hidden',
      OWNED_ATTR: 'data-hpx-ultimate-hidden',
      SECTION_ATTR: 'data-hpx-ultimate-section',
      KEEP_ATTR: 'data-hpx-ultimate-keep',
      SCAN_DEBOUNCE_MS: 32,
      MAX_MUTATION_WAIT_MS: 240,
      ROUTE_POLL_MS: 800,
      NEW_TICKET_ROOT_SELECTORS: [
        '.new-ticket-screen',
        '[data-testid*="new-ticket" i]',
        '[data-test*="new-ticket" i]',
        '[class*="new-ticket" i]',
        '[class*="newticket" i]',
      ],
      OBSERVER_URGENT_SELECTORS: [
        '#halo-tree',
        // Halo 先掛空的 tree / nav 容器，資料回來後才逐批塞入 row 與 icon link；
        // 這些晚到節點也必須觸發同步 reconcile，才能趕在該幀 paint 前隱藏。
        '#halo-tree .treeviewnode',
        '.app-side-link',
        '#app-nav-menu .app-nav-menu-sidebar',
        '.details_page_title',
        '.details-group-header',
        '.timesheet-screen',
        '.new-ticket-screen',
        '[data-testid*="new-ticket" i]',
        'header',
        '[role="banner"]',
        '[data-testid*="header" i]',
        '[data-testid*="top-bar" i]',
        '[class*="app-header" i]',
        '[class*="topbar" i]',
      ],
      TEXT_SUBTREE_SKIP_SELECTOR: 'ul, ol, [role="group"], [role="tree"], [role="menu"]',
      TEXT_CANDIDATE_SELECTORS: [
        'button', 'a', 'span', 'div', 'p', 'li', 'label', 'dt', 'th',
        '[role]', '[aria-label]', '[title]', '[data-label]', '[data-field-name]',
      ],
      MAX_LABEL_TEXT_LENGTH: 100,

      OWN_UI_ROOT_SELECTORS: [
        '.hpx-toolbar',
        '.hpx-sp',
        '.hpx-sp-pet',
        '.hpx-sidebar-controls',
        '.hpx-sidebar-popover',
        '.hpx-toast-container',
        '.hpx-ts-preview-backdrop',
        '.hpx-tta',
        '.hpx-ultimate-team-shortcuts',
        '.hpx-ultimate-timesheets-logo',
        '.hpx-onboarding-overlay',
      ],

      SIDEBAR: {
        HALO_TREE_ROOT: '#halo-tree',
        HALO_TEAM_ROW_SELECTOR: '.treeviewnode',
        HALO_TEAM_TITLE_SELECTOR: '.nodetitle',
        HALO_TEAM_EXPAND_STATE_SELECTORS: [
          '[aria-expanded]',
          '[data-expanded]',
          '[data-collapsed]',
        ],
        HALO_TEAM_EXPAND_CONTROL_SELECTORS: [
          '[aria-label*="expand" i]',
          '[title*="expand" i]',
          '[aria-label*="collapse" i]',
          '[title*="collapse" i]',
          '[role="button"][aria-expanded]',
          'button[aria-expanded]',
          '[class*="chevron" i]',
          '[class*="caret" i]',
          '[class*="tree-toggle" i]',
          '[class*="expand" i]',
        ],
        HALO_ICON_LINK_SELECTOR: '.app-side-link',
        HALO_NAV_MENU_SELECTOR: '#app-nav-menu .app-nav-menu-sidebar',
        SHORTCUTS_ROOT_CLASS: 'hpx-ultimate-team-shortcuts',
        SHORTCUT_CLASS: 'hpx-ultimate-team-shortcut',
        PENDING_TEAM_KEY: 'hpx_ultimate_pending_team',
        TICKETS_ROUTE: '/tickets?area=1&mainview=team&viewid=0',
        ROOT_SELECTORS: [
          '#halo-tree',
          '[data-testid="sidebar"]',
          '[data-testid*="side-navigation" i]',
          'nav[aria-label*="navigation" i]',
          '[role="navigation"][aria-label*="side" i]',
        ],
        ITEM_CONTAINER_SELECTORS: [
          '[role="treeitem"]',
          '[role="menuitem"]',
          'li',
          '[data-testid*="nav-item" i]',
          '[data-testid*="menu-item" i]',
        ],
        LABEL_SELECTORS: [
          'a[href]',
          'button',
          'span',
          'div',
          'p',
          '[role="treeitem"]',
          '[role="menuitem"]',
          '[aria-label]',
          '[title]',
        ],
        KEEP_ITEMS: [
          'Op Team A', 'Op Team B', 'Op Team C', 'Other Support',
          'Project Manager', 'SecOp Team A', 'Technical Solutions Division',
          'RD', 'Thailand Team', 'Sales&Admin', 'Timesheets',
        ],
        TEAM_ITEMS: [
          'Op Team A', 'Op Team B', 'Op Team C', 'Other Support',
          'Project Manager', 'SecOp Team A', 'Technical Solutions Division',
          'RD', 'Thailand Team', 'Sales&Admin',
        ],
        // Timesheets 快捷入口會與目前設定的 Team 清單同步，順序也沿用清單順序。
        ICON_ITEMS_TO_HIDE: [
          'Service Desk', 'Projects', 'Calendar', 'Customers', 'Assets',
          'My Approvals', 'Knowledge Base', 'Suppliers', 'Search', 'Reporting',
          'Dashboard', 'My Config',
        ],
        MIN_SIGNATURE_MATCHES: 3,
        MAX_ROW_HEIGHT: 72,
        MAX_ROW_TEXT_LENGTH: 160,
        MAX_ROW_LOOKUP_DEPTH: 6,
        CHILD_INDENT_PX: 8,
      },

      TICKET_ACTIONS: {
        HALO_ACTION_BUTTON_SELECTOR: '.actionmenubtn',
        HALO_ACTION_BAR_SELECTOR: '.details_page_title .buttons-container:has(> .actionmenubtn)',
        HALO_ACTION_MORE_SELECTOR: ':scope > [role="listbox"]',
        HALO_ACTION_MENU_SELECTOR: ':scope > .menu',
        HALO_ACTION_MENU_ITEM_SELECTOR: ':scope > .item[role="option"]',
        // Halo can show the shortened label in the action bar and a longer label in More.
        INFOSEC_RESOLVED_LABEL: /^\[info ?sec\] ?resolved(?:$|[ .…])/,
        ROOT_SELECTORS: [
          '[data-testid="ticket-actions"]',
          '[data-testid*="ticket-action-bar" i]',
          '[aria-label="Ticket actions" i]',
          '[class*="ticket-action" i]',
          '[class*="action-bar" i]',
          '[class*="actionbar" i]',
        ],
        CONTROL_SELECTORS: [
          'button',
          'a[role="button"]',
          '[role="button"]',
          '[role="menuitem"]',
        ],
        GENERIC_CONTROL_SELECTORS: ['button', 'a', '[role="button"]', 'span', 'div'],
        KEEP_PRIMARY: [
          ...incidentActions,
          'Re-Assign',
          'Re Assign',
          'Reassign',
          'First Contact',
          'Pending',
          'In Progress',
          'P-In Progress',
          'On Hold',
          'Postponed',
          'Awaiting Customer',
          'Awaiting Customer Reply',
          'Vendor Processing',
          'Resolve Ticket',
          'Resolved Ticket',
          'More',
          'More Actions',
          'More options',
          'Back',
          'Go back',
        ],
        PRIMARY_SIGNATURE: [
          'Re-Assign',
          'Re Assign',
          'Reassign',
          'First Contact',
          'Pending',
          'In Progress',
          'P-In Progress',
          'On Hold',
          'Postponed',
          'Awaiting Customer',
          'Awaiting Customer Reply',
          'Vendor Processing',
          'Resolve Ticket',
          'Resolved Ticket',
        ],
        KEEP_MORE: [
          ...incidentActions,
          'Email User',
          'Activity Note',
          'Final Check with Customer/Sales',
        ],
        MORE_LABELS: ['More', 'More Actions', 'More options'],
        MENU_ROOT_SELECTORS: [
          '[role="menu"]',
          '[data-testid*="action-menu" i]',
          '[class*="dropdown-menu" i]',
          '[class*="menu-list" i]',
        ],
        MENU_ITEM_SELECTORS: [
          '[role="menuitem"]',
          'button',
          'a',
          'span',
          'div',
        ],
        MIN_PRIMARY_SIGNATURE_MATCHES: 2,
        MAX_CONTROL_HEIGHT: 72,
        MAX_CONTROL_TEXT_LENGTH: 100,
        MAX_CONTROL_LOOKUP_DEPTH: 5,
      },

      /** Ticket 詳情頁右上角的上一筆／開新視窗／分享／列印等工具列。 */
      TICKET_UTILITIES: {
        SECTION: 'ticket-utilities',
        ROOT_SELECTORS: [
          '.details_page_title',
          '.ticketDetailsScreen',
          '.details-container',
          '.ticket-details',
          '[data-testid*="ticket-detail" i]',
          '[data-testid*="details-page" i]',
          '[class*="ticket-detail" i]',
          '[class*="details-page" i]',
        ],
        CONTROL_SELECTORS: [
          'button',
          'a',
          '[role="button"]',
          '[aria-label]',
          '[title]',
        ],
        KEEP_LABELS: ['New Ticket'],
        MAX_TOP_PX: 140,
        RIGHT_START_RATIO: 0.78,
        MAX_CONTROL_WIDTH: 110,
        MAX_CONTROL_HEIGHT: 72,
        MIN_SIGNATURE_MATCHES: 3,
        MAX_OWNER_DEPTH: 4,
      },

      TICKET_INFO: {
        SECTION: 'ticket-info',
        HEADINGS: ['Ticket Information'],
        ROOT_SELECTORS: [
          '[data-testid="ticket-information"]',
          '[data-testid*="ticket-details" i]',
          '[aria-label="Ticket Information" i]',
          '[class*="ticket-information" i]',
          '[class*="ticket-details" i]',
        ],
        KEEP_FIELDS: [
          'Date Created',
          'Ticket Type',
          'Status',
          'Team',
          'Assigned Agent',
          'Additional Agents',
          'Time Recorded',
          'Impact',
          'Category',
        ],
      },

      USER_INFO: {
        SECTION: 'user-info',
        HEADINGS: ['End-User Details', 'End User Details'],
        ROOT_SELECTORS: [
          '[data-testid="end-user-details"]',
          '[data-testid*="user-details" i]',
          '[aria-label="End-User Details" i]',
          '[aria-label="End User Details" i]',
          '[class*="end-user" i]',
          '[class*="user-details" i]',
        ],
        KEEP_FIELDS: [
          'User',
          'Top Level',
          'Client',
          'Site',
          'Email Address',
          'Phone Number',
          'Site Phone Number',
        ],
      },

      /**
       * 簡單模式頁首右上角的 Halo 原生工具按鈕。
       * 先用 header / banner 語意縮小候選，再由 header.js 以位置與
       * 「New Ticket + 多個控制項」簽章驗證；找不到簽章時整區跳過。
       */
      HEADER: {
        ROOT_SELECTORS: [
          'header',
          '[role="banner"]',
          '[data-testid*="header" i]',
          '[data-testid*="top-bar" i]',
          '[data-test*="header" i]',
          '[class*="app-header" i]',
          '[class*="topbar" i]',
          '[class*="top-bar" i]',
        ],
        CONTROL_SELECTORS: [
          'button',
          'a',
          '[role="button"]',
          '[aria-label]',
          '[title]',
        ],
        KEEP_LABELS: [
          'New Ticket',
          'New ticket',
          'Search',
          'Search (Ctrl + Shift + F)',
        ],
        NEW_TICKET_LABELS: ['New Ticket', 'New ticket'],
        MAX_ROOT_TOP_PX: 140,
        MIN_ROOT_WIDTH_PX: 280,
        RIGHT_START_RATIO: 0.62,
        CONTROL_MAX_WIDTH_PX: 180,
        CONTROL_MAX_HEIGHT_PX: 80,
        MIN_CONTROL_SIGNATURE: 4,
        MIN_ICON_SIGNATURE: 3,
        FALLBACK_MAX_ANCESTOR_DEPTH: 5,
      },

      DETAILS: {
        HALO_HEADING_SELECTOR: '.details-group-header',
        HALO_GROUP_SELECTOR: '.details-group',
        HALO_INFO_SELECTOR: ':scope > .info.info-form',
        HALO_FIELD_ROW_SELECTOR: ':scope > .col-md-12.inline.nopad',
        HALO_FIELD_LABEL_SELECTOR: 'label',
        HEADING_SELECTORS: [
          'h1',
          'h2',
          'h3',
          'h4',
          'legend',
          '[role="heading"]',
          '[aria-label]',
        ],
        LABEL_SELECTORS: [
          'label',
          'dt',
          'th',
          '[data-field-name]',
          '[data-label]',
          '[class*="field-label" i]',
          '[class*="detail-label" i]',
          '[class*="label-container" i]',
        ],
        ROW_SELECTORS: [
          'tr',
          '[data-field-name]',
          '[data-testid*="field" i]',
          '[class~="field"]',
          '[class~="form-group"]',
          '[class*="field-row" i]',
          '[class*="detail-row" i]',
          '[class*="info-row" i]',
          '[class*="form-group" i]',
        ],
        MIN_FIELD_ROWS: 2,
        MIN_SHARED_ROW_MATCHES: 2,
        MAX_SHARED_ROW_CHILDREN: 40,
        MAX_SECTION_DEPTH: 7,
        MAX_ROW_DEPTH: 4,
      },
    },
  };
})();
