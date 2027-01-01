/* Lipishala — start-up loader (shared by every language)
 *
 * 1. Works out which languages the learner has chosen (saved under LANGS_KEY). On first launch, or
 *    when the address contains ?choose, it shows the language-selection page instead of the app.
 *    Learners who already have progress from an earlier build skip that page automatically.
 * 2. Chooses the current language: ?lang=<id> in the address, else the last one used, else the first
 *    chosen language. Opening ?lang=<id> for a language that isn't chosen yet adds it to the list.
 * 3. Sets the favicon and <link rel="manifest"> to the matching light/dark variant.
 * 4. Loads that language's stylesheets and scripts from languages/<id>/, in the listed order.
 *    Each pack file calls ScriptStudio.define('language' | 'content' | 'glyphs', { … }).
 * 5. Loads core/scribble-pad.js and core/app.js, which reads ScriptStudio.pack and builds the top-bar language menu.
 */
(function () {
  'use strict';
  const LANGS = self.SCRIPT_STUDIO_LANGUAGES || [];
  const CHOICE_KEY = 'script-studio-language'; // current language
  const LANGS_KEY = 'lipishala-languages'; // languages the learner has chosen to learn (JSON array of ids)
  const PICKER_THEME_KEY = 'lipishala-theme'; // shared light/dark theme across languages
  const ICON_THEME_KEY = 'lipishala-icon-theme'; // shared light/dark app icon override across languages
  const TRANSLIT_KEY = 'lipishala-translit-scripts'; // global array of selected transliteration pack ids
  const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>';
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

  function setIconVariant(variant) {
    const svg = document.getElementById('favicon-svg');
    const png = document.getElementById('favicon-png');
    const touch = document.getElementById('apple-touch-icon');
    const manifest = document.getElementById('app-manifest');
    const brandLogo = document.getElementById('brand-logo');
    const pickerLogo = document.getElementById('ls-logo-img');
    const pngHref = `icons/${variant}/icon-192.png`;
    if (svg) svg.setAttribute('href', `icons/${variant}/icon.svg`);
    if (png) png.setAttribute('href', pngHref);
    if (touch) touch.setAttribute('href', pngHref);
    if (brandLogo) brandLogo.setAttribute('src', pngHref);
    if (pickerLogo) pickerLogo.setAttribute('src', pngHref);
    if (manifest) manifest.setAttribute('href', `manifest-${variant}.webmanifest`);
  }

  // --- Language-selection page -------------------------------------------------------------------
  function showLanguagePage(chosen) {
    const firstVisit = !chosen;
    const selected = new Set(chosen || []);
    document.documentElement.classList.add('ls-choosing');
    // Theme: explicit picker choice, else last-used language's theme, else device preference
    const sysDark = () => !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    function initialPickerTheme() {
      const savedPicker = store.get(PICKER_THEME_KEY);
      if (savedPicker === 'light' || savedPicker === 'dark') return savedPicker;
      const lastId = store.get(CHOICE_KEY);
      if (known(lastId)) {
        try {
          const raw = JSON.parse(store.get(`script-studio:${lastId}:progress`) || 'null');
          if (raw && (raw.theme === 'light' || raw.theme === 'dark')) return raw.theme;
        } catch (_) {}
      }
      return sysDark() ? 'dark' : 'light';
    }
    function pickerIconVariant(theme) {
      const savedIcon = store.get(ICON_THEME_KEY);
      return (savedIcon === 'light' || savedIcon === 'dark') ? savedIcon : theme;
    }
    let pickerTheme = initialPickerTheme();
    const dark = pickerTheme === 'dark';
    const initialIcon = pickerIconVariant(pickerTheme);
    document.documentElement.setAttribute('data-theme', pickerTheme);
    setIconVariant(initialIcon);
    const metaTheme = document.getElementById('meta-theme');
    if (metaTheme) metaTheme.setAttribute('content', dark ? '#0d1114' : '#0e6f64');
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
          <span class="brand-mark ls-logo" aria-hidden="true"><img src="icons/${initialIcon}/icon-192.png" alt="" width="48" height="48" id="ls-logo-img"></span>
          <span><span class="ls-title">Lipishala</span><span class="ls-tagline">The School of Scripts</span></span>
          <button type="button" class="icon-btn ls-theme-btn" id="ls-theme-btn" aria-label="${dark ? 'Switch to light theme' : 'Switch to dark theme'}" title="${dark ? 'Switch to light theme' : 'Switch to dark theme'}">${dark ? SUN_SVG : MOON_SVG}</button>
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

    const themeBtn = page.querySelector('#ls-theme-btn');
    function applyPickerTheme(next) {
      pickerTheme = next;
      const isDark = next === 'dark';
      document.documentElement.setAttribute('data-theme', next);
      setIconVariant(pickerIconVariant(next));
      if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0d1114' : '#0e6f64');
      if (themeBtn) {
        const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
        themeBtn.innerHTML = isDark ? SUN_SVG : MOON_SVG;
        themeBtn.setAttribute('aria-label', label);
        themeBtn.setAttribute('title', label);
      }
    }
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = pickerTheme === 'dark' ? 'light' : 'dark';
        store.set(PICKER_THEME_KEY, next);
        applyPickerTheme(next);
      });
    }
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (!store.get(PICKER_THEME_KEY)) applyPickerTheme(e.matches ? 'dark' : 'light');
      });
    }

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
  const _scriptPromises = new Map();
  const _compiledScripts = Object.create(null);

  function loadTranslitOne(id) {
    if (_compiledScripts[id]) return Promise.resolve(_compiledScripts[id]);
    if (_scriptPromises.has(id)) return _scriptPromises.get(id);
    const l = known(id);
    if (!l || !l.translit) return Promise.resolve(null);
    const p = loadScript(`languages/${l.id}/${l.translit}`)
      .then(() => _compiledScripts[id] || null)
      .catch((err) => { console.warn(`Could not load translit script for "${id}":`, err); return null; });
    _scriptPromises.set(id, p);
    return p;
  }

  function cacheTranslitOffline(ids, includeFonts) {
    if (!ids.length || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready
      .then((reg) => { if (reg.active) reg.active.postMessage({ type: 'cache-translit', ids, includeFonts: includeFonts !== false }); })
      .catch(() => {});
  }

  function loadTranslit(ids, opts) {
    const valid = [...new Set((ids || []).filter((id) => { const l = known(id); return l && l.translit; }))];
    if (!valid.length) return Promise.resolve([]);
    cacheTranslitOffline(valid, !(opts && opts.cacheFonts === false));
    return Promise.all(valid.map(loadTranslitOne));
  }

  function readSavedTranslitIds() {
    try {
      const raw = JSON.parse(store.get(TRANSLIT_KEY) || 'null');
      if (Array.isArray(raw)) return raw.filter((id) => known(id));
    } catch (_) {}
    return null; // null = not customised yet; app uses pack.language.defaultTranslit
  }

  window.ScriptStudio = {
    languages: LANGS,
    chosen: chosen.map(known),
    choiceKey: CHOICE_KEY,
    translitKey: TRANSLIT_KEY,
    scripts: _compiledScripts,
    readSavedTranslitIds,
    loadTranslit,
    lettersLearned,
    pack: { id: entry.id, entry },
    define(part, data) { this.pack[part] = data; },
    defineScript(raw) {
      if (!raw || !raw.id) return;
      if (window.LIPISHALA_TRANSLIT && window.LIPISHALA_PHONEMES) {
        _compiledScripts[raw.id] = window.LIPISHALA_TRANSLIT.compileScript(raw, window.LIPISHALA_PHONEMES);
      }
    },
  };

  // Apply the saved icon & manifest right away so the tab icon doesn't flash before core/app.js loads
  const savedIconVariant = (() => {
    const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const savedIcon = store.get(ICON_THEME_KEY);
    if (savedIcon === 'light' || savedIcon === 'dark') return savedIcon;
    const picker = store.get(PICKER_THEME_KEY);
    try {
      const raw = JSON.parse(store.get(`script-studio:${entry.id}:progress`) || 'null');
      if (raw && typeof raw === 'object') {
        if (raw.iconTheme === 'light' || raw.iconTheme === 'dark') return raw.iconTheme;
        if (picker === 'light' || picker === 'dark') return picker;
        if (raw.theme === 'light' || raw.theme === 'dark') return raw.theme;
      }
    } catch (_) {}
    if (picker === 'light' || picker === 'dark') return picker;
    return sysDark ? 'dark' : 'light';
  })();
  setIconVariant(savedIconVariant);

  // Stylesheets first (they declare the language font, which the tracing guide measures)
  // Also pre-load any saved transliteration scripts (tiny script.js files only — never content.js/glyphs.js)
  const preloadTranslitIds = [...new Set([entry.id, ...(readSavedTranslitIds() || [])])];
  Promise.all((entry.styles || []).map((css) => loadStyle(dir + css)))
    .then(() => Promise.all([
      (entry.scripts || []).reduce((p, file) => p.then(() => loadScript(dir + file)), Promise.resolve()),
      loadTranslit(preloadTranslitIds),
    ]))
    .then(() => {
      const pack = window.ScriptStudio.pack;
      if (!pack.language || !pack.content) throw new Error(`${dir} must define both 'language' and 'content'.`);
      const defaults = (pack.language.defaultTranslit || []).filter((id) => id !== entry.id);
      const savedIds = readSavedTranslitIds();
      const tasks = [];
      // If user hasn't customised transliteration scripts yet, load the pack's defaults before starting app.js
      if (savedIds === null && defaults.length) tasks.push(loadTranslit(defaults));
      // Pre-load English script.js (without forcing font caching) when the pack has any voiced `pv` entry
      // so Roman voiced display works even when English isn't selected as a bridge script.
      const hasPv = (pack.content.letters || []).some((l) => l && l.pv)
        || (pack.content.words || []).some((w) => w && w.pv);
      const enAlreadyPlanned = (savedIds || defaults).includes('english');
      if (hasPv && !enAlreadyPlanned && known('english') && known('english').translit && entry.id !== 'english') {
        tasks.push(loadTranslit(['english'], { cacheFonts: false }));
      }
      return tasks.length ? Promise.all(tasks) : null;
    })
    .then(() => loadScript('core/scribble-pad.js'))
    .then(() => loadScript('core/app.js'))
    .catch((err) => fail(`Language pack "${entry.id}" could not be loaded: ${err.message}`));
})();
