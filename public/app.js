const state = { items: [], q: '', category: '', subcategory: '' };

const el = {
  q: document.getElementById('q'),
  clearBtn: document.getElementById('clearBtn'),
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
  el.resultCount.textContent = 'Cargando...';
  const res = await fetch('/api/catalogo', { headers: { 'Accept': 'application/json' } });
  const data = await res.json().catch(() => []);
  if (!res.ok) throw new Error((data && data.error) || 'No se pudo cargar');
  state.items = Array.isArray(data) ? data : [];
  render();
}

function setTheme(next) {
  const root = document.documentElement;
  if (next === 'system') root.removeAttribute('data-theme');
  else root.dataset.theme = next;
  localStorage.setItem('sharima-theme', next);
}

function initTheme() {
  const saved = localStorage.getItem('sharima-theme') || 'system';
  setTheme(saved);
  el.themeBtn.addEventListener('click', () => {
    const current = localStorage.getItem('sharima-theme') || 'system';
    const next = current === 'system' ? 'dark' : current === 'dark' ? 'light' : 'system';
    setTheme(next);
  });
}

el.q.addEventListener('input', (e) => { state.q = e.target.value; render(); });
el.clearBtn.addEventListener('click', () => { state.q = ''; state.category = ''; state.subcategory = ''; el.q.value = ''; render(); el.q.focus(); });
el.allCatsBtn.addEventListener('click', () => { state.category = ''; state.subcategory = ''; render(); });
el.categoryList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-category]');
  if (!btn) return;
  state.category = btn.dataset.category;
  state.subcategory = '';
  render();
});
el.subList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sub]');
  if (!btn) return;
  state.subcategory = btn.dataset.sub;
  render();
});

initTheme();
load().catch(() => {
  el.resultCount.textContent = 'Error';
  el.grid.innerHTML = '';
  el.empty.hidden = false;
  el.empty.textContent = 'No se pudo cargar el catálogo.';
});
