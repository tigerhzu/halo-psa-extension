/** Turns the chosen colour into CSS variables; all colouring is static CSS. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const DEFAULT = '#ff7a1a';

  function luminance(rgb) {
    const [r, g, b] = rgb.map(value => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  }

  /** ink: text on the accent. text: the accent darkened (dark mode: lightened) until it is readable on the page. */
  function palette(value, dark) {
    const accent = /^#[0-9a-f]{6}$/i.test(value || '') ? value.toLowerCase() : DEFAULT;
    const rgb = [1, 3, 5].map(at => parseInt(accent.slice(at, at + 2), 16));
    let text = rgb;
    if (dark) while (luminance(text) < 0.5) text = text.map(channel => Math.ceil(channel + (255 - channel) * 0.06));
    else while (luminance(text) > 0.175) text = text.map(channel => Math.floor(channel * 0.94));
    return { accent, ink: luminance(rgb) > 0.179 ? '#000000' : '#ffffff', text: 'rgb(' + text.join(',') + ')' };
  }

  function apply(root, settings) {
    const dark = settings.darkMode === true;
    const colors = palette(settings.accent, dark);
    root.toggleAttribute('data-hpx-dark', dark);
    root.style.setProperty('--hpx-accent', colors.accent);
    root.style.setProperty('--hpx-accent-ink', colors.ink);
    root.style.setProperty('--hpx-accent-text', colors.text);
    root.style.setProperty('--hpx-accent-icon', colors.ink === '#000000' ? 'brightness(0)' : 'none');
    root.setAttribute('data-hpx-native-accent', ''); // Halo is recoloured only once the variables above exist
  }

  NS.ui.accent = { DEFAULT, palette, apply, start: () => NS.settings.subscribe(value => apply(document.documentElement, value)) };
})();
