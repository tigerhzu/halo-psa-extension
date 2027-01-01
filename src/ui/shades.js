/** Halo's dark theme is built from flat neutral greys. Its own rules are read once and given deeper, cooler shades. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { DARK } = NS.config.selectors.THEME;
  // [Halo's grey, the shade that replaces it]; greys in between are interpolated, greys outside a list stay.
  const SURFACE = [[20, 10, 13, 18], [40, 13, 17, 23], [56, 18, 22, 30], [64, 24, 29, 39], [72, 28, 34, 45], [80, 38, 45, 58], [88, 47, 56, 72], [119, 75, 86, 106], [136, 90, 102, 122]];
  const LINE = [[20, 38, 45, 57], [73, 42, 49, 62], [85, 54, 63, 79], [136, 94, 106, 127]];
  const TEXT = [[102, 139, 150, 169], [153, 148, 159, 177], [170, 163, 173, 189], [221, 219, 224, 234], [236, 234, 237, 243]];
  const SIDES = ['top', 'right', 'bottom', 'left'].map(side => 'border-' + side + '-color');
  const PROPS = [['background-color', SURFACE], ...SIDES.map(name => [name, LINE]), ['outline-color', LINE], ['color', TEXT], ['fill', TEXT]];
  const COLOUR = /#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])|rgb\(\d+, \d+, \d+\)/gi;
  const seen = new WeakSet();
  const changes = [];
  let enabled = false;

  function shade(colour, scale) {
    const hex = colour.length === 4 ? colour.replace(/[0-9a-f]/gi, '$&$&') : colour;
    const [r, g, b] = hex[0] === '#' ? [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)) : hex.match(/\d+/g).map(Number);
    if (Math.max(r, g, b) - Math.min(r, g, b) > 4 || g < scale[0][0] || g > scale[scale.length - 1][0]) return colour;
    const at = Math.max(1, scale.findIndex(stop => stop[0] >= g));
    const [low, high] = [scale[at - 1], scale[at]];
    const part = (g - low[0]) / (high[0] - low[0]);
    return 'rgb(' + [1, 2, 3].map(channel => Math.round(low[channel] + (high[channel] - low[channel]) * part)).join(', ') + ')';
  }

  function read(rules) {
    for (const rule of rules) {
      if (rule.selectorText && rule.selectorText.includes(DARK)) {
        for (const [name, scale] of PROPS) {
          const from = rule.style.getPropertyValue(name);
          const to = from && from.replace(COLOUR, colour => shade(colour, scale));
          if (to !== from) changes.push({ style: rule.style, name, from, to, priority: rule.style.getPropertyPriority(name) });
        }
      }
      if (rule.cssRules && rule.cssRules.length) read(rule.cssRules);
    }
  }

  const write = (list, key) => list.forEach(change => change.style.setProperty(change.name, change[key], change.priority));

  /** Halo loads some stylesheets later; each one is read a single time. */
  function update() {
    const known = changes.length;
    for (const sheet of document.styleSheets) {
      if (seen.has(sheet)) continue;
      seen.add(sheet);
      try { read(sheet.cssRules); } catch (error) { /* another origin: keeps Halo's greys */ }
    }
    write(changes.slice(known), 'to');
  }

  function toggle(on) {
    if (on !== enabled) write(changes, on ? 'to' : 'from');
    enabled = on;
    if (on) update();
  }

  // A stylesheet reports its load before the page is painted with it.
  document.addEventListener('load', event => { if (enabled && event.target.sheet) update(); }, true);
  NS.ui.shades = { toggle };
})();
