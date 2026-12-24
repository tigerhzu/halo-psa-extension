/** Allow-list cleaner for ticket and email HTML before it is shown in the reader window. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const words = text => new Set(text.trim().split(/\s+/));

  const ALLOWED = words(`p div span br hr b strong i em u s strike del ins mark sub sup small big font a img
    ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col h1 h2 h3 h4 h5 h6
    blockquote pre code kbd samp var abbr cite q time address figure figcaption`);
  /** Removed together with their content; any other unknown tag only loses its wrapper. */
  const DROPPED = words(`script style iframe object embed applet noscript template form input textarea select option button
    label fieldset link meta base title head svg math canvas audio video source track frame frameset marquee dialog slot portal`);
  const COMMON = 'title dir lang align style class ';
  const CELL = 'colspan rowspan width height valign bgcolor scope headers nowrap';
  const ATTRIBUTES = {
    a: 'href target rel name', img: 'src alt width height', table: 'border cellpadding cellspacing width summary bgcolor',
    td: CELL, th: CELL, col: 'span width', colgroup: 'span width', ol: 'start type reversed', ul: 'type', li: 'type value',
    font: 'color face size', blockquote: 'cite', q: 'cite', time: 'datetime',
  };
  const URL_ATTRIBUTES = words('href src cite');
  const STYLES = words(`color background-color font-family font-size font-weight font-style font-variant text-align text-decoration
    text-decoration-line text-indent text-transform vertical-align line-height letter-spacing word-spacing white-space
    margin margin-top margin-right margin-bottom margin-left padding padding-top padding-right padding-bottom padding-left
    border border-top border-right border-bottom border-left border-color border-style border-width border-collapse border-spacing
    width height min-width max-width min-height max-height list-style list-style-type list-style-position
    direction display float clear caption-side`);
  const BLOCKED_CSS = /url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|-moz-binding|behavior\s*:|@import/i;
  const DATA_IMAGE = /^data:image\/(png|gif|jpeg|jpg|webp|bmp)\s*;/i; // never svg+xml: it can carry scripts

  function isSafeUrl(value, allowDataImage) {
    // Control characters are ignored by browsers, so "java\nscript:" must not slip through.
    const cleaned = String(value == null ? '' : value).replace(/[\u0000-\u0020\u007f-\u009f]/g, '').toLowerCase();
    if (!cleaned) return false;
    if (allowDataImage && DATA_IMAGE.test(cleaned)) return true;
    const scheme = /^([a-z][a-z0-9+.-]*):/.exec(cleaned);
    return !scheme || ['http', 'https', 'mailto', 'tel', 'cid'].includes(scheme[1]);
  }

  function safeStyle(node) {
    return Array.from(node.style || []).filter(name => STYLES.has(name)).map(name => [name, node.style.getPropertyValue(name)])
      .filter(([, value]) => value.trim() && !BLOCKED_CSS.test(value)).map(pair => pair.join(': ')).join('; ');
  }

  function cleanAttributes(node, tag) {
    const allowed = words(COMMON + (ATTRIBUTES[tag] || ''));
    const style = safeStyle(node);
    Array.from(node.attributes).forEach(({ name, value }) => {
      const key = name.toLowerCase();
      if (!allowed.has(key) || (URL_ATTRIBUTES.has(key) && !isSafeUrl(value, tag === 'img' && key === 'src'))) node.removeAttribute(name);
    });
    if (style) node.setAttribute('style', style);
    else node.removeAttribute('style');
    if (tag === 'a' && node.hasAttribute('target')) node.setAttribute('rel', 'noopener noreferrer');
  }

  /** Resolves relative links against baseUrl, then keeps only allow-listed markup. */
  function sanitize(html, baseUrl) {
    if (!html) return '';
    const { body } = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    if (baseUrl) {
      body.querySelectorAll('[src], [href]').forEach(node => ['src', 'href'].forEach(name => {
        const value = node.getAttribute(name);
        if (!value || value.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(value)) return;
        try { node.setAttribute(name, new URL(value, baseUrl).href); } catch (error) { /* cleaned below */ }
      }));
    }
    // Deepest first, so unwrapping a parent never skips its children.
    Array.from(body.querySelectorAll('*')).reverse().forEach(node => {
      const tag = node.tagName.toLowerCase();
      if (DROPPED.has(tag)) node.remove();
      else if (!ALLOWED.has(tag)) node.replaceWith(...node.childNodes);
      else cleanAttributes(node, tag);
    });
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
    const comments = [];
    while (walker.nextNode()) comments.push(walker.currentNode);
    comments.forEach(node => node.remove());
    return body.innerHTML;
  }

  NS.core.sanitizer = { sanitize, isSafeUrl };
})();
