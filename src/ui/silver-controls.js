// Shared by the Halo popover and the extension options page.
(function () {
  'use strict';

  const groups = [
    ['silverPalette', '配色', [['titanium', '黑鈦'], ['pearl', '霧銀'], ['midnight', '夜藍']]],
    ['silverLightning', '閃電', [[0, '關閉'], [1, '微光'], [2, '標準'], [3, '強烈']]],
    ['silverMotion', '動效', [[true, '互動'], [false, '靜態']]],
  ];

  function normalize(s) {
    return {
      silverPalette: ['pearl', 'midnight'].includes(s.silverPalette) ? s.silverPalette : 'titanium',
      silverLightning: [0, 1, 2, 3].includes(s.silverLightning) ? s.silverLightning : 2,
      silverMotion: s.silverMotion !== false,
    };
  }

  function sync(root, settings) {
    const values = normalize(settings);
    root.querySelectorAll('[data-silver-field]').forEach(button => {
      button.setAttribute('aria-pressed', String(values[button.dataset.silverField]) === button.value);
    });
  }

  function build(settings, onChange) {
    const root = document.createElement('div');
    root.className = 'hpx-silver-controls';
    for (const [key, label, options] of groups) {
      const group = document.createElement('div');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', label);
      const name = document.createElement('span');
      name.textContent = label;
      group.append(name);
      for (const [value, text] of options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.silverField = key;
        button.value = String(value);
        button.textContent = text;
        button.addEventListener('click', () => {
          if (button.getAttribute('aria-pressed') === 'true') return;
          group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === button));
          onChange({ [key]: value });
        });
        group.append(button);
      }
      root.append(group);
    }
    sync(root, settings);
    return root;
  }

  window.__HPX.ui.silverControls = { build, sync, normalize };
})();
