const state = { items: [], editingId: null, imageFile: null, csrf: '' };
const page = document.body.dataset.page || '';
const $ = (id) => document.getElementById(id);

const el = {
  themeBtn: $('themeBtn'), loginForm: $('loginForm'), loginUser: $('loginUser'), loginPass: $('loginPass'), loginStatus: $('loginStatus'), logoutBtn: $('logoutBtn'),
  list: $('list'), search: $('search'), form: $('form'), status: $('status'), newBtn: $('newBtn'), deleteBtn: $('deleteBtn'),
  preview: $('preview'), previewEmpty: $('previewEmpty'),
  statCount: $('statCount'), statUnits: $('statUnits'), statValue: $('statValue'), statLow: $('statLow'),
  catSummary: $('catSummary'), catDetail: $('catDetail'),
  backupNowBtn: $('backupNowBtn'), exportBtn: $('exportBtn'), importFile: $('importFile'), backupList: $('backupList'), backupStatus: $('backupStatus'),
  keep: $('keep'), keepMinus: $('keepMinus'), keepPlus: $('keepPlus'), saveKeepBtn: $('saveKeepBtn'), backupDay: $('backupDay'), backupHour: $('backupHour'), backupEnabled: $('backupEnabled'),
  categoryOptions: $('categoryOptions'), subOptions: $('subOptions'), splash: $('splash'),
  productModal: $('productModal'), productBackdrop: $('productBackdrop'), closeProductModal: $('closeProductModal'), productModalTitle: $('productModalTitle'),
};

const fields = {
  id: $('id'), name: $('name'), sku: $('sku'), cdi: $('cdi'), category: $('category'), subcategory: $('subcategory'),
  price: $('price'), stock: $('stock'), unit: $('unit'), published: $('published'), description: $('description'),
  image: $('image'), imageKey: $('image_key'), imageUrl: $('image_url'),
};

function esc(v) { return String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;'); }
function norm(v) { return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function money(cents) { return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(cents || 0); }
function setStatus(msg, type) { if (!el.status) return; el.status.textContent = msg || ''; el.status.className = 'status' + (type ? ' ' + type : ''); }
function setBackupStatus(msg, type) { if (!el.backupStatus) return; el.backupStatus.textContent = msg || ''; el.backupStatus.className = 'status' + (type ? ' ' + type : ''); }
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

async function api(path, options) {
  const opts = options || {};
  const method = (opts.method || 'GET').toUpperCase();
  const headers = { 'X-Requested-With': 'fetch', ...(opts.headers || {}) };
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (state.csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method)) headers['X-CSRF-Token'] = state.csrf;
  const res = await fetch(path, { ...opts, method, headers, credentials: 'same-origin' });
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'No se pudo completar');
    err.status = res.status;
    if (res.status === 401 && page !== 'login') window.location.replace('/admin/login.html');
    throw err;
  }
  return data;
}

function categories() {
  const map = new Map();
  for (const item of state.items) {
    const cat = (item.category || 'Sin categoría').trim() || 'Sin categoría';
    if (!map.has(cat)) map.set(cat, { name: cat, count: 0, subs: new Map() });
    const entry = map.get(cat); entry.count += 1;
    const sub = (item.subcategory || 'General').trim() || 'General';
    entry.subs.set(sub, (entry.subs.get(sub) || 0) + 1);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((e) => ({ ...e, subs: [...e.subs.entries()].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([name,count])=>({name,count})) }));
}

function refreshDatalists() {
  if (!el.categoryOptions || !el.subOptions) return;
  const cats = categories();
  el.categoryOptions.innerHTML = cats.map((c) => `<option value="${esc(c.name)}"></option>`).join('');
  const currentCat = norm(fields.category ? fields.category.value : '');
  const active = cats.find((c) => norm(c.name) === currentCat);
  const subs = active ? active.subs : [];
  el.subOptions.innerHTML = subs.map((s) => `<option value="${esc(s.name)}"></option>`).join('');
}

function showSkeletons(kind) {
  if (kind === 'products') {
    if (el.list) el.list.innerHTML = Array.from({length:6}).map(()=>`<div class="skel-list-item" aria-hidden="true"><div class="skel skel-line" style="width:70%;height:14px"></div><div class="skel skel-line" style="width:90%"></div><div class="skel skel-line" style="width:55%"></div></div>`).join('');
    ['statCount','statUnits','statValue','statLow'].forEach((id)=>{ const n=$(id); if(n) n.innerHTML='<span class="skel skel-line" style="width:48px;height:20px;display:inline-block"></span>'; });
  }
  if (kind === 'categories') {
    if (el.catSummary) el.catSummary.innerHTML = Array.from({length:6}).map(()=>`<div class="cat-btn skel-cat" aria-hidden="true"><div style="flex:1;display:grid;gap:6px"><div class="skel skel-line" style="width:65%"></div><div class="skel skel-line" style="width:45%"></div></div><span class="skel skel-pill"></span></div>`).join('');
    if (el.catDetail) { el.catDetail.hidden = true; el.catDetail.innerHTML = ''; }
  }
  if (kind === 'backups') {
    if (el.backupList) el.backupList.innerHTML = Array.from({length:4}).map(()=>`<div class="backup-item" aria-hidden="true"><div style="flex:1;display:grid;gap:6px"><div class="skel skel-line" style="width:55%;height:14px"></div><div class="skel skel-line" style="width:35%"></div></div><div class="skel skel-line" style="width:72px;height:34px"></div></div>`).join('');
  }
}

function renderStats() {
  if (!el.statCount) return;
  const units = state.items.reduce((sum, i) => sum + Number(i.stock || 0), 0);
  const value = state.items.reduce((sum, i) => sum + Number(i.stock || 0) * Number(i.price_cents || 0), 0);
  const low = state.items.filter((i) => Number(i.stock || 0) <= 2).length;
  el.statCount.textContent = String(state.items.length);
  el.statUnits.textContent = String(units);
  el.statValue.textContent = money(value);
  el.statLow.textContent = String(low);
}

function renderList() {
  if (!el.list) return;
  const q = norm(el.search ? el.search.value : '');
  const items = state.items.filter((i) => !q || norm([i.name, i.sku, i.cdi_identity, i.category, i.subcategory].join(' ')).includes(q));
  if (!items.length) { el.list.innerHTML = '<div class="empty">No hay productos.</div>'; return; }
  el.list.innerHTML = items.map((item) => {
    const stock = Number(item.stock || 0);
    const low = stock <= 2 ? ' · Bajo' : '';
    return `
    <button type="button" class="list-item ${state.editingId === item.id ? 'active' : ''}" data-id="${item.id}">
      <div class="row"><strong>${esc(item.name)}</strong><span class="muted small">${money(item.price_cents)}</span></div>
      <div class="row"><span class="muted small">${esc(item.category || 'Sin categoría')} / ${esc(item.subcategory || 'General')}</span><span class="muted small">${item.published ? 'Visible' : 'Oculto'}</span></div>
      <div class="row"><span class="muted small">${esc(item.sku || '-')} ${item.cdi_identity ? '· CDI ' + esc(item.cdi_identity) : ''}</span><span class="muted small">Stock: ${stock}${low}</span></div>
    </button>`;
  }).join('');
}

function setPublishedUI(isOn) {
  document.querySelectorAll('[data-published]').forEach((btn) => btn.classList.toggle('active', btn.dataset.published === (isOn ? '1' : '0')));
  if (fields.published) fields.published.value = isOn ? '1' : '0';
}

function skuPart(v, n) { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, n); }
function suggestSku() {
  const cat = skuPart(fields.category.value, 3) || 'PRD';
  const sub = skuPart(fields.subcategory.value, 3);
  const name = skuPart(fields.name.value, 4);
  const rnd = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(2, 6) || '0000';
  return [cat, sub, name, rnd].filter(Boolean).join('-');
}

function fillForm(item) {
  if (!el.form) return;
  state.editingId = item ? item.id : null;
  el.deleteBtn.hidden = !item;
  fields.id.value = item ? item.id : '';
  fields.name.value = item ? item.name : '';
  fields.sku.value = item ? item.sku : '';
  fields.cdi.value = item ? item.cdi_identity : '';
  fields.category.value = item ? item.category : '';
  fields.subcategory.value = item ? item.subcategory : '';
  fields.price.value = item ? item.price_cents : 0;
  fields.stock.value = item ? item.stock : 0;
  fields.unit.value = item ? item.unit : 'unidad';
  fields.published.value = item && item.published ? '1' : '0';
  fields.description.value = item ? item.description : '';
  fields.imageKey.value = item ? item.image_key : '';
  fields.imageUrl.value = item ? item.image_url : '';
  state.imageFile = null; fields.image.value = '';
  setPublishedUI(fields.published.value === '1');
  if (item && item.image_url) { el.preview.src = item.image_url; el.preview.hidden = false; el.previewEmpty.hidden = true; }
  else { el.preview.removeAttribute('src'); el.preview.hidden = true; el.previewEmpty.hidden = false; }
  refreshDatalists(); renderList();
}

function readForm() {
  const payload = {
    sku: fields.sku.value.trim(), cdi_identity: fields.cdi.value.trim(), name: fields.name.value.trim(), category: fields.category.value.trim(), subcategory: fields.subcategory.value.trim(),
    description: fields.description.value.trim(), price_cents: Math.max(0, Math.round(Number(fields.price.value || 0))), offer_price_cents: null,
    stock: Math.max(0, Math.round(Number(fields.stock.value || 0))), unit: fields.unit.value.trim() || 'unidad',
    image_key: fields.imageKey.value.trim(), image_url: fields.imageUrl.value.trim(), published: fields.published.value === '1',
  };
  if (!payload.sku) payload.sku = suggestSku();
  return payload;
}

async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const max = 1400; const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  if (!blob) throw new Error('No se pudo preparar la imagen');
  return new File([blob], (file.name.replace(/\.[^.]+$/, '') || 'imagen') + '.webp', { type: 'image/webp' });
}

async function uploadImage(file) {
  const prepared = await compressImage(file);
  const body = new FormData(); body.append('image', prepared);
  const res = await fetch('/api/upload', { method: 'POST', body, credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch', 'X-CSRF-Token': state.csrf } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No se pudo subir la imagen');
  return data;
}

async function loadProducts() {
  if (page === 'productos') showSkeletons('products');
  if (page === 'categorias') showSkeletons('categories');
  const items = await api('/api/productos');
  state.items = Array.isArray(items) ? items : [];
  renderStats(); renderList(); refreshDatalists(); renderCategories();
}

async function saveProduct(e) {
  e.preventDefault();
  setStatus('Guardando...', '');
  try {
    if (state.imageFile) { const up = await uploadImage(state.imageFile); fields.imageKey.value = up.key || ''; fields.imageUrl.value = up.url || ''; }
    const payload = readForm();
    if (!payload.name) throw new Error('Escribe el nombre');
    if (!payload.sku) payload.sku = suggestSku();
    const isSpare = norm(payload.category) === 'repuestos' || norm(payload.category) === 'repuesto';
    if (isSpare && !payload.cdi_identity) throw new Error('Para repuesto, escribe el CDI');
    let saved;
    if (state.editingId) { saved = await api(`/api/producto_id?id=${state.editingId}`, { method: 'PUT', body: JSON.stringify(payload) }); setStatus('Producto guardado.', 'ok'); }
    else { saved = await api('/api/productos', { method: 'POST', body: JSON.stringify(payload) }); setStatus('Producto creado.', 'ok'); }
    await loadProducts();
    const current = state.items.find((i) => i.id === (saved && saved.id ? saved.id : state.editingId));
    fillForm(current || null);
    closeProductModal();
  } catch (err) { setStatus(err.message || 'No se pudo guardar', 'error'); }
}

async function removeProduct() {
  if (!state.editingId) return;
  if (!confirm('¿Eliminar este producto?')) return;
  setStatus('Eliminando...', '');
  try { await api(`/api/producto_id?id=${state.editingId}`, { method: 'DELETE' }); await loadProducts(); fillForm(null); setStatus('Producto eliminado.', 'ok'); closeProductModal(); }
  catch (err) { setStatus(err.message || 'No se pudo eliminar', 'error'); }
}

function renderCategories() {
  if (!el.catSummary) return;
  const cats = categories();
  if (!cats.length) { el.catSummary.innerHTML = '<div class="empty">No hay categorías.</div>'; el.catDetail.hidden = true; return; }
  el.catSummary.innerHTML = cats.map((c) => `
    <button type="button" class="cat-btn" data-cat="${esc(c.name)}"><div><strong>${esc(c.name)}</strong><small>${c.subs.length} subcategoría(s)</small></div><span class="count">${c.count}</span></button>
  `).join('');
  el.catDetail.hidden = true; el.catDetail.innerHTML = '';
}

function showCategoryDetail(name) {
  if (!el.catDetail) return;
  const cat = categories().find((c) => c.name === name);
  if (!cat) return;
  el.catDetail.hidden = false;
  el.catDetail.innerHTML = `
    <div class="section-head"><div><p class="eyebrow">Subcategorías</p><h2>${esc(cat.name)}</h2></div><p class="muted">${cat.count} producto(s)</p></div>
    <div class="touch-grid touch-grid-sub">${cat.subs.map((s) => `<div class="cat-btn" style="cursor:default"><div><strong>${esc(s.name)}</strong><small>${esc(cat.name)}</small></div><span class="count">${s.count}</span></div>`).join('')}</div>`;
  document.querySelectorAll('[data-cat]').forEach((btn) => btn.classList.toggle('active', btn.dataset.cat === name));
}

function pad2(n) { return String(n).padStart(2, '0'); }
function initBackupControls() {
  if (el.backupHour && !el.backupHour.options.length) {
    for (let h = 0; h < 24; h++) { const opt = document.createElement('option'); opt.value = String(h); opt.textContent = `${pad2(h)}:00 UTC`; el.backupHour.appendChild(opt); }
  }
}
function renderBackups(data) {
  if (!el.backupList) return;
  if (data && typeof data.keep === 'number') el.keep.value = String(data.keep);
  if (data && data.day && el.backupDay) el.backupDay.value = data.day;
  if (data && typeof data.hour === 'number' && el.backupHour) el.backupHour.value = String(data.hour);
  if (data && typeof data.enabled === 'boolean' && el.backupEnabled) el.backupEnabled.value = data.enabled ? '1' : '0';
  const items = (data && Array.isArray(data.items)) ? data.items : [];
  if (!items.length) { el.backupList.innerHTML = '<div class="empty">Aún no hay respaldos.</div>'; return; }
  el.backupList.innerHTML = items.map((b) => `
    <div class="backup-item">
      <div><strong>${esc(b.name)}</strong><div class="muted small">${esc(new Date(b.created_at).toLocaleString('es-CO'))}</div></div>
      <div class="row-actions">
        <button class="btn btn-ghost icon-btn" type="button" data-download-backup="${b.id}" aria-label="Descargar respaldo" title="Descargar">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3v11"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/></svg>
        </button>
        <button class="btn btn-danger icon-btn" type="button" data-delete-backup="${b.id}" aria-label="Eliminar respaldo" title="Eliminar">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M7 7l1 12h8l1-12"/><path d="M10 11v5M14 11v5"/></svg>
        </button>
      </div>
    </div>`).join('');
}
function backupConfig() { return { keep: Math.max(1, Math.min(30, Number(el.keep.value || 7))), day: el.backupDay ? el.backupDay.value : 'daily', hour: el.backupHour ? Math.max(0, Math.min(23, Number(el.backupHour.value || 0))) : 3, enabled: el.backupEnabled ? el.backupEnabled.value === '1' : true }; }
async function loadBackups() { initBackupControls(); setBackupStatus('Cargando...', ''); showSkeletons('backups'); try { renderBackups(await api('/api/backups')); setBackupStatus('', ''); } catch (e) { setBackupStatus(e.message || 'No se pudo cargar respaldos', 'error'); } }
async function saveBackupConfig() { setBackupStatus('Guardando programación...', ''); try { renderBackups(await api('/api/backups', { method: 'POST', body: JSON.stringify({ action: 'config', ...backupConfig() }) })); setBackupStatus('Programación guardada (hora en UTC).', 'ok'); } catch (e) { setBackupStatus(e.message || 'No se pudo guardar', 'error'); } }
async function createBackup() { setBackupStatus('Creando respaldo...', ''); try { renderBackups(await api('/api/backups', { method: 'POST', body: JSON.stringify({ action: 'create', ...backupConfig() }) })); setBackupStatus('Respaldo guardado.', 'ok'); } catch (e) { setBackupStatus(e.message || 'No se pudo respaldar', 'error'); } }
async function exportBackup() {
  setBackupStatus('Exportando...', '');
  try {
    const res = await fetch('/api/backups', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', 'X-CSRF-Token': state.csrf }, body: JSON.stringify({ action: 'export' }) });
    if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(data.error || 'No se pudo exportar'); }
    const blob = await res.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `inventario-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
    setBackupStatus('Exportado.', 'ok');
  } catch (e) { setBackupStatus(e.message || 'No se pudo exportar', 'error'); }
}
async function importBackup(file) {
  if (!confirm('Esto reemplazará el inventario actual con el respaldo seleccionado. ¿Continuar?')) { if (el.importFile) el.importFile.value = ''; return; }
  setBackupStatus('Importando respaldo...', '');
  try {
    const text = await file.text(); let payload = null; try { payload = JSON.parse(text); } catch { throw new Error('Archivo JSON inválido'); }
    renderBackups(await api('/api/backups', { method: 'POST', body: JSON.stringify({ action: 'import', payload }) }));
    await loadProducts(); fillForm(null); setBackupStatus('Inventario importado.', 'ok');
  } catch (e) { setBackupStatus(e.message || 'No se pudo importar', 'error'); }
  finally { if (el.importFile) el.importFile.value = ''; }
}
async function downloadBackup(id) {
  try {
    const res = await fetch(`/api/backups?id=${encodeURIComponent(id)}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } });
    if (!res.ok) throw new Error('No se pudo descargar');
    const blob = await res.blob(); const cd = res.headers.get('content-disposition') || ''; const m = cd.match(/filename="([^"]+)"/);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = m ? m[1] : `backup-${id}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
  } catch (e) { setBackupStatus(e.message || 'No se pudo descargar', 'error'); }
}
async function deleteBackup(id) {
  if (!confirm('¿Eliminar este respaldo?')) return;
  setBackupStatus('Eliminando respaldo...', '');
  try {
    renderBackups(await api('/api/backups', { method: 'POST', body: JSON.stringify({ action: 'delete', id: Number(id) }) }));
    setBackupStatus('Respaldo eliminado.', 'ok');
  } catch (e) { setBackupStatus(e.message || 'No se pudo eliminar respaldo', 'error'); }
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
  if (mode === 'dark') return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M14.5 3.5a8.5 8.5 0 1 0 6 14.5 7 7 0 1 1-6-14.5Z"/></svg>';
  if (mode === 'light') return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>';
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8"/></svg>';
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
  if (!el.themeBtn) return;
  applyTheme(localStorage.getItem('sharima-theme'));
  renderThemeButton();
  el.themeBtn.addEventListener('click', () => {
    const mode = currentThemeMode();
    const next = mode === 'system' ? 'light' : mode === 'light' ? 'dark' : 'system';
    if (next === 'system') localStorage.removeItem('sharima-theme');
    else localStorage.setItem('sharima-theme', next);
    applyTheme(next === 'system' ? null : next);
    renderThemeButton();
  });
}

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
  state.csrf = ''; window.location.replace('/admin/login.html');
}

function bindAdminMenu() {
  const btn = document.querySelector('.admin-menu-btn');
  const menu = document.getElementById('adminFloatMenu');
  const closeBtn = document.getElementById('closeAdminMenuBtn');
  if (!btn || !menu) return;
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const open = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (menu.hidden) open(); else close(); });
  if (closeBtn) closeBtn.addEventListener('click', (e) => { e.stopPropagation(); close(); });
  document.addEventListener('click', (e) => { if (menu.hidden) return; if (menu.contains(e.target) || btn.contains(e.target)) return; close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', close));
}

function bindStoreExit() {
  if (page === 'login') return;
  document.querySelectorAll('a[href="/"][aria-label="Almacen"]').forEach((link) => {
    link.addEventListener('click', async (e) => {
      e.preventDefault();
      try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
      state.csrf = '';
      window.location.assign('/');
    });
  });
}

function bindCommon() {
  initTheme();
  bindAdminMenu();
  bindStoreExit();
  if (el.logoutBtn) el.logoutBtn.addEventListener('click', logout);
  if (page !== 'login') {
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) api('/api/auth/me').catch(() => {});
    });
  }
}

function openProductModal(title) {
  if (el.productModalTitle) el.productModalTitle.textContent = title || 'Producto';
  if (el.productModal) el.productModal.hidden = false;
}
function closeProductModal() {
  if (el.productModal) el.productModal.hidden = true;
}
function bindProducts() {
  if (el.newBtn) el.newBtn.addEventListener('click', () => { fillForm(null); setStatus('', ''); openProductModal('Nuevo producto'); if (fields.name) fields.name.focus(); });
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const syncClear = () => { if (clearSearchBtn) clearSearchBtn.hidden = !(el.search && el.search.value); };
  if (el.search) el.search.addEventListener('input', () => { syncClear(); renderList(); });
  if (clearSearchBtn && el.search) clearSearchBtn.addEventListener('click', () => { el.search.value = ''; syncClear(); renderList(); el.search.focus(); });
  syncClear();
  if (el.form) el.form.addEventListener('submit', saveProduct);
  if (el.deleteBtn) el.deleteBtn.addEventListener('click', removeProduct);
  if (el.list) el.list.addEventListener('click', (e) => { const btn = e.target.closest('[data-id]'); if (!btn) return; const item = state.items.find((i) => String(i.id) === btn.dataset.id); if (item) { fillForm(item); setStatus('', ''); openProductModal('Editar producto'); } });
  if (el.closeProductModal) el.closeProductModal.addEventListener('click', closeProductModal);
  if (el.productBackdrop) el.productBackdrop.addEventListener('click', closeProductModal);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.productModal && !el.productModal.hidden) closeProductModal(); });
  document.querySelectorAll('[data-step]').forEach((btn) => btn.addEventListener('click', () => { const input = document.getElementById(btn.dataset.step); const delta = Number(btn.dataset.delta || 0); input.value = String(Math.max(0, Math.round(Number(input.value || 0) + delta))); }));
  document.querySelectorAll('[data-published]').forEach((btn) => btn.addEventListener('click', () => setPublishedUI(btn.dataset.published === '1')));
  if (fields.image) fields.image.addEventListener('change', () => { const file = fields.image.files && fields.image.files[0]; state.imageFile = file || null; if (!file) return; el.preview.src = URL.createObjectURL(file); el.preview.hidden = false; el.previewEmpty.hidden = true; });
  if (fields.category) fields.category.addEventListener('input', refreshDatalists);
}

function bindCategories() {
  if (el.catSummary) el.catSummary.addEventListener('click', (e) => { const btn = e.target.closest('[data-cat]'); if (btn) showCategoryDetail(btn.dataset.cat); });
}

function bindBackups() {
  initBackupControls();
  if (el.backupNowBtn) el.backupNowBtn.addEventListener('click', createBackup);
  if (el.exportBtn) el.exportBtn.addEventListener('click', exportBackup);
  if (el.importFile) el.importFile.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importBackup(f); });
  if (el.keepMinus) el.keepMinus.addEventListener('click', () => { el.keep.value = String(Math.max(1, Number(el.keep.value || 7) - 1)); });
  if (el.keepPlus) el.keepPlus.addEventListener('click', () => { el.keep.value = String(Math.min(30, Number(el.keep.value || 7) + 1)); });
  if (el.saveKeepBtn) el.saveKeepBtn.addEventListener('click', saveBackupConfig);
  if (el.backupList) el.backupList.addEventListener('click', (e) => {
    const del = e.target.closest('[data-delete-backup]');
    if (del) { deleteBackup(del.dataset.deleteBackup); return; }
    const btn = e.target.closest('[data-download-backup]');
    if (btn) downloadBackup(btn.dataset.downloadBackup);
  });
}

async function bootLogin() {
  bindCommon();
  try {
    const st = await api('/api/auth/status');
    if (!st.has_user) { if (el.loginStatus) { el.loginStatus.textContent = 'Primera vez: crea el admin con /api/auth/setup (ver README).'; el.loginStatus.className = 'status error'; } }
  } catch {}
  try { const me = await api('/api/auth/me'); if (me && me.csrf_token) { window.location.replace('/admin/inventario.html'); return; } } catch {}
  if (el.loginForm) el.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (el.loginStatus) { el.loginStatus.textContent = 'Entrando...'; el.loginStatus.className = 'status'; }
    try {
      const me = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: el.loginUser.value.trim(), password: el.loginPass.value }) });
      state.csrf = me.csrf_token || '';
      window.location.replace('/admin/inventario.html');
    } catch (err) {
      if (el.loginStatus) { el.loginStatus.textContent = err.message || 'No se pudo entrar'; el.loginStatus.className = 'status error'; }
    }
  });
  initSplash();
}

function showBootError(err) {
  const msg = (err && err.message) || 'No se pudo cargar el Almacén';
  if (el.status) { el.status.textContent = msg; el.status.className = 'status error'; }
  else if (el.backupStatus) { el.backupStatus.textContent = msg; el.backupStatus.className = 'status error'; }
  else if (el.catSummary) el.catSummary.textContent = msg;
  if (el.catDetail) el.catDetail.hidden = true;
}

async function bootAdmin() {
  bindCommon();
  if (page === 'productos') { bindProducts(); fillForm(null); showSkeletons('products'); }
  if (page === 'categorias') { bindCategories(); showSkeletons('categories'); }
  if (page === 'respaldo') { bindBackups(); showSkeletons('backups'); }
  try {
    const mePromise = api('/api/auth/me');
    const dataPromise = (page === 'productos' || page === 'categorias') ? api('/api/productos') : (page === 'respaldo' ? api('/api/backups') : Promise.resolve(null));
    const [me, data] = await Promise.all([mePromise, dataPromise]);
    state.csrf = me.csrf_token || '';
    if (page === 'productos' || page === 'categorias') {
      state.items = Array.isArray(data) ? data : [];
      renderStats(); renderList(); refreshDatalists(); renderCategories();
    }
    if (page === 'respaldo') { renderBackups(data); setBackupStatus('', ''); }
  } catch (err) {
    if (err && err.status === 401) { window.location.replace('/admin/login.html'); return; }
    showBootError(err);
  }
  initSplash();
}

if (page === 'login') bootLogin(); else bootAdmin();
