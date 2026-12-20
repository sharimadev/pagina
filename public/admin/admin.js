const state = { items: [], editingId: null, imageFile: null, csrf: '' };

const el = {
  topbar: document.getElementById('topbar'),
  storeLink: document.getElementById('storeLink'),
  themeBtn: document.getElementById('themeBtn'),
  loginPanel: document.getElementById('loginPanel'),
  appShell: document.getElementById('appShell'),
  loginForm: document.getElementById('loginForm'),
  loginUser: document.getElementById('loginUser'),
  loginPass: document.getElementById('loginPass'),
  loginStatus: document.getElementById('loginStatus'),
  logoutBtn: document.getElementById('logoutBtn'),
  views: {
    productos: document.getElementById('view-productos'),
    categorias: document.getElementById('view-categorias'),
    respaldo: document.getElementById('view-respaldo'),
  },
  menuItems: [...document.querySelectorAll('[data-view]')],
  list: document.getElementById('list'),
  search: document.getElementById('search'),
  form: document.getElementById('form'),
  status: document.getElementById('status'),
  newBtn: document.getElementById('newBtn'),
  deleteBtn: document.getElementById('deleteBtn'),
  preview: document.getElementById('preview'),
  previewEmpty: document.getElementById('previewEmpty'),
  statCount: document.getElementById('statCount'),
  statUnits: document.getElementById('statUnits'),
  statValue: document.getElementById('statValue'),
  statLow: document.getElementById('statLow'),
  catSummary: document.getElementById('catSummary'),
  catDetail: document.getElementById('catDetail'),
  backupNowBtn: document.getElementById('backupNowBtn'),
  exportBtn: document.getElementById('exportBtn'),
  importFile: document.getElementById('importFile'),
  backupList: document.getElementById('backupList'),
  backupStatus: document.getElementById('backupStatus'),
  keep: document.getElementById('keep'),
  keepMinus: document.getElementById('keepMinus'),
  keepPlus: document.getElementById('keepPlus'),
  saveKeepBtn: document.getElementById('saveKeepBtn'),
  backupDay: document.getElementById('backupDay'),
  backupHour: document.getElementById('backupHour'),
  backupEnabled: document.getElementById('backupEnabled'),
  categoryOptions: document.getElementById('categoryOptions'),
  subOptions: document.getElementById('subOptions'),
  clearOfferBtn: document.getElementById('clearOfferBtn'),
  offerActiveLabel: document.getElementById('offerActiveLabel'),
  submitBtn: document.querySelector('#form button[type="submit"]'),
};

const fields = {
  id: document.getElementById('id'),
  name: document.getElementById('name'),
  sku: document.getElementById('sku'),
  cdi: document.getElementById('cdi'),
  category: document.getElementById('category'),
  subcategory: document.getElementById('subcategory'),
  price: document.getElementById('price'),
  offerPrice: document.getElementById('offer_price'),
  stock: document.getElementById('stock'),
  unit: document.getElementById('unit'),
  published: document.getElementById('published'),
  description: document.getElementById('description'),
  image: document.getElementById('image'),
  imageKey: document.getElementById('image_key'),
  imageUrl: document.getElementById('image_url'),
};

function esc(v) {
  return String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
function norm(v) { return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function money(cents) { return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(cents || 0); }
function setStatus(msg, type) { el.status.textContent = msg || ''; el.status.className = 'status' + (type ? ' ' + type : ''); }
function setBackupStatus(msg, type) { el.backupStatus.textContent = msg || ''; el.backupStatus.className = 'status' + (type ? ' ' + type : ''); }

function pad2(n){ return String(n).padStart(2,'0'); }
function initBackupControls(){
  if (el.backupHour && !el.backupHour.options.length) {
    for (let h=0; h<24; h++) {
      const opt=document.createElement('option');
      opt.value=String(h);
      opt.textContent=`${pad2(h)}:00 UTC`;
      el.backupHour.appendChild(opt);
    }
  }
}

async function api(path, options) {
  const opts = options || {};
  const method = (opts.method || 'GET').toUpperCase();
  const headers = { 'X-Requested-With': 'fetch', ...(opts.headers || {}) };
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (state.csrf && !['GET','HEAD','OPTIONS'].includes(method)) headers['X-CSRF-Token'] = state.csrf;
  const res = await fetch(path, { ...opts, method, headers, credentials: 'same-origin' });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'No se pudo completar');
    err.status = res.status;
    err.data = data;
    if (res.status === 401 && !path.startsWith('/api/auth/')) {
      state.csrf = '';
      showLogin('Tu sesión se cerró. Entra otra vez.', 'error');
    }
    throw err;
  }
  return data;
}

function showView(name) {
  Object.entries(el.views).forEach(([key, node]) => { node.hidden = key !== name; });
  el.menuItems.forEach((btn) => btn.classList.toggle('active', btn.dataset.view === name));
  if (name === 'categorias') renderCategories();
  if (name === 'respaldo') loadBackups().catch((e) => setBackupStatus(e.message, 'error'));
}

function categories() {
  const map = new Map();
  for (const item of state.items) {
    const cat = (item.category || 'Sin categoría').trim() || 'Sin categoría';
    if (!map.has(cat)) map.set(cat, { name: cat, count: 0, subs: new Map() });
    const entry = map.get(cat);
    entry.count += 1;
    const sub = (item.subcategory || 'General').trim() || 'General';
    entry.subs.set(sub, (entry.subs.get(sub) || 0) + 1);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((e) => ({ ...e, subs: [...e.subs.entries()].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([name,count])=>({name,count})) }));
}

function refreshDatalists() {
  const cats = categories();
  el.categoryOptions.innerHTML = cats.map((c) => `<option value="${esc(c.name)}"></option>`).join('');
  const currentCat = norm(fields.category.value);
  const active = cats.find((c) => norm(c.name) === currentCat);
  const subs = active ? active.subs : [];
  el.subOptions.innerHTML = subs.map((s) => `<option value="${esc(s.name)}"></option>`).join('');
}

function renderStats() {
  const units = state.items.reduce((sum, i) => sum + Number(i.stock || 0), 0);
  const value = state.items.reduce((sum, i) => sum + Number(i.stock || 0) * Number(i.price_cents || 0), 0);
  const low = state.items.filter((i) => Number(i.stock || 0) <= 2).length;
  el.statCount.textContent = String(state.items.length);
  el.statUnits.textContent = String(units);
  el.statValue.textContent = money(value);
  el.statLow.textContent = String(low);
}

function renderList() {
  const q = norm(el.search.value);
  const items = state.items.filter((i) => !q || norm([i.name, i.sku, i.cdi_identity, i.category, i.subcategory].join(' ')).includes(q));
  if (!items.length) { el.list.innerHTML = '<div class="empty">No hay productos.</div>'; return; }
  el.list.innerHTML = items.map((item) => {
    const stock = Number(item.stock || 0);
    const low = stock <= 2 ? ' · Bajo' : '';
    return `
    <button type="button" class="list-item ${state.editingId === item.id ? 'active' : ''}" data-id="${item.id}">
      <div class="row"><strong>${esc(item.name)}</strong><span class="muted small">${item.offer_price_cents != null ? money(item.offer_price_cents) + ' <s>' + money(item.price_cents) + '</s>' : money(item.price_cents)}</span></div>
      <div class="row"><span class="muted small">${esc(item.category || 'Sin categoría')} / ${esc(item.subcategory || 'General')}</span><span class="muted small">${item.published ? 'Visible' : 'Oculto'}</span></div>
      <div class="row"><span class="muted small">${esc(item.sku || '-')} ${item.cdi_identity ? '· CDI ' + esc(item.cdi_identity) : ''}</span><span class="muted small">Stock: ${stock}${low}</span></div>
    </button>`;
  }).join('');
}

function skuPart(v, n) {
  return String(v || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, n);
}
function suggestSku() {
  const cat = skuPart(fields.category.value, 3) || "PRD";
  const sub = skuPart(fields.subcategory.value, 3);
  const name = skuPart(fields.name.value, 4);
  const rnd = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(2, 6) || "0000";
  return [cat, sub, name, rnd].filter(Boolean).join("-");
}

function fillForm(item) {
  state.editingId = item ? item.id : null;
  el.deleteBtn.hidden = !item;
  fields.id.value = item ? item.id : '';
  fields.name.value = item ? item.name : '';
  fields.sku.value = item ? item.sku : '';
  fields.cdi.value = item ? item.cdi_identity : '';
  fields.category.value = item ? item.category : '';
  fields.subcategory.value = item ? item.subcategory : '';
  fields.price.value = item ? item.price_cents : 0;
  fields.offerPrice.value = (item && item.offer_price_cents != null) ? item.offer_price_cents : '';
  updateOfferUI();
  fields.stock.value = item ? item.stock : 0;
  fields.unit.value = item ? item.unit : 'unidad';
  fields.published.value = item && item.published ? '1' : '0';
  fields.description.value = item ? item.description : '';
  fields.imageKey.value = item ? item.image_key : '';
  fields.imageUrl.value = item ? item.image_url : '';
  state.imageFile = null;
  fields.image.value = '';
  setPublishedUI(fields.published.value === '1');
  if (item && item.image_url) {
    el.preview.src = item.image_url; el.preview.hidden = false; el.previewEmpty.hidden = true;
  } else {
    el.preview.removeAttribute('src'); el.preview.hidden = true; el.previewEmpty.hidden = false;
  }
  refreshDatalists();
  renderList();
}

function setPublishedUI(isOn) {
  document.querySelectorAll('[data-published]').forEach((btn) => btn.classList.toggle('active', btn.dataset.published === (isOn ? '1' : '0')));
  fields.published.value = isOn ? '1' : '0';
}

function updateOfferUI() {
  const hasOffer = fields.offerPrice.value.trim() !== '';
  el.offerActiveLabel.hidden = !hasOffer;
  el.clearOfferBtn.hidden = !hasOffer;
}

function readForm() {
  const payload = {
    sku: fields.sku.value.trim(),
    cdi_identity: fields.cdi.value.trim(),
    name: fields.name.value.trim(),
    category: fields.category.value.trim(),
    subcategory: fields.subcategory.value.trim(),
    description: fields.description.value.trim(),
    price_cents: Math.max(0, Math.round(Number(fields.price.value || 0))),
    offer_price_cents: fields.offerPrice.value.trim() !== '' ? Math.max(0, Math.round(Number(fields.offerPrice.value))) : null,
    stock: Math.max(0, Math.round(Number(fields.stock.value || 0))),
    unit: fields.unit.value.trim() || 'unidad',
    image_key: fields.imageKey.value.trim(),
    image_url: fields.imageUrl.value.trim(),
    published: fields.published.value === '1',
  };
  if (!payload.sku) payload.sku = suggestSku();
  return payload;
}

async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const max = 1400;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  if (!blob) throw new Error('No se pudo preparar la imagen');
  return new File([blob], (file.name.replace(/\.[^.]+$/, '') || 'imagen') + '.webp', { type: 'image/webp' });
}

async function uploadImage(file) {
  const prepared = await compressImage(file);
  const body = new FormData();
  body.append('image', prepared);
  const res = await fetch('/api/upload', { method: 'POST', body, credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch', 'X-CSRF-Token': state.csrf } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'No se pudo subir la imagen');
    err.status = res.status;
    throw err;
  }
  return data;
}

// setBusy deshabilita el botón Guardar y muestra un texto alternativo mientras
// una operación asíncrona está en curso, evitando envíos dobles.
function setBusy(busy, label) {
  if (!el.submitBtn) return;
  el.submitBtn.disabled = busy;
  el.submitBtn.textContent = busy ? (label || 'Guardando…') : 'Guardar';
}

function renderSkeletonList(n = 5) {
  el.list.innerHTML = Array.from({ length: n }, () =>
    `<div class="list-item skeleton-item" aria-hidden="true">
      <div class="skel skel-line" style="width:60%"></div>
      <div class="skel skel-line" style="width:40%"></div>
    </div>`
  ).join('');
}

async function loadProducts() {
  renderSkeletonList();
  const items = await api('/api/productos');
  state.items = Array.isArray(items) ? items : [];
  renderStats();
  renderList();
  refreshDatalists();
}

async function saveProduct(e) {
  e.preventDefault();
  setBusy(true, state.imageFile ? 'Subiendo foto…' : 'Guardando…');
  setStatus('', '');
  try {
    if (state.imageFile) {
      const up = await uploadImage(state.imageFile);
      fields.imageKey.value = up.key || '';
      fields.imageUrl.value = up.url || '';
      setBusy(true, 'Guardando…');
    }
    const payload = readForm();
    if (!payload.name) throw new Error('Escribe el nombre');
    if (!payload.sku) payload.sku = suggestSku();
    const isSpare = norm(payload.category) === 'repuestos' || norm(payload.category) === 'repuesto';
    if (isSpare && !payload.cdi_identity) throw new Error('Para repuesto, escribe el CDI');
    let saved;
    if (state.editingId) {
      saved = await api(`/api/producto_id?id=${state.editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
      setStatus('Producto guardado.', 'ok');
    } else {
      saved = await api('/api/productos', { method: 'POST', body: JSON.stringify(payload) });
      setStatus('Producto creado.', 'ok');
    }
    await loadProducts();
    const current = state.items.find((i) => i.id === (saved && saved.id ? saved.id : state.editingId));
    fillForm(current || null);
  } catch (err) {
    setStatus(err.message || 'No se pudo guardar', 'error');
  } finally {
    setBusy(false);
  }
}

async function removeProduct() {
  if (!state.editingId) return;
  if (!window.confirm('¿Eliminar este producto?')) return;
  setBusy(true, 'Eliminando…');
  setStatus('', '');
  try {
    await api(`/api/producto_id?id=${state.editingId}`, { method: 'DELETE' });
    state.editingId = null;
    fillForm(null);
    await loadProducts();
    setStatus('Producto eliminado.', 'ok');
  } catch (err) {
    setStatus(err.message || 'No se pudo eliminar', 'error');
  } finally {
    setBusy(false);
  }
}

function renderCategories() {
  const cats = categories();
  if (!cats.length) { el.catSummary.innerHTML = '<div class="empty">No hay categorías.</div>'; el.catDetail.hidden = true; return; }
  el.catSummary.innerHTML = cats.map((cat) => `
    <button type="button" class="cat-btn" data-cat="${esc(cat.name)}">
      <div><strong>${esc(cat.name)}</strong><small>${cat.subs.length} subcategoría(s)</small></div>
      <span class="count">${cat.count}</span>
    </button>
  `).join('');
  el.catDetail.hidden = true;
  el.catDetail.innerHTML = '';
}

function showCategoryDetail(name) {
  const cat = categories().find((c) => c.name === name);
  if (!cat) return;
  el.catDetail.hidden = false;
  el.catDetail.innerHTML = `
    <div class="section-head"><div><p class="eyebrow">Subcategorías</p><h2>${esc(cat.name)}</h2></div><p class="muted">${cat.count} producto(s)</p></div>
    <div class="touch-grid touch-grid-sub">
      ${cat.subs.map((s) => `<div class="cat-btn" style="cursor:default"><div><strong>${esc(s.name)}</strong><small>${esc(cat.name)}</small></div><span class="count">${s.count}</span></div>`).join('')}
    </div>`;
  document.querySelectorAll('[data-cat]').forEach((btn) => btn.classList.toggle('active', btn.dataset.cat === name));
}

function renderBackups(data) {
  if (data && typeof data.keep === 'number') el.keep.value = String(data.keep);
  if (data && data.day && el.backupDay) el.backupDay.value = data.day;
  if (data && typeof data.hour === 'number' && el.backupHour) el.backupHour.value = String(data.hour);
  if (data && typeof data.enabled === 'boolean' && el.backupEnabled) el.backupEnabled.value = data.enabled ? '1' : '0';
  const items = (data && Array.isArray(data.items)) ? data.items : [];
  if (!items.length) { el.backupList.innerHTML = '<div class="empty">Aún no hay respaldos.</div>'; return; }
  el.backupList.innerHTML = items.map((b) => `
    <div class="backup-item">
      <div><strong>${esc(b.name)}</strong><div class="muted small">${esc(new Date(b.created_at).toLocaleString('es-CO'))}</div></div>
      <button class="btn btn-ghost" type="button" data-download-backup="${b.id}">Descargar</button>
    </div>`).join('');
}

async function loadBackups() {
  initBackupControls();
  setBackupStatus('Cargando...', '');
  try {
    const data = await api('/api/backups');
    renderBackups(data);
    setBackupStatus('', '');
  } catch (err) {
    setBackupStatus(err.message || 'No se pudo cargar respaldos', 'error');
  }
}

function backupConfig() {
  return {
    keep: Math.max(1, Math.min(30, Number(el.keep.value || 7))),
    day: el.backupDay ? el.backupDay.value : 'daily',
    hour: el.backupHour ? Math.max(0, Math.min(23, Number(el.backupHour.value || 0))) : 3,
    enabled: el.backupEnabled ? el.backupEnabled.value === '1' : true,
  };
}

async function saveBackupConfig() {
  setBackupStatus('Guardando programación...', '');
  try {
    const data = await api('/api/backups', { method: 'POST', body: JSON.stringify({ action: 'config', ...backupConfig() }) });
    renderBackups(data);
    setBackupStatus('Programación guardada (hora en UTC).', 'ok');
  } catch (e) { setBackupStatus(e.message || 'No se pudo guardar', 'error'); }
}

async function createBackup() {
  setBackupStatus('Creando respaldo...', '');
  try {
    const data = await api('/api/backups', { method: 'POST', body: JSON.stringify({ action: 'create', ...backupConfig() }) });
    renderBackups(data);
    setBackupStatus('Respaldo guardado.', 'ok');
  } catch (e) { setBackupStatus(e.message || 'No se pudo respaldar', 'error'); }
}

async function exportBackup() {
  setBackupStatus('Exportando...', '');
  try {
    const res = await fetch('/api/backups', { method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','X-Requested-With':'fetch','X-CSRF-Token':state.csrf}, body: JSON.stringify({action:'export'}) });
    if (!res.ok) { const data = await res.json().catch(()=>({})); throw new Error(data.error || 'No se pudo exportar'); }
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `inventario-${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(a.href);
    setBackupStatus('Exportado.', 'ok');
  } catch(e) { setBackupStatus(e.message || 'No se pudo exportar', 'error'); }
}

async function importBackup(file) {
  if (!confirm('Esto reemplazará el inventario actual con el respaldo seleccionado. ¿Continuar?')) {
    if (el.importFile) el.importFile.value='';
    return;
  }
  setBackupStatus('Importando respaldo...', '');
  try {
    const text = await file.text();
    let payload = null;
    try { payload = JSON.parse(text); } catch { throw new Error('Archivo JSON inválido'); }
    const data = await api('/api/backups', { method:'POST', body: JSON.stringify({ action:'import', payload }) });
    renderBackups(data);
    await loadProducts();
    fillForm(null);
    setBackupStatus('Inventario importado.', 'ok');
  } catch(e) { setBackupStatus(e.message || 'No se pudo importar', 'error'); }
  finally { if (el.importFile) el.importFile.value=''; }
}

async function downloadBackup(id) {
  try {
    const res = await fetch(`/api/backups?id=${encodeURIComponent(id)}`, { credentials:'same-origin', headers:{'X-Requested-With':'fetch'} });
    if (!res.ok) throw new Error('No se pudo descargar');
    const blob = await res.blob();
    const cd = res.headers.get('content-disposition') || '';
    const m = cd.match(/filename="([^"]+)"/);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = m ? m[1] : `backup-${id}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(a.href);
  } catch(e) { setBackupStatus(e.message || 'No se pudo descargar', 'error'); }
}

function bind() {
  el.menuItems.forEach((btn) => btn.addEventListener('click', () => showView(btn.dataset.view)));
  el.newBtn.addEventListener('click', () => { fillForm(null); setStatus('', ''); fields.name.focus(); });
  el.search.addEventListener('input', renderList);
  el.form.addEventListener('submit', saveProduct);
  el.deleteBtn.addEventListener('click', removeProduct);
  el.list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-id]');
    if (!btn) return;
    const item = state.items.find((i) => String(i.id) === btn.dataset.id);
    if (item) { fillForm(item); setStatus('', ''); }
  });
  document.querySelectorAll('[data-step]').forEach((btn) => btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.step);
    const delta = Number(btn.dataset.delta || 0);
    input.value = String(Math.max(0, Math.round(Number(input.value || 0) + delta)));
  }));
  document.querySelectorAll('[data-published]').forEach((btn) => btn.addEventListener('click', () => setPublishedUI(btn.dataset.published === '1')));
  fields.image.addEventListener('change', () => {
    const file = fields.image.files && fields.image.files[0];
    state.imageFile = file || null;
    if (!file) return;
    el.preview.src = URL.createObjectURL(file);
    el.preview.hidden = false;
    el.previewEmpty.hidden = true;
  });
  fields.category.addEventListener('input', () => { refreshDatalists(); if (!state.editingId && !fields.sku.value.trim()) { /* keep empty, generated on save */ } });
  fields.subcategory.addEventListener('input', () => { /* no-op, keeps UX simple */ });
  fields.offerPrice.addEventListener('input', updateOfferUI);
  if (el.clearOfferBtn) el.clearOfferBtn.addEventListener('click', () => { fields.offerPrice.value = ''; updateOfferUI(); });
  el.catSummary.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (btn) showCategoryDetail(btn.dataset.cat);
  });
  initBackupControls();
  el.backupNowBtn.addEventListener('click', () => createBackup());
  if (el.exportBtn) el.exportBtn.addEventListener('click', exportBackup);
  if (el.importFile) el.importFile.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importBackup(f); });
  el.keepMinus.addEventListener('click', () => { el.keep.value = String(Math.max(1, Number(el.keep.value || 7) - 1)); });
  el.keepPlus.addEventListener('click', () => { el.keep.value = String(Math.min(30, Number(el.keep.value || 7) + 1)); });
  el.saveKeepBtn.addEventListener('click', () => saveBackupConfig());
  el.backupList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-download-backup]');
    if (btn) downloadBackup(btn.dataset.downloadBackup);
  });
}

function initTheme() {
  const saved = localStorage.getItem('sharima-theme') || 'system';
  if (saved !== 'system') document.documentElement.dataset.theme = saved;
  el.themeBtn.addEventListener('click', () => {
    const current = localStorage.getItem('sharima-theme') || 'system';
    const next = current === 'system' ? 'dark' : current === 'dark' ? 'light' : 'system';
    if (next === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = next;
    localStorage.setItem('sharima-theme', next);
  });
}

function showLogin(msg, type) {
  document.body.classList.add('auth-mode');
  el.loginPanel.hidden = false;
  el.appShell.hidden = true;
  el.logoutBtn.hidden = true;
  if (el.storeLink) el.storeLink.hidden = true;
  if (msg !== undefined) { el.loginStatus.textContent = msg || ''; el.loginStatus.className = 'status' + (type ? ' ' + type : ''); }
}

function showApp() {
  document.body.classList.remove('auth-mode');
  el.loginPanel.hidden = true;
  el.appShell.hidden = false;
  el.logoutBtn.hidden = false;
  if (el.storeLink) el.storeLink.hidden = false;
  el.loginStatus.textContent = '';
  el.loginStatus.className = 'status';
}

// --- Splash ---
const splashEl = document.getElementById('splash');
let splashDone = false;

function hideSplash() {
  if (splashDone || !splashEl) return;
  splashDone = true;
  splashEl.classList.add('hiding');
  splashEl.addEventListener('transitionend', () => splashEl.classList.add('gone'), { once: true });
}

// El splash dura mínimo 1.5s. Se quita cuando pasen los 1.5s
// Y además haya terminado loadSession (lo que llegue último).
let sessionReady = false;
let timerReady = false;
function checkSplashDone() { if (sessionReady && timerReady) hideSplash(); }
setTimeout(() => { timerReady = true; checkSplashDone(); }, 1500);

async function loadSession() {
  try {
    const me = await api('/api/auth/me');
    state.csrf = me.csrf_token || '';
    showApp();
    await loadProducts();
  } catch (err) {
    state.csrf = '';
    if (err.status === 401 && err.data && !err.data.has_user) {
      showLogin('Primera vez: crea el usuario admin con /api/auth/setup (ver README).', 'error');
    } else {
      showLogin('', '');
    }
  } finally {
    sessionReady = true;
    checkSplashDone();
  }
}

async function login(e) {
  e.preventDefault();
  el.loginStatus.textContent = 'Entrando...';
  el.loginStatus.className = 'status';
  try {
    const me = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: el.loginUser.value.trim(), password: el.loginPass.value }) });
    state.csrf = me.csrf_token || '';
    el.loginPass.value = '';
    showApp();
    await loadProducts();
    fillForm(null);
  } catch (err) {
    el.loginStatus.textContent = err.message || 'No se pudo entrar';
    el.loginStatus.className = 'status error';
  }
}

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
  state.csrf = '';
  state.items = [];
  fillForm(null);
  showLogin('Sesión cerrada.', 'ok');
}

initTheme();
bind();
el.loginForm.addEventListener('submit', login);
el.logoutBtn.addEventListener('click', logout);
fillForm(null);
loadSession();
