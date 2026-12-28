/* Lipishala — start-up loader (shared by every language)
 *
 * 1. Works out which languages the learner has chosen (saved under LANGS_KEY). On first launch, or
 *    when the address contains ?choose, it shows the language-selection page instead of the app.
 *    Learners who already have progress from an earlier build skip that page automatically.
 * 2. Chooses the current language: ?lang=<id> in the address, else the last one used, else the first
 *    chosen language. Opening ?lang=<id> for a language that isn't chosen yet adds it to the list.
 * 3. Points <link rel="manifest"> at the pack's own manifest (if it has one), so an installed app
 *    carries that language's name and opens in that language.
 * 4. Loads that language's stylesheets and scripts from languages/<id>/, in the listed order.
 *    Each pack file calls ScriptStudio.define('language' | 'content' | 'glyphs', { … }).
 * 5. Loads core/app.js, which reads ScriptStudio.pack and builds the top-bar language menu.
 */
(function () {
  'use strict';
  const LANGS = self.SCRIPT_STUDIO_LANGUAGES || [];
  const CHOICE_KEY = 'script-studio-language'; // current language
  const LANGS_KEY = 'lipishala-languages'; // languages the learner has chosen to learn (JSON array of ids)
  const params = new URLSearchParams(location.search);
  const known = (id) => LANGS.find((l) => l.id === id);

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (_) {} },
  };

  // Ids of every language with saved progress (including the earlier Malayalam-only build)
  function languagesWithProgress() {
    return LANGS.filter((l) => store.get(`script-studio:${l.id}:progress`) !== null
      || (l.id === 'malayalam' && store.get('malayalam-studio-progress') !== null)).map((l) => l.id);
  }

  // How many letters the learner has reviewed in a language (0 if none), for cards and the menu
  function lettersLearned(id) {
    try {
      let raw = store.get(`script-studio:${id}:progress`);
      if (raw === null && id === 'malayalam') raw = store.get('malayalam-studio-progress');
      const saved = JSON.parse(raw || 'null');
      return saved && saved.cards ? Object.values(saved.cards).filter((c) => c && c.reviews > 0).length : 0;
    } catch (_) { return 0; }
  }

  function readChosen() {
    try {
      const list = JSON.parse(store.get(LANGS_KEY) || 'null');
      if (Array.isArray(list)) {
        const valid = list.filter(known);
        if (valid.length) return valid;
      }
    } catch (_) {}
    // No saved choice: learners with earlier progress keep the languages they already use
    const used = languagesWithProgress();
    const last = store.get(CHOICE_KEY);
    if (known(last) && !used.includes(last)) used.unshift(last);
    return used.length ? used : null;
  }

  function saveChosen(list) { store.set(LANGS_KEY, JSON.stringify(list)); }

  function fail(message) {
    const p = document.createElement('p');
    p.style.cssText = 'margin:16px;padding:12px;border:1px solid #dc2626;border-radius:10px';
    p.textContent = message;
    document.body.prepend(p);
    console.error(message);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Could not load ${src}`));
      document.body.appendChild(s);
    });
  }

  function loadStyle(href) {
    return new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = resolve;
      link.onerror = () => { console.warn(`Could not load ${href}`); resolve(); };
      document.head.appendChild(link);
    });
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // --- Language-selection page -------------------------------------------------------------------
  function showLanguagePage(chosen) {
    const firstVisit = !chosen;
    const selected = new Set(chosen || []);
    document.documentElement.classList.add('ls-choosing');
    // Theme: the app's own setting is stored per language, so follow the device here
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.title = 'Choose your languages · Lipishala — The School of Scripts';
    loadStyle('fonts/fonts.css');

    const cards = LANGS.map((l) => {
      const learned = lettersLearned(l.id);
      const glyphs = (l.sample || l.nativeName || l.name).split(/\s+/).map((g) => `<span>${esc(g)}</span>`).join('');
      return `
      <label class="ls-card" style="--lang-accent:${esc(l.accent || '#0e7c6b')}">
        <input type="checkbox" value="${esc(l.id)}"${selected.has(l.id) ? ' checked' : ''}>
        <span class="ls-art" aria-hidden="true"><span class="ls-glyphs">${glyphs}</span></span>
        <span class="ls-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
        <span class="ls-body">
          <span class="ls-name">${esc(l.name)}<span class="ls-native">${esc(l.nativeName && l.nativeName !== l.name ? l.nativeName : '')}</span></span>
          ${l.appName ? `<span class="ls-app">${esc(l.appName)}</span>` : ''}
          ${l.shownWith ? `<span class="ls-meta"><b>Also shown in</b> ${esc(l.shownWith)}</span>` : ''}
          ${l.summary ? `<span class="ls-meta">${esc(l.summary)}</span>` : ''}
          ${learned ? `<span class="ls-progress">✓ ${learned} letter${learned === 1 ? '' : 's'} learned — progress kept</span>` : ''}
        </span>
      </label>`;
    }).join('');

    const page = document.createElement('main');
    page.id = 'lang-picker';
    page.className = 'ls-page';
    page.innerHTML = `
      <div class="ls-hero">
        <div class="ls-brand">
          <span class="brand-mark ls-logo" aria-hidden="true">${LOGO_SVG}</span>
          <span><span class="ls-title">Lipishala</span><span class="ls-tagline">The School of Scripts</span></span>
        </div>
        <h1 id="ls-heading">${firstVisit ? 'Which scripts would you like to learn?' : 'Your languages'}</h1>
        <p class="ls-lead">${firstVisit
          ? 'Pick one or more. Each one gets its own lessons, reviews and progress, and you can switch between them from the top bar at any time.'
          : 'Tick the languages you want in the top-bar menu. Removing one only hides it — its progress is kept for when you come back.'}</p>
      </div>
      <form class="ls-form" aria-labelledby="ls-heading">
        <fieldset class="ls-grid"><legend class="sr-only">Languages</legend>${cards}</fieldset>
        <p class="ls-more">More languages are on the way. Lipishala is open source — anyone can add a language with <code>languages/_template</code>.</p>
        <div class="ls-bar">
          <span class="ls-count" aria-live="polite"></span>
          <span class="ls-actions">
            ${firstVisit ? '' : '<button type="button" class="btn ls-cancel">Cancel</button>'}
            <button type="submit" class="btn btn-primary ls-start">Start learning <span aria-hidden="true">→</span></button>
          </span>
        </div>
      </form>`;
    document.body.appendChild(page);

    const form = page.querySelector('form');
    const boxes = [...form.querySelectorAll('input[type=checkbox]')];
    const count = page.querySelector('.ls-count');
    const start = page.querySelector('.ls-start');
    function update() {
      const ids = boxes.filter((b) => b.checked).map((b) => b.value);
      start.disabled = !ids.length;
      const names = ids.map((id) => known(id).name);
      count.textContent = !ids.length ? 'Choose at least one language'
        : `${ids.length} chosen: ${names.join(', ')}`;
    }
    boxes.forEach((b) => b.addEventListener('change', update));
    update();
    const cancel = page.querySelector('.ls-cancel');
    if (cancel) cancel.addEventListener('click', () => { location.href = location.pathname; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const ids = boxes.filter((b) => b.checked).map((b) => b.value);
      if (!ids.length) return;
      saveChosen(ids);
      const current = store.get(CHOICE_KEY);
      const open = ids.includes(current) ? current : ids[0];
      store.set(CHOICE_KEY, open);
      location.href = `${location.pathname}?lang=${encodeURIComponent(open)}`;
    });
  }

  // Lipishala logo: an open book with a pen nib (also used in index.html)
  const LOGO_SVG = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
    + '<path d="M4 8.5c3.6-1.6 7.6-1.4 12 1v15c-4.4-2.4-8.4-2.6-12-1z"/><path d="M28 8.5c-3.6-1.6-7.6-1.4-12 1v15c4.4-2.4 8.4-2.6 12-1z"/>'
    + '<path d="M21.5 4.5l3 3-4.2 4.2-2.4.6.6-2.4z" fill="currentColor" stroke-width="1.2"/></svg>';

  // --- Start-up -------------------------------------------------------------------------------------
  if (!LANGS.length) { fail('No language packs are listed in languages/index.js.'); return; }
  let chosen = readChosen();
  if (params.has('choose') || !chosen) { showLanguagePage(chosen); return; }

  const fromUrl = known(params.get('lang'));
  const last = known(store.get(CHOICE_KEY));
  const entry = fromUrl || (last && chosen.includes(last.id) ? last : known(chosen[0]));
  if (!chosen.includes(entry.id)) chosen = [...chosen, entry.id]; // a shared ?lang= link adds the language
  saveChosen(chosen);
  store.set(CHOICE_KEY, entry.id);
  const dir = `languages/${entry.id}/`;

  // Pack files register their parts here; core/app.js reads ScriptStudio.pack
  window.ScriptStudio = {
    languages: LANGS,
    chosen: chosen.map(known),
    choiceKey: CHOICE_KEY,
    lettersLearned,
    pack: { id: entry.id, entry },
    define(part, data) { this.pack[part] = data; },
  };

  if (entry.manifest) {
    const link = document.getElementById('app-manifest');
    if (link) link.href = dir + entry.manifest;
  }

  // Stylesheets first (they declare the language font, which the tracing guide measures)
  Promise.all((entry.styles || []).map((css) => loadStyle(dir + css)))
    .then(() => (entry.scripts || []).reduce((p, file) => p.then(() => loadScript(dir + file)), Promise.resolve()))
    .then(() => {
      const pack = window.ScriptStudio.pack;
      if (!pack.language || !pack.content) throw new Error(`${dir} must define both 'language' and 'content'.`);
      return loadScript('core/app.js');
    })
    .catch((err) => fail(`Language pack "${entry.id}" could not be loaded: ${err.message}`));
})();
