/** Options page. Every change is saved on its own field; there is no save button. */
(function () {
  'use strict';
  const NS = window.__HPX;
  const { el, settings } = NS;
  const schema = window.HPX_SETTINGS;
  const notes = window.HPX_STATUS_NOTES;
  const $ = id => document.getElementById(id);
  const COLORS = { 藍: '#15487e', 紫: '#5856d6', 玫瑰: '#ff2d55', 橙: '#ff9500', 綠: '#34c759', 石墨: '#64748b' };
  const RELEASES = 'tigerhzu/halo-psa-extension/releases/latest';
  const timers = {};
  const list = field => (Array.isArray(settings.get()[field]) ? settings.get()[field] : []);

  function status(text, failed) {
    $('status').textContent = text;
    $('status').classList.toggle('is-error', !!failed);
  }

  function save(patch) {
    status('儲存中…');
    return settings.merge(patch).then(() => status('已儲存'), error => status('儲存失敗：' + error.message, true));
  }

  /** Typing: wait for a short pause. `flush` runs whatever is still waiting when the page is left. */
  function saveSoon(field, read) {
    clearTimeout((timers[field] || {}).id);
    const run = () => { delete timers[field]; save({ [field]: read() }); };
    status('儲存中…');
    timers[field] = { run, id: setTimeout(run, 300) };
  }
  const flush = () => Object.values(timers).forEach(timer => { clearTimeout(timer.id); timer.run(); });

  // ── Colour and simple mode ──
  function renderSwitches(value) {
    const { accent } = NS.ui.accent.palette(value.accent);
    NS.ui.accent.apply(document.documentElement, value);
    $('accent').value = accent;
    $('nativeAccent').checked = value.nativeAccent !== false;
    $('ultimateMode').checked = value.ultimateMode === true;
    document.querySelectorAll('.swatch').forEach(node => node.setAttribute('aria-pressed', String(node.dataset.color === accent)));
  }

  function renderTeams() {
    const teams = schema.cleanTeams(settings.get().ultimateTeams);
    const store = next => save({ ultimateTeams: next }).then(renderTeams);
    const swap = (from, to) => { const next = teams.slice(); [next[from], next[to]] = [next[to], next[from]]; store(next); };
    $('teams').replaceChildren(...teams.map((team, index) => el('li', {}, el('span', { text: team }),
      el('button', { type: 'button', text: '↑', 'aria-label': team + ' 上移', disabled: index === 0, onclick: () => swap(index, index - 1) }),
      el('button', { type: 'button', text: '↓', 'aria-label': team + ' 下移', disabled: index === teams.length - 1, onclick: () => swap(index, index + 1) }),
      el('button', { type: 'button', text: '移除', 'aria-label': '移除 ' + team, onclick: () => store(teams.filter(item => item !== team)) }))));
    $('teamPresets').replaceChildren(...schema.DEFAULT_TEAMS.filter(team => !teams.includes(team)).map(value => el('option', { value })));
  }

  // ── Recipients ──
  function people(members, changed) {
    const rows = el('div');
    const add = member => {
      const row = el('div', { class: 'row' },
        el('input', { value: member.name, placeholder: '姓名', 'aria-label': '姓名', maxlength: 120 }),
        el('input', { type: 'email', value: member.email, placeholder: 'name@example.com', 'aria-label': 'Email', maxlength: 254 }),
        el('button', { type: 'button', text: '移除', onclick: () => { row.remove(); changed(); } }));
      rows.append(row);
      return row;
    };
    members.forEach(member => add({ name: (member && member.name) || '', email: (member && member.email) || '' }));
    const root = el('div', { oninput: changed }, rows,
      el('button', { type: 'button', text: '新增收件人', onclick: () => add({ name: '', email: '' }).querySelector('input').focus() }));
    root.read = () => Array.from(rows.children, row => Array.from(row.querySelectorAll('input'), input => input.value.trim()))
      .map(([name, email]) => ({ name, email })).filter(member => member.name || member.email);
    return root;
  }

  function renderRecipients() {
    const editor = people(list('defaultCcRecipients'), () => saveSoon('defaultCcRecipients', editor.read));
    $('defaultCc').replaceChildren(editor);
    $('groups').replaceChildren(...list('contactGroups').map(groupCard));
  }

  const readGroups = () => Array.from($('groups').children, card => card.read());
  const groupsChanged = () => saveSoon('contactGroups', readGroups);

  function groupCard(group) {
    const source = group || {};
    const name = el('input', { value: source.name || '', placeholder: '群組名稱', 'aria-label': '群組名稱', maxlength: 80, oninput: groupsChanged });
    const members = people(Array.isArray(source.members) ? source.members : [], groupsChanged);
    const card = el('fieldset', {}, el('div', { class: 'row' }, name, el('button', {
      type: 'button', text: '刪除群組',
      onclick: () => { if (!members.read().length || confirm('刪除群組「' + name.value + '」？')) { card.remove(); groupsChanged(); } },
    })), members);
    card.read = () => ({ ...source, name: name.value.trim(), members: members.read() });
    return card;
  }

  // ── Status notes ──
  function renderNotes() {
    const { enabled, texts } = notes.normalize(settings.get()[notes.field]);
    $('notesEnabled').checked = enabled;
    $('noteTexts').replaceChildren(...notes.catalog.map(({ key, label }) => {
      const input = el('textarea', { maxlength: 4000, 'data-key': key, oninput: () => saveSoon(notes.field, readNotes) });
      input.value = texts[key];
      return el('label', {}, label, input);
    }));
  }
  const readNotes = () => ({
    enabled: $('notesEnabled').checked, texts: Object.fromEntries(Array.from($('noteTexts').querySelectorAll('textarea'), node => [node.dataset.key, node.value])),
  });

  // ── Backup and version ──
  function download(name, data) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    el('a', { href: url, download: name + '-' + new Date().toISOString().slice(0, 10) + '.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importFile(file) {
    if (file.size > 10 * 1024 * 1024) throw new Error('檔案超過 10 MB');
    const data = JSON.parse(await file.text());
    const next = schema.pick((data && data.settings) || data); // 1.x files are the bare settings object
    const count = Object.keys(next).length;
    if (!count) throw new Error('檔案裡沒有可用的設定');
    flush();
    if (!confirm('匯入會取代目前的 ' + count + ' 項設定，是否繼續？')) return;
    await save(next);
    renderLists();
  }

  async function checkVersion() {
    const current = chrome.runtime.getManifest().version;
    $('latest').textContent = '檢查中…';
    try {
      const response = await fetch('https://api.github.com/repos/' + RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
      if (!response.ok) throw new Error('GitHub 回應 ' + response.status);
      const latest = String((await response.json()).tag_name || '').replace(/^v/, '');
      const newer = latest.localeCompare(current, undefined, { numeric: true }) > 0;
      $('latest').replaceChildren(newer ? el('a', { href: 'https://github.com/' + RELEASES, target: '_blank', rel: 'noopener', text: '下載 ' + latest }) : '已是最新版本');
    } catch (error) { $('latest').textContent = '無法檢查：' + error.message; }
  }

  // ── Wiring ──
  function renderLists() { renderTeams(); renderRecipients(); renderNotes(); }

  $('swatches').prepend(...Object.entries(COLORS).map(([name, color]) => el('button', {
    type: 'button', class: 'swatch', text: name, 'data-color': color, style: '--color:' + color, onclick: () => save({ accent: color }),
  })));
  $('accent').onchange = event => save({ accent: event.target.value });
  ['nativeAccent', 'ultimateMode'].forEach(id => { $(id).onchange = event => save({ [id]: event.target.checked }); });
  $('teamForm').onsubmit = event => {
    event.preventDefault();
    const before = schema.cleanTeams(settings.get().ultimateTeams);
    const next = schema.cleanTeams([...before, $('teamName').value]);
    if (next.length === before.length) { status(before.length >= 20 ? '最多 20 個 Team' : '這個 Team 已在清單中', true); return; }
    $('teamName').value = '';
    save({ ultimateTeams: next }).then(renderTeams);
  };
  $('teamReset').onclick = () => { if (confirm('以預設清單取代目前的 Team？')) save({ ultimateTeams: schema.DEFAULT_TEAMS }).then(renderTeams); };
  $('groupAdd').onclick = () => { const card = groupCard(); $('groups').append(card); card.querySelector('input').focus(); };
  $('notesEnabled').onchange = () => saveSoon(notes.field, readNotes);
  $('notesReset').onclick = () => {
    if (confirm('把所有狀態備註恢復成預設文字？')) save({ [notes.field]: notes.normalize({ enabled: $('notesEnabled').checked }) }).then(renderNotes);
  };
  $('export').onclick = () => download('halopsa-settings', {
    format: 'halo-psa-extension-settings', version: 3, exportedAt: new Date().toISOString(), settings: schema.pick(settings.get()),
  });
  $('import').onchange = event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) importFile(file).catch(error => status('匯入失敗：' + error.message, true));
  };
  $('check').onclick = checkVersion;
  $('current').textContent = '目前版本 ' + chrome.runtime.getManifest().version;
  chrome.storage.local.get(schema.ARCHIVE_KEY, data => {
    if (!data[schema.ARCHIVE_KEY]) return;
    $('archive').hidden = false;
    $('archive').onclick = () => download('halopsa-2x-archive', data[schema.ARCHIVE_KEY]);
  });
  window.addEventListener('pagehide', flush);

  let first = true;
  settings.subscribe(value => {
    renderSwitches(value);
    if (!first) return; // lists are only redrawn by their own actions, never while typing
    first = false;
    renderLists();
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  });
  NS.loadSettings();
})();
