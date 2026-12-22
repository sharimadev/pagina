const state = { items: [], q: '', category: '', subcategory: '' };

const el = {
  q: document.getElementById('q'),
  qMobile: document.getElementById('qMobile'),
  mobileSearchBtn: document.getElementById('mobileSearchBtn'),
  mobileSearchPanel: document.getElementById('mobileSearchPanel'),
  mobileSearch: document.getElementById('mobileSearch'),
  clearBtns: Array.from(document.querySelectorAll('[data-clear-search]')),
  categoryList: document.getElementById('categoryList'),
  subWrap: document.getElementById('subWrap'),
  subList: document.getElementById('subList'),
  grid: document.getElementById('grid'),
  empty: document.getElementById('empty'),
  resultTitle: document.getElementById('resultTitle'),
  resultCount: document.getElementById('resultCount'),
  allCatsBtn: document.getElementById('allCatsBtn'),
  allCount: document.getElementById('allCount'),
  themeBtn: document.getElementById('themeBtn'),
  splash: document.getElementById('splash'),
  layoutBtns: Array.from(document.querySelectorAll('.layout-btn[data-cols]')),
  catToggleBtn: document.getElementById('catToggleBtn'),
  catCloseBtn: document.getElementById('catCloseBtn'),
  categoriesPanel: document.getElementById('categoriesPanel'),
  catBackdrop: document.getElementById('catBackdrop'),
};

function escapeHtml(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function norm(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function money(cents) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(cents || 0);
}

function iconBox() {
  return '<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M4 7h16l-1.5 12h-13L4 7Z"/><path d="M9 7a3 3 0 1 1 6 0"/></svg>';
}

function renderSkeletons() {
  if (el.grid) {
    el.grid.innerHTML = Array.from({length: 8}).map(() => `
      <article class="card skel-card" aria-hidden="true">
        <div class="card-media"><div class="skel skel-block"></div></div>
        <div class="card-body">
          <div class="skel skel-line" style="width:55%"></div>
          <div class="skel skel-line" style="width:85%;height:14px"></div>
          <div class="skel skel-line" style="width:40%;height:18px"></div>
          <div class="skel skel-line" style="width:35%"></div>
        </div>
      </article>`).join('');
  }
  if (el.categoryList) {
    el.categoryList.innerHTML = Array.from({length: 5}).map(() => `
      <div class="cat-btn skel-cat" aria-hidden="true">
        <div style="flex:1;display:grid;gap:6px"><div class="skel skel-line" style="width:70%"></div><div class="skel skel-line" style="width:45%"></div></div>
        <span class="skel skel-pill"></span>
      </div>`).join('');
  }
  if (el.resultCount) el.resultCount.textContent = 'Cargando...';
  if (el.empty) el.empty.hidden = true;
}

function categories() {
  const map = new Map();
  for (const item of state.items) {
    const cat = item.category || 'Sin categoría';
    if (!map.has(cat)) map.set(cat, { name: cat, count: 0, subs: new Map() });
    const entry = map.get(cat);
    entry.count += 1;
    const sub = item.subcategory || 'General';
    entry.subs.set(sub, (entry.subs.get(sub) || 0) + 1);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((entry) => ({
    ...entry,
    subs: [...entry.subs.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([name, count]) => ({ name, count })),
  }));
}

function filtered() {
  const q = norm(state.q);
  return state.items.filter((item) => {
    if (state.category && (item.category || 'Sin categoría') !== state.category) return false;
    if (state.subcategory && (item.subcategory || 'General') !== state.subcategory) return false;
    if (!q) return true;
    const hay = norm([item.name, item.sku, item.cdi_identity, item.category, item.subcategory].join(' '));
    return hay.includes(q);
  });
}

function renderCategories() {
  const cats = categories();
  el.allCount.textContent = String(state.items.length);
  el.allCatsBtn.classList.toggle('active', !state.category);
  el.categoryList.innerHTML = cats.map((cat) => `
    <button class="cat-btn ${state.category === cat.name ? 'active' : ''}" type="button" data-category="${escapeHtml(cat.name)}">
      <div>
        <strong>${escapeHtml(cat.name)}</strong>
        <small>${cat.subs.length} subcategoría(s)</small>
      </div>
      <span class="count">${cat.count}</span>
    </button>
  `).join('');

  const active = cats.find((cat) => cat.name === state.category);
  if (!active) {
    el.subWrap.hidden = true;
    el.subList.innerHTML = '';
    return;
  }
  el.subWrap.hidden = false;
  el.subList.innerHTML = `
    <button class="cat-btn ${!state.subcategory ? 'active' : ''}" type="button" data-sub="">
      <div><strong>Todas</strong><small>${escapeHtml(active.name)}</small></div>
      <span class="count">${active.count}</span>
    </button>
    ${active.subs.map((sub) => `
      <button class="cat-btn ${state.subcategory === sub.name ? 'active' : ''}" type="button" data-sub="${escapeHtml(sub.name)}">
        <div><strong>${escapeHtml(sub.name)}</strong><small>${escapeHtml(active.name)}</small></div>
        <span class="count">${sub.count}</span>
      </button>
    `).join('')}
  `;
}

function card(item) {
  const price = item.offer_price_cents != null ? item.offer_price_cents : item.price_cents;
  const old = item.offer_price_cents != null ? `<span class="tag">Antes ${money(item.price_cents)}</span>` : '';
  const stock = Number(item.stock) > 0 ? `<span class="tag ok">Disponible</span>` : `<span class="tag">Agotado</span>`;
  const cdi = item.cdi_identity ? `<span class="tag">CDI ${escapeHtml(item.cdi_identity)}</span>` : '';
  const img = item.image_url
    ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.name)}" loading="lazy">`
    : iconBox();
  return `
    <article class="card">
      <div class="card-media">${img}</div>
      <div class="card-body">
        <p class="card-cat">${escapeHtml(item.category || 'Sin categoría')} / ${escapeHtml(item.subcategory || 'General')}</p>
        <h3 class="card-name">${escapeHtml(item.name)}</h3>
        <p class="price">${money(price)}</p>
        <div class="meta">${stock}${cdi}${old}</div>
      </div>
    </article>
  `;
}

function render() {
  const items = filtered();
  const title = state.category ? (state.subcategory ? `${state.category} / ${state.subcategory}` : state.category) : 'Todo';
  el.resultTitle.textContent = title;
  el.resultCount.textContent = `${items.length} producto${items.length === 1 ? '' : 's'}`;
  el.grid.innerHTML = items.map(card).join('');
  el.empty.hidden = items.length !== 0;
  renderCategories();
}

async function load() {
  renderSkeletons();
  const res = await fetch('/api/catalogo', { headers: { 'Accept': 'application/json' } });
  const data = await res.json().catch(() => []);
  if (!res.ok) throw new Error((data && data.error) || 'No se pudo cargar');
  state.items = Array.isArray(data) ? data : [];
  render();
}

function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === 'dark' || mode === 'light') root.dataset.theme = mode;
  else root.removeAttribute('data-theme');
}

function effectiveTheme() {
  const saved = localStorage.getItem('sharima-theme');
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function themeIcon(mode) {
  if (mode === 'dark') return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M14.5 3.5a8.5 8.5 0 1 0 6 14.5 7 7 0 1 1-6-14.5Z"/></svg>';
  if (mode === 'light') return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>';
  return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8"/></svg>';
}

function currentThemeMode() {
  const saved = localStorage.getItem('sharima-theme');
  return (saved === 'dark' || saved === 'light') ? saved : 'system';
}

function renderThemeButton() {
  if (!el.themeBtn) return;
  const mode = currentThemeMode();
  const labels = { system: 'Tema: sistema', light: 'Tema: claro', dark: 'Tema: oscuro' };
  el.themeBtn.innerHTML = themeIcon(mode);
  el.themeBtn.setAttribute('aria-label', labels[mode]);
  el.themeBtn.title = labels[mode];
}

function initTheme() {
  applyTheme(localStorage.getItem('sharima-theme'));
  renderThemeButton();
  if (!el.themeBtn) return;
  el.themeBtn.addEventListener('click', () => {
    const mode = currentThemeMode();
    const next = mode === 'system' ? 'light' : mode === 'light' ? 'dark' : 'system';
    if (next === 'system') localStorage.removeItem('sharima-theme');
    else localStorage.setItem('sharima-theme', next);
    applyTheme(next === 'system' ? null : next);
    renderThemeButton();
  });
}

function updateClearButtons() {
  const has = String(state.q || '').length > 0;
  el.clearBtns.forEach((btn) => { btn.hidden = !has; });
}
function syncSearchInputs(value) {
  if (el.q && el.q.value !== value) el.q.value = value;
  if (el.qMobile && el.qMobile.value !== value) el.qMobile.value = value;
  updateClearButtons();
}
function setQuery(value) { state.q = value; syncSearchInputs(value); render(); }
if (el.q) el.q.addEventListener('input', (e) => setQuery(e.target.value));
if (el.qMobile) el.qMobile.addEventListener('input', (e) => setQuery(e.target.value));
el.clearBtns.forEach((btn) => btn.addEventListener('click', () => {
  state.q = ''; state.category = ''; state.subcategory = ''; syncSearchInputs(''); render();
  const target = btn.closest('.top-search') ? el.q : (window.matchMedia('(max-width: 900px)').matches ? el.qMobile : el.q);
  if (target) target.focus();
}));
function closeMobileSearch() {
  if (!el.mobileSearch || !el.mobileSearchPanel || !el.mobileSearchBtn) return;
  el.mobileSearch.hidden = true;
  el.mobileSearchPanel.hidden = true;
  el.mobileSearchBtn.setAttribute('aria-expanded', 'false');
}
if (el.mobileSearchBtn && el.mobileSearch && el.mobileSearchPanel) {
  el.mobileSearchBtn.addEventListener('click', () => {
    const open = el.mobileSearch.hidden;
    if (open) {
      closeCategoriesPanel();
      el.mobileSearch.hidden = false;
      el.mobileSearchPanel.hidden = false;
      el.mobileSearchBtn.setAttribute('aria-expanded', 'true');
      if (el.qMobile) { el.qMobile.focus(); }
    } else {
      closeMobileSearch();
    }
  });
}
el.allCatsBtn.addEventListener('click', () => { state.category = ''; state.subcategory = ''; render(); closeCategoriesPanel(); });
el.categoryList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-category]');
  if (!btn) return;
  state.category = btn.dataset.category;
  state.subcategory = '';
  render();
  closeCategoriesPanel();
});
el.subList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sub]');
  if (!btn) return;
  state.subcategory = btn.dataset.sub;
  render();
  closeCategoriesPanel();
});


function isMobileLayout() { return window.matchMedia && window.matchMedia('(max-width: 900px)').matches; }
function allowedCols() { return isMobileLayout() ? ['1','2'] : ['3','4']; }
function isMobileView() { return window.matchMedia('(max-width: 900px)').matches || window.innerWidth <= 900; }
function closeCategoriesPanel() {
  if (!el.categoriesPanel || !el.catToggleBtn) return;
  if (!isMobileView()) return;
  el.categoriesPanel.classList.remove('open');
  el.categoriesPanel.hidden = true;
  el.catToggleBtn.setAttribute('aria-expanded', 'false');
  el.catToggleBtn.classList.remove('active');
  if (el.catBackdrop) el.catBackdrop.hidden = true;
}
function openCategoriesPanel() {
  if (!el.categoriesPanel || !el.catToggleBtn) return;
  if (!isMobileView()) return;
  closeMobileSearch();
  el.categoriesPanel.classList.add('open');
  el.categoriesPanel.hidden = false;
  el.catToggleBtn.setAttribute('aria-expanded', 'true');
  el.catToggleBtn.classList.add('active');
  if (el.catBackdrop) el.catBackdrop.hidden = false;
}
function syncCategoriesPanel() {
  if (!el.categoriesPanel || !el.catToggleBtn) return;
  if (!isMobileView()) {
    el.categoriesPanel.classList.remove('open');
    el.categoriesPanel.hidden = false;
    el.catToggleBtn.setAttribute('aria-expanded', 'false');
    el.catToggleBtn.classList.remove('active');
    if (el.catBackdrop) el.catBackdrop.hidden = true;
    return;
  }
  if (!el.categoriesPanel.classList.contains('open')) closeCategoriesPanel();
}
if (el.catToggleBtn) {
  el.catToggleBtn.addEventListener('click', () => {
    if (!isMobileView()) return;
    if (el.categoriesPanel && el.categoriesPanel.classList.contains('open')) closeCategoriesPanel();
    else openCategoriesPanel();
  });
}
if (el.catCloseBtn) el.catCloseBtn.addEventListener('click', closeCategoriesPanel);
if (el.catBackdrop) el.catBackdrop.addEventListener('click', closeCategoriesPanel);
window.addEventListener('resize', syncCategoriesPanel);
syncCategoriesPanel();

function currentCols() {
  const v = localStorage.getItem('sharima-cols');
  return allowedCols().includes(v) ? v : '';
}
function applyCols(cols, persist = true) {
  const allowed = allowedCols();
  const use = allowed.includes(cols) ? cols : '';
  if (use) {
    el.grid.style.gridTemplateColumns = `repeat(${use}, minmax(0, 1fr))`;
    if (persist) localStorage.setItem('sharima-cols', use);
  } else {
    el.grid.style.gridTemplateColumns = '';
    if (persist && cols === '') localStorage.removeItem('sharima-cols');
  }
  if (el.layoutBtns) el.layoutBtns.forEach((btn) => {
    const visible = allowed.includes(btn.dataset.cols);
    btn.hidden = !visible;
    btn.classList.toggle('active', btn.dataset.cols === use);
  });
}
function initLayout() {
  if (!el.grid || !el.layoutBtns || !el.layoutBtns.length) return;
  applyCols(currentCols(), false);
  el.layoutBtns.forEach((btn) => btn.addEventListener('click', () => {
    const cols = btn.dataset.cols;
    if (!allowedCols().includes(cols)) return;
    const cur = currentCols();
    applyCols(cur === cols ? '' : cols, true);
  }));
  window.addEventListener('resize', () => applyCols(currentCols(), false));
}
function initSplash() {
  const splash = el.splash || document.getElementById('splash');
  if (!splash) return;
  const key = 'sharima-splash-seen';
  try {
    if (sessionStorage.getItem(key)) { splash.classList.add('gone'); return; }
    sessionStorage.setItem(key, '1');
  } catch {}
  setTimeout(() => { splash.classList.add('hiding'); setTimeout(() => splash.classList.add('gone'), 200); }, 500);
}

function syncTopbarHeight() {
  const tb = document.querySelector('.topbar');
  if (tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight + 'px');
}
window.addEventListener('resize', syncTopbarHeight);
syncTopbarHeight();
initSplash();
initTheme();
initLayout();
load().catch(() => {
  el.resultCount.textContent = 'Error';
  el.grid.innerHTML = '';
  el.empty.hidden = false;
  el.empty.textContent = 'No se pudo cargar el catálogo.';
});
